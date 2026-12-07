/**
 * TikTok through Post for Me (https://api.postforme.dev/docs): one API for many platforms, with its own
 * approved TikTok app, so StoLatCi does not need a TikTok developer app of its own.
 *
 * Env:
 *   POSTFORME_API_KEY            the project's API key (Post for Me dashboard → API Keys)
 *   TIKTOK_PUBLISH_ENABLED=true  switches TikTok on: customer Shorts (v2 consent) and the name-day cards
 *   POSTFORME_TIKTOK_ACCOUNT_ID  optional: the connected TikTok account (spc_…); without it the first
 *                                connected TikTok account of the project is used
 *
 * A post is created from a public video URL; Post for Me downloads it, sends it to TikTok and records
 * a result per account. TikTok's API cannot delete videos: removing one is done in the TikTok app.
 */
const API = "https://api.postforme.dev/v1";

export class PostForMeError extends Error {
  /** true when the post may already be live on TikTok (check before trying again). */
  constructor(message: string, readonly needsReview: boolean) {
    super(message);
    this.name = "PostForMeError";
  }
}

export interface PostForMeConfig {
  apiKey: string;
  accountId: string;
}

export interface SocialAccount {
  id: string;
  platform: string;
  username: string | null;
  status: "connected" | "disconnected";
}

export const postForMeKey = () => process.env.POSTFORME_API_KEY?.trim() || "";
export const tiktokEnabled = () => process.env.TIKTOK_PUBLISH_ENABLED === "true";

async function call<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: init.signal ?? AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const body = data as { message?: unknown; errors?: unknown } | null;
    const parts = [body?.message, body?.errors].flat().filter((m): m is string => typeof m === "string");
    const detail = parts.length ? parts.join("; ") : text.slice(0, 200);
    throw new Error(`Post for Me ${res.status}: ${detail || res.statusText}`);
  }
  return data as T;
}

/** The project's social accounts (all platforms). */
export async function listSocialAccounts(apiKey = postForMeKey()): Promise<SocialAccount[]> {
  const out: SocialAccount[] = [];
  for (let offset = 0; ; offset += 50) {
    const page = await call<{ data: SocialAccount[]; meta: { next: string | null } }>(apiKey, `/social-accounts?limit=50&offset=${offset}`);
    out.push(...page.data.map(({ id, platform, username, status }) => ({ id, platform, username, status })));
    if (!page.meta?.next || page.data.length < 50) return out;
  }
}

let cachedAccountId: string | undefined;

/** The TikTok account to post to, or null while publishing is off. Throws when it is on but not set up. */
export async function resolveTikTokConfig(): Promise<PostForMeConfig | null> {
  if (!tiktokEnabled()) return null;
  const apiKey = postForMeKey();
  if (!apiKey) throw new Error("Brak POSTFORME_API_KEY — publikacja na TikToku nie może ruszyć.");
  const configured = process.env.POSTFORME_TIKTOK_ACCOUNT_ID?.trim();
  if (configured) return { apiKey, accountId: configured };
  if (!cachedAccountId) {
    const account = (await listSocialAccounts(apiKey)).find((a) => a.platform === "tiktok" && a.status === "connected");
    if (!account) throw new Error("W Post for Me nie ma podłączonego konta TikTok (Social Media Accounts → TikTok).");
    cachedAccountId = account.id;
  }
  return { apiKey, accountId: cachedAccountId };
}

interface PostResult {
  id: string;
  success: boolean;
  error: unknown;
  platform_data?: { id?: string; url?: string } | null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Posts a 9:16 video to TikTok and waits (up to maxWaitMs) for Post for Me's result.
 * Returns the Post for Me post id (sp_…) and, when TikTok already answered, the video's URL.
 * `published: false` = still being processed when the wait ran out (the post itself is accepted).
 */
export async function publishTikTokVideo(
  config: PostForMeConfig,
  input: { videoUrl: string; caption: string; title: string; externalId: string },
  savePostId: (postId: string) => Promise<void>,
  options: { pollMs?: number; maxWaitMs?: number } = {},
): Promise<{ postId: string; url: string | null; published: boolean }> {
  let post: { id?: string };
  try {
    post = await call<{ id?: string }>(config.apiKey, "/social-posts", {
      method: "POST",
      body: JSON.stringify({
        caption: input.caption,
        social_accounts: [config.accountId],
        media: [{ url: input.videoUrl }],
        external_id: input.externalId,
        platform_configurations: {
          tiktok: {
            title: input.title,
            privacy_status: "public",
            allow_comment: true,
            allow_duet: false,
            allow_stitch: false,
            disclose_your_brand: false,
            disclose_branded_content: false,
            // The music, the voice and the picture are made with AI: TikTok requires the label.
            is_ai_generated: true,
          },
        },
      }),
    });
  } catch (error) {
    // Nothing was created (or we cannot tell): safe to try again.
    throw new PostForMeError(error instanceof Error ? error.message : "Post for Me nie przyjął posta.", false);
  }
  if (typeof post.id !== "string" || !post.id) throw new PostForMeError("Post for Me nie zwrócił identyfikatora posta.", true);
  const postId = post.id;
  await savePostId(postId);

  const pollMs = options.pollMs ?? 5_000;
  const maxWaitMs = options.maxWaitMs ?? 60_000;
  const started = Date.now();
  for (;;) {
    const results = await call<{ data: PostResult[] }>(config.apiKey, `/social-post-results?post_id=${encodeURIComponent(postId)}`)
      .catch(() => ({ data: [] as PostResult[] }));
    const result = results.data?.[0];
    if (result) {
      if (!result.success) {
        const reason = typeof result.error === "string" ? result.error : JSON.stringify(result.error ?? "nieznany błąd");
        // TikTok refused the video: nothing is live, so a retry is safe.
        throw new PostForMeError(`TikTok odrzucił film: ${reason.slice(0, 240)}`, false);
      }
      return { postId, url: result.platform_data?.url ?? null, published: true };
    }
    if (Date.now() - started > maxWaitMs) return { postId, url: null, published: false };
    await sleep(pollMs);
  }
}

/**
 * Our own picture (e.g. the name-day card) as a TikTok photo post with music TikTok picks.
 * Returns the Post for Me post id at once; TikTok publishes it within a minute or two.
 */
export async function publishTikTokPhoto(config: PostForMeConfig, input: { imageUrl: string; caption: string; title: string; externalId: string }): Promise<string> {
  const post = await call<{ id?: string }>(config.apiKey, "/social-posts", {
    method: "POST",
    body: JSON.stringify({
      caption: input.caption,
      social_accounts: [config.accountId],
      media: [{ url: input.imageUrl }],
      external_id: input.externalId,
      platform_configurations: {
        tiktok: {
          title: input.title,
          privacy_status: "public",
          allow_comment: true,
          disclose_your_brand: false,
          disclose_branded_content: false,
          // The card's background is made with AI.
          is_ai_generated: true,
          auto_add_music: true,
        },
      },
    }),
  });
  if (typeof post.id !== "string" || !post.id) throw new Error("Post for Me nie zwrócił identyfikatora posta.");
  return post.id;
}

/** The result of an earlier post: published (with the URL), failed (with the reason) or still pending. */
export async function tiktokPostResult(apiKey: string, postId: string): Promise<{ state: "published" | "failed" | "pending"; url?: string; error?: string }> {
  const results = await call<{ data: PostResult[] }>(apiKey, `/social-post-results?post_id=${encodeURIComponent(postId)}`);
  const result = results.data?.[0];
  if (!result) return { state: "pending" };
  if (!result.success) return { state: "failed", error: typeof result.error === "string" ? result.error : JSON.stringify(result.error) };
  return { state: "published", url: result.platform_data?.url ?? undefined };
}

/**
 * Removes the post from Post for Me (a scheduled or failed post never goes out). A video already on
 * TikTok stays there: TikTok's API has no delete, so it has to be removed in the TikTok app.
 */
export async function deletePostForMePost(apiKey: string, postId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await call(apiKey, `/social-posts/${encodeURIComponent(postId)}`, { method: "DELETE" });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "nieznany błąd" };
  }
}

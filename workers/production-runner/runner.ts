/**
 * Entry point of the production runner (Railway). Run from the repository root:
 *   npx tsx workers/production-runner/runner.ts
 * Needs the same environment variables as the web app.
 */
process.env.PRODUCTION_RUNNER ??= "true";
// Railway blocks outbound SMTP on Hobby, so the site (Vercel) sends the e-mails.
process.env.EMAIL_VIA_SITE ??= "true";

const { startRunner } = await import("@/workflows/production/runner");
// Films are rendered here, in this container (FFmpeg installed in its image): no HTTP hop
// to a separate renderer, so no proxy time limit and no orphaned renders.
const { setLocalRenderer } = await import("@/workflows/production/pipeline");
const { handleRender } = await import("../video-renderer/render.mjs");
setLocalRenderer(handleRender);
// "Piosenki dnia": the warm card with the heading and its gentle movement, drawn here (resvg, FFmpeg).
const { setDailyCards } = await import("@/workflows/production/pipeline");
setDailyCards(await import("@/lib/daily-songs/card"));

const runner = startRunner({
  concurrency: Number(process.env.RUNNER_CONCURRENCY || 4),
  // 10 s: reading the queue every 3 s, all day, choked the small database (2026-12-10).
  pollMs: Number(process.env.RUNNER_POLL_MS || 10000),
  musicPollMs: Number(process.env.RUNNER_MUSIC_POLL_MS || 15000),
});
console.log(`[runner] started (concurrency ${process.env.RUNNER_CONCURRENCY || 4})`);

// Daily summary of the admin panel log, once a day at 7:00 Warsaw time: the site builds and e-mails it.
const { APP_CONFIG } = await import("@/lib/config");
let digestDay = "";
const digestTimer = setInterval(() => {
  const now = new Date();
  const day = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  const hour = Number(now.toLocaleString("en-GB", { timeZone: "Europe/Warsaw", hour: "2-digit", hour12: false }));
  if (hour !== 7 || digestDay === day || !process.env.CRON_SECRET) return;
  digestDay = day;
  fetch(`${APP_CONFIG.siteUrl.replace(/\/$/, "")}/api/admin/audit-digest`, { method: "POST", headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } })
    .then((r) => r.json()).then((r) => console.log("[runner] admin digest", JSON.stringify(r)))
    .catch((e) => console.error("[runner] admin digest", e));
}, 5 * 60 * 1000);
digestTimer.unref?.();

// Bounced e-mails to customers: the site reads the delivery reports from our mailbox every 15 min.
const bounceTimer = setInterval(() => {
  if (!process.env.CRON_SECRET) return;
  fetch(`${APP_CONFIG.siteUrl.replace(/\/$/, "")}/api/admin/email-bounces`, { method: "POST", headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } })
    .then((r) => r.json()).then((r: { bounces?: number; error?: string }) => { if (r.bounces || r.error) console.log("[runner] bounces", JSON.stringify(r)); })
    .catch((e) => console.error("[runner] bounces", e));
}, 15 * 60 * 1000);
bounceTimer.unref?.();

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, async () => {
    console.log(`[runner] ${signal} — finishing running steps`);
    await runner.stop();
    process.exit(0);
  });
}

export {};

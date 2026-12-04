import { getSupabaseAdmin } from "@/lib/supabase/server";

/** Storage paths are kept as "bucket/object/path". */
function split(storagePath: string): { bucket: string; object: string } {
  const idx = storagePath.indexOf("/");
  if (idx < 1) throw new Error(`Invalid storage path: ${storagePath}`);
  return { bucket: storagePath.slice(0, idx), object: storagePath.slice(idx + 1) };
}

function client() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function uploadToStorage(
  storagePath: string,
  data: Buffer,
  contentType: string
): Promise<string> {
  const { bucket, object } = split(storagePath);
  const { error } = await client().storage.from(bucket).upload(object, data, {
    contentType,
    upsert: true,
  });
  if (error) throw new Error(`Storage upload failed (${storagePath}): ${error.message}`);
  return storagePath;
}

export async function downloadFromStorage(storagePath: string): Promise<Buffer> {
  const { bucket, object } = split(storagePath);
  const { data, error } = await client().storage.from(bucket).download(object);
  if (error || !data) throw new Error(`Storage download failed (${storagePath}): ${error?.message}`);
  return Buffer.from(await data.arrayBuffer());
}

export async function signedStorageUrl(
  storagePath: string,
  expiresInSeconds: number,
  downloadName?: string
): Promise<string | null> {
  try {
    const { bucket, object } = split(storagePath);
    const { data, error } = await client()
      .storage.from(bucket)
      .createSignedUrl(object, expiresInSeconds, downloadName ? { download: downloadName } : undefined);
    if (error) {
      console.error("[storage] signed url error:", error.message);
      return null;
    }
    return data.signedUrl;
  } catch (err) {
    console.error("[storage] signed url exception:", err);
    return null;
  }
}

/** Deletes files ("bucket/object/path" each). */
export async function deleteFromStorage(storagePaths: string[]): Promise<void> {
  for (const storagePath of storagePaths) {
    const { bucket, object } = split(storagePath);
    const { error } = await client().storage.from(bucket).remove([object]);
    if (error) throw new Error(`Storage delete failed (${storagePath}): ${error.message}`);
  }
}

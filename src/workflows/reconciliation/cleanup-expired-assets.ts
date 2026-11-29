export interface PurgeCandidate {
  orderId: string;
  storagePaths: Array<{ bucket: string; path: string }>;
}

export interface PurgeSummary {
  retentionDays: 10;
  checkedAt: string;
  eligibleOrders: number;
  deletedObjects: number;
  mode: "supabase" | "dry_run";
}

/**
 * Cleans up intermediate and rendered media files 10 days after customer delivery
 * and YouTube upload completion. Preserves order records, invoices, and YouTube links.
 */
export async function cleanupExpiredOrderAssets(): Promise<PurgeSummary> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const now = new Date().toISOString();

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      retentionDays: 10,
      checkedAt: now,
      eligibleOrders: 0,
      deletedObjects: 0,
      mode: "dry_run",
    };
  }

  // Call RPC `find_orders_eligible_for_asset_purge` via PostgREST
  const rpcRes = await fetch(
    `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/find_orders_eligible_for_asset_purge`,
    {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    }
  );

  if (!rpcRes.ok) {
    throw new Error(`Supabase purge RPC failed: HTTP ${rpcRes.status}`);
  }

  const rows = (await rpcRes.json()) as Array<{ order_id: string }>;
  let deletedObjects = 0;

  for (const row of rows) {
    const orderId = row.order_id;
    const headers = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    };
    const base = supabaseUrl.replace(/\/$/, "");

    for (const table of ["music_assets", "animation_assets", "video_assets"] as const) {
      const assetsRes = await fetch(
        `${base}/rest/v1/${table}?order_id=eq.${orderId}&purged_at=is.null&select=id,storage_path`,
        { headers }
      );
      if (!assetsRes.ok) continue;

      const assets = (await assetsRes.json()) as Array<{
        id: string;
        storage_path: string | null;
      }>;

      for (const asset of assets) {
        if (asset.storage_path) {
          const [bucket, ...rest] = asset.storage_path.split("/");
          const objectPath = rest.join("/");
          if (bucket && objectPath) {
            const delRes = await fetch(
              `${base}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`,
              { method: "DELETE", headers }
            );
            if (delRes.ok) deletedObjects += 1;
          }
        }

        await fetch(`${base}/rest/v1/${table}?id=eq.${asset.id}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ purged_at: now, storage_path: null }),
        });
      }
    }

    await fetch(`${base}/rest/v1/orders?id=eq.${orderId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ assets_purged_at: now }),
    });
  }

  return {
    retentionDays: 10,
    checkedAt: now,
    eligibleOrders: rows.length,
    deletedObjects,
    mode: "supabase",
  };
}

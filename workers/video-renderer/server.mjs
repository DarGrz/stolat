import http from "http";
import { handleRender } from "./render.mjs";

const PORT = Number(process.env.PORT || 8080);
const WORKER_SECRET = process.env.VIDEO_WORKER_SECRET || "";

/** Order being rendered right now (null when idle). */
let renderingNow = null;

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "stolatci-video-renderer", busy: Boolean(renderingNow), features: { performerEntrance: true, storyScenes: true, subscribeButton: true } }));
    return;
  }

  if (req.method === "POST" && req.url === "/render") {
    // Fail closed: without a configured secret the render endpoint is disabled.
    if (!WORKER_SECRET || req.headers.authorization !== `Bearer ${WORKER_SECRET}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }

    let raw = "";
    for await (const chunk of req) raw += chunk;

    // One montage at a time: two FFmpeg renders at once ran the container out of memory
    // (HTTP 502). A caller that finds it busy waits and asks again.
    if (renderingNow) {
      res.writeHead(503, { "Content-Type": "application/json", "Retry-After": "20" });
      res.end(JSON.stringify({ busy: true, orderId: renderingNow }));
      return;
    }

    try {
      const body = JSON.parse(raw || "{}");
      renderingNow = String(body.orderId || "unknown");
      console.log(`[render] start ${renderingNow}`);
      const started = Date.now();
      const result = await handleRender(body);
      console.log(`[render] done ${renderingNow} in ${Math.round((Date.now() - started) / 1000)} s`);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
    } catch (err) {
      console.error(`[render] failed ${renderingNow}:`, err);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Render failed" }));
    } finally {
      renderingNow = null;
    }
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

// On redeploy Railway sends SIGTERM: stop taking new renders but finish the running ones
// (railway.toml gives the old deployment time to drain before it is killed).
process.once("SIGTERM", () => {
  console.log("[render] SIGTERM — finishing running renders before exit");
  server.close(() => process.exit(0));
});

server.listen(PORT, () => {
  console.log(`[stolatci-video-renderer] listening on :${PORT}`);
});

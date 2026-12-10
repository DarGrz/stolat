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

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, async () => {
    console.log(`[runner] ${signal} — finishing running steps`);
    await runner.stop();
    process.exit(0);
  });
}

export {};

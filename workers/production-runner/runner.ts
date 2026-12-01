/**
 * Entry point of the production runner (Railway). Run from the repository root:
 *   npx tsx workers/production-runner/runner.ts
 * Needs the same environment variables as the web app.
 */
process.env.PRODUCTION_RUNNER ??= "true";
// Railway blocks outbound SMTP on Hobby, so the site (Vercel) sends the e-mails.
process.env.EMAIL_VIA_SITE ??= "true";

const { startRunner } = await import("@/workflows/production/runner");

const runner = startRunner({
  concurrency: Number(process.env.RUNNER_CONCURRENCY || 4),
  pollMs: Number(process.env.RUNNER_POLL_MS || 3000),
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

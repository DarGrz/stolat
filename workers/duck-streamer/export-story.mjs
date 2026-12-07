// Copies the clip library from scripts/live-kaczka/story.ts into story.json (only what the
// streamer needs: thresholds and the clips' id, type, threshold, title and chat command).
// Run after every change to story.ts:  node export-story.mjs [path/to/story.ts]
// Needs Node 23.6+ (or 22.6+ with --experimental-strip-types) to read TypeScript.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const here = path.dirname(new URL(import.meta.url).pathname);
const source = path.resolve(process.argv[2] || path.join(here, "../../scripts/live-kaczka/story.ts"));
const { STAGES, CLIPS } = await import(pathToFileURL(source).href);
const story = {
  source: path.relative(path.join(here, "../.."), source),
  stages: STAGES.map((s) => ({ subs: s.subs, nazwa: s.nazwa })),
  clips: CLIPS.map((c) => ({ id: c.id, type: c.type, subs: c.subs, tytul: c.tytul, ...(c.trigger ? { trigger: c.trigger } : {}) })),
};
await writeFile(path.join(here, "story.json"), JSON.stringify(story, null, 1) + "\n");
console.log(`story.json: ${story.stages.length} progów, ${story.clips.length} klipów`);

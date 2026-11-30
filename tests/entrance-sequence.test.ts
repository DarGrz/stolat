import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("performer entrance rendering", () => {
  it("shows the card for one second, then the entrance and repeats only the end", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "stolat-entrance-test-"));
    try {
      const card = path.join(dir, "card.png");
      const scene = path.join(dir, "scene.mp4");
      const output = path.join(dir, "entrance-sequence.mp4");
      execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "color=red:s=64x64", "-frames:v", "1", card]);
      execFileSync("ffmpeg", [
        "-y", "-v", "error", "-f", "lavfi", "-i", "color=blue:s=64x64:r=30:d=1",
        "-f", "lavfi", "-i", "color=green:s=64x64:r=30:d=2",
        "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]", "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", scene,
      ]);
      execFileSync("node", [
        "--input-type=module", "-e",
        "import { makeEntranceSequence } from './workers/video-renderer/entrance.mjs'; await makeEntranceSequence({scenePath:process.argv[1],imagePath:process.argv[2],duration:6,width:64,height:64,workDir:process.argv[3]});",
        scene, card, dir,
      ], { cwd: process.cwd() });
      const pixel = (time: number) => execFileSync("ffmpeg", [
        "-v", "error", "-ss", String(time), "-i", output, "-frames:v", "1",
        "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
      ]);
      const intro = pixel(0.5);
      const entrance = pixel(1.5);
      const later = pixel(4.5);
      expect(intro[0]).toBeGreaterThan(intro[2] + 100);
      expect(entrance[2]).toBeGreaterThan(entrance[0] + 100);
      expect(later[1]).toBeGreaterThan(later[2] + 50);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});

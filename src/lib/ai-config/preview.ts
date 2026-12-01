import type { AiConfig } from "@/lib/ai-config/schema";
import { lyricsUserMessage } from "@/services/openai/openai-service";
import {
  buildAnimationPrompt,
  buildGraphicPrompt,
  buildMusicStyle,
  buildScenePrompt,
  dedicationInstructions,
  recipientProfile,
  type CardDedication,
} from "@/workflows/production/profiles";
import { RECIPIENT_TYPES, type Performance, type RecipientType } from "@/types/order";
import type { SceneRole } from "@/workflows/production/timeline";
import { z } from "zod";

/** A sample order for previewing prompts in the admin panel (no AI calls, no costs). */
export const previewSampleSchema = z.object({
  recipientName: z.string().trim().min(1).max(60).default("Grzesiek"),
  recipientType: z.enum(RECIPIENT_TYPES).default("tata"),
  occasion: z.enum(["urodziny", "imieniny", "brak"]).default("urodziny"),
  age: z.number().int().min(1).max(120).nullable().default(50),
  sender: z.string().trim().max(80).default("Od dzieci"),
  hobbies: z.string().trim().max(400).default(""),
  performers: z.enum(["none", "solo", "duet", "orchestra"]).default("duet"),
});
export type PreviewSample = z.infer<typeof previewSampleSchema>;

export interface PromptPreview {
  lyricsSystem: string;
  lyricsMessage: string;
  musicStyle: string;
  musicExclude: string;
  graphic16x9: string;
  graphic9x16: string;
  cardCheck: string;
  animation16x9: string;
  animation9x16: string;
  scenes: Record<string, string>;
}

export function renderPromptPreview(cfg: AiConfig, sample: PreviewSample): PromptPreview {
  const type = sample.recipientType as RecipientType;
  const profile = recipientProfile(cfg, type);
  const performance: Performance | undefined = sample.performers === "none"
    ? undefined
    : { kind: sample.performers, lead: profile.vocal };
  const occasionLabel = sample.occasion === "brak" ? undefined : sample.occasion === "urodziny" ? "Urodziny" : "Imieniny";
  const dedication: CardDedication = {
    recipient: sample.recipientName,
    occasion: occasionLabel?.toLocaleLowerCase("pl"),
    birthdayAge: sample.occasion === "urodziny" ? sample.age ?? undefined : undefined,
    sender: sample.sender || undefined,
  };
  const music = buildMusicStyle(cfg, profile, !occasionLabel, performance);
  const seed = "preview";
  const scene = (role: SceneRole) => buildScenePrompt(cfg, {
    role, seed: `${seed}:horizontal:${role}`, recipientType: type,
    occasion: occasionLabel, hobbies: sample.hobbies || undefined, performance, orientation: "horizontal",
  });
  return {
    lyricsSystem: cfg.lyrics.system,
    lyricsMessage: lyricsUserMessage(cfg, {
      recipientName: sample.recipientName,
      occasion: occasionLabel,
      relation: profile.relation,
      age: sample.age,
      hobbies: sample.hobbies || undefined,
      dedication: sample.sender || undefined,
      mood: "wesola",
      perspective: profile.perspective,
    }),
    musicStyle: music.style,
    musicExclude: music.exclude,
    graphic16x9: buildGraphicPrompt(cfg, { dedication, seed: `${seed}:horizontal:1`, hobbies: sample.hobbies || undefined, orientation: "horizontal", performance }),
    graphic9x16: buildGraphicPrompt(cfg, { dedication, seed: `${seed}:vertical:1`, hobbies: sample.hobbies || undefined, orientation: "vertical", performance }),
    cardCheck: dedicationInstructions(cfg, dedication),
    animation16x9: buildAnimationPrompt(cfg, occasionLabel ?? "Bez szczególnej okazji", cfg.production.clipSeconds16x9, performance),
    animation9x16: buildAnimationPrompt(cfg, occasionLabel ?? "Bez szczególnej okazji", cfg.production.clipSeconds9x16, performance),
    scenes: {
      occasion: scene("occasion"), mood: scene("mood"), interest: scene("interest"),
      performers: scene("performers"), finale: scene("finale"),
      [`z tekstu — wybór obrazów${cfg.production.lyricScenesEnabled ? "" : " (wyłączone)"}`]: cfg.scenes.lyricPicker,
      "z tekstu — przykład": buildScenePrompt(cfg, {
        role: "lyric-0", seed: `${seed}:horizontal:lyric-0`, recipientType: type,
        occasion: occasionLabel, hobbies: sample.hobbies || undefined, orientation: "horizontal",
        lyricImage: "A cup of coffee going cold next to a slice of cake on a festively laid table.",
      }),
    },
  };
}

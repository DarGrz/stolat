/**
 * Input matrix for the prompt-equivalence check: the prompts generated from the database
 * configuration must match the prompts the code produced before the move, character for
 * character (tests/fixtures/prompt-baseline.json).
 */
import type { Performance, RecipientType } from "@/types/order";
import type { SceneRole } from "@/workflows/production/timeline";

export const PERFORMANCES: Array<Performance | undefined> = [
  undefined,
  { kind: "solo", lead: "male" },
  { kind: "solo", lead: "female" },
  { kind: "duet", lead: "male" },
  { kind: "orchestra", lead: "female" },
  { kind: "orchestra", lead: "male" },
];

export const RECIPIENTS: RecipientType[] = ["partnerka", "partner", "mama", "tata", "babcia", "dziadek", "przyjaciolka", "przyjaciel"];

export const DEDICATIONS = [
  { recipient: "Grzesiek", occasion: "Urodziny", birthdayAge: 50, sender: "Od koleżanek" },
  { recipient: "Ola", occasion: "urodziny" },
  { recipient: "Kasia", occasion: "imieniny", sender: "Mama" },
  { recipient: "Marek", occasion: "Ślub" },
  { recipient: "Ania" },
  {
    recipient: "Grzesiek", occasion: "urodziny", birthdayAge: 50, sender: "Od koleżanek",
    lines: { recipient: "dla Grześka", occasion: "z okazji 50. urodzin", sender: "od koleżanek" },
  },
  { recipient: "Ania", lines: { recipient: "dla Ani" } },
];

export const SEEDS = ["order-1:horizontal:1", "abc:vertical:2", "zzz:horizontal:plain:3", "q", "seed-5", "x9"];

export interface GraphicCase {
  dedication: (typeof DEDICATIONS)[number];
  seed: string;
  hobbies?: string;
  withText?: boolean;
  performance?: Performance;
  orientation?: "horizontal" | "vertical";
  customScene?: string;
}

export function graphicCases(): GraphicCase[] {
  const out: GraphicCase[] = [];
  let i = 0;
  for (const dedication of DEDICATIONS) {
    for (const performance of PERFORMANCES) {
      for (const orientation of ["horizontal", "vertical"] as const) {
        i++;
        out.push({
          dedication,
          seed: SEEDS[i % SEEDS.length],
          performance,
          orientation,
          hobbies: i % 3 === 0 ? "wędkarstwo i kawa" : undefined,
          customScene: i % 5 === 0 ? "brunetka w czerwonej sukience, nocny Paryż" : undefined,
          withText: i % 17 === 0 ? false : undefined,
        });
      }
    }
  }
  return out;
}

export interface AnimationCase {
  occasion: string;
  seconds: number;
  performance?: Performance;
  custom?: { motion?: string; peopleAllowed?: boolean };
}

export function animationCases(): AnimationCase[] {
  const out: AnimationCase[] = [];
  let i = 0;
  for (const occasion of ["Urodziny", "Imieniny", "Bez szczególnej okazji"]) {
    for (const performance of PERFORMANCES) {
      for (const seconds of [8, 5]) {
        i++;
        out.push({
          occasion, seconds, performance,
          custom: i % 3 === 0 ? { motion: "wiatr porusza sukienką", peopleAllowed: i % 2 === 0 } : i % 4 === 0 ? { peopleAllowed: true } : undefined,
        });
      }
    }
  }
  return out;
}

export interface SceneCase {
  role: SceneRole;
  seed: string;
  recipientType: RecipientType;
  occasion?: string;
  hobbies?: string;
  performance?: Performance;
  customScene?: string;
  orientation?: "horizontal" | "vertical";
}

export function sceneCases(): SceneCase[] {
  const out: SceneCase[] = [];
  let i = 0;
  const roles: SceneRole[] = ["occasion", "mood", "interest", "performers", "finale"];
  for (const role of roles) {
    for (const recipientType of RECIPIENTS) {
      for (const occasion of ["urodziny", "Imieniny", "Rocznica ślubu", undefined]) {
        i++;
        out.push({
          role, recipientType, occasion,
          seed: `${SEEDS[i % SEEDS.length]}:${role}`,
          hobbies: i % 2 === 0 ? "wędkarstwo" : undefined,
          performance: PERFORMANCES[i % PERFORMANCES.length],
          customScene: i % 7 === 0 ? "styl lat 20." : undefined,
          orientation: i % 3 === 0 ? "vertical" : "horizontal",
        });
      }
    }
  }
  return out;
}

export interface MusicCase {
  recipient: RecipientType;
  general: boolean;
  performance?: Performance;
  customStyle?: string;
}

export function musicCases(): MusicCase[] {
  const out: MusicCase[] = [];
  let i = 0;
  for (const recipient of RECIPIENTS) {
    for (const general of [false, true]) {
      for (const performance of PERFORMANCES) {
        i++;
        out.push({ recipient, general, performance, customStyle: i % 4 === 0 ? "energetic rock, distorted guitars" : undefined });
      }
    }
  }
  return out;
}

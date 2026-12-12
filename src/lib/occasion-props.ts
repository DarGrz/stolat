/**
 * What the singers hold on the card (instead of instruments) and the setting behind them, by
 * occasion — the owner's table of 2026-12-12, after a guitar without its neck and a piano with
 * its keys on the wrong side came out of the image model. The woman holds flowers; the man a
 * glass of champagne or a gift. Used only when the active AI config has `propsLook`.
 */
import type { OccasionType } from "@/types/order";

export interface OccasionProps {
  /** What the woman holds. */
  female: string;
  /** What the man holds. */
  male: string;
  /** The setting behind them. */
  scenery: string;
}

const TABLE: Array<{ test: RegExp; props: OccasionProps }> = [
  { test: /przeprosin|przepraszam|wybacz/, props: { female: "a bouquet of white roses", male: "a bouquet of white roses", scenery: "a calm, peaceful garden" } },
  { test: /walentyn|zaręczyn|zareczyn|kocham|miłoś|milos|ukochan|romant/, props: { female: "a single red rose", male: "a bouquet of red roses", scenery: "a romantic sunset" } },
  { test: /rocznic|ślub|slub|wesel|jubileusz/, props: { female: "a bouquet of roses", male: "a glass of champagne", scenery: "candles in an elegant interior" } },
  { test: /sylwest|nowy rok|nowego roku|noworocz/, props: { female: "a glass of champagne", male: "a glass of champagne", scenery: "fireworks and golden decorations" } },
  { test: /święt|swiet|boże narodzenie|boze narodzenie|wigili|gwiazdk|mikołaj|mikolaj|christmas/, props: { female: "a wrapped Christmas gift", male: "a wrapped Christmas gift", scenery: "a Christmas tree, a fireplace and snow" } },
  { test: /wielkan/, props: { female: "a bunch of spring flowers", male: "an Easter basket", scenery: "a spring garden" } },
  { test: /dzięk|dziek|podziękow|podziekow/, props: { female: "a bouquet of flowers", male: "a bouquet of flowers", scenery: "a bright, elegant garden" } },
];

const BIRTHDAY: OccasionProps = { female: "a bouquet of flowers", male: "a glass of champagne", scenery: "golden balloons and confetti" };
const NAMEDAY: OccasionProps = { female: "a bouquet of tulips", male: "a glass of champagne", scenery: "a blooming garden" };
const ANY: OccasionProps = { female: "a colourful bouquet", male: "a wrapped gift", scenery: "a sunny, cheerful setting" };

export function occasionProps(order: { occasionType: OccasionType; customOccasion?: string | null }): OccasionProps {
  if (order.occasionType === "urodziny") return BIRTHDAY;
  if (order.occasionType === "imieniny") return NAMEDAY;
  const text = (order.customOccasion ?? "").toLocaleLowerCase("pl");
  return TABLE.find((r) => r.test.test(text))?.props ?? ANY;
}

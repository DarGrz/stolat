/** Card size, kept apart from card.ts so Next.js routes can use it without bundling resvg. */
export const CARD_W = 1080;
export const CARD_H = 1920;
/** The centre 4:5 window of the card (what the Facebook feed shows). */
export const FEED_TOP = (CARD_H - 1350) / 2;

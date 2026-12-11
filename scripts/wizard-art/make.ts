/**
 * Backgrounds of the order wizard (public/images/kreator/*.webp), made once in Gemini: one per
 * occasion and per gift motif, square, without any lettering (the name, age and dedication are laid
 * over them in HTML). About 0.04 $ per picture. Pictures already made are kept; delete one to redo it.
 *
 *   npx tsx --env-file=.env.local scripts/wizard-art/make.ts
 */
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { GoogleGenAI } from "@google/genai";
import { getActiveAiConfig } from "@/lib/ai-config/store";

const OUT = path.join(process.cwd(), "public/images/kreator");
const exists = (p: string) => access(p).then(() => true, () => false);

const STYLE =
  "Elegant warm photographic still life, soft natural window light, creamy ivory and blush pink tones with deep burgundy and soft gold accents, " +
  "shallow depth of field with gentle bokeh, premium greeting-card aesthetic, cosy and emotional. " +
  "Composition: the main subject sits in the upper two thirds of the frame, centred; the bottom third is a calm, softly out-of-focus creamy area with no objects. " +
  "Absolutely no text, no letters, no numbers, no writing, no logos, no people, no faces, no hands.";

const ART: Record<string, string> = {
  start: "A beautifully wrapped gift box with a burgundy satin bow, a pair of vintage headphones resting on it, a few rose petals and tiny golden sparkles in the air.",
  urodziny: "A festive birthday table: a cream layered cake with lit thin candles (no numbers), burgundy, blush and gold balloons behind it, golden confetti.",
  imieniny: "A lush bouquet of blush roses, peonies and white flowers wrapped in kraft paper, next to a small gift box with a gold ribbon.",
  rocznica: "A romantic evening table: two champagne glasses, red and blush roses, softly glowing candles, rose petals, warm golden fairy lights in the background.",
  przeprosiny: "Two steaming cups of tea side by side, a single blush rose laid between them, a blank cream envelope sealed with a burgundy wax heart, soft morning light.",
  "bez-okazji": "Vintage wireless headphones and a vinyl record on a cream knitted blanket, a small gift with a burgundy ribbon, warm golden afternoon light.",
  inna: "An elegant cream gift box with a wide burgundy ribbon, gold confetti and a few dried flowers around it, soft glowing bokeh.",
  swieta: "A cosy Christmas living room: a decorated Christmas tree with warm lights and burgundy and gold baubles, wrapped presents under it, snow visible through the window.",
  mikolaj: "A red Santa Claus hat and a big sack of wrapped presents by a snowy window, a lantern and fir branches, warm winter evening light, falling snow outside.",
  tort: "A tall elegant celebration cake with cream frosting, fresh flowers and gold details on a cake stand, festive warm lights behind.",
  roze: "A lavish bouquet of deep red roses wrapped in cream paper with a burgundy satin ribbon, on a table by a bright window, soft warm background.",
  balony: "A big bunch of glossy balloons in burgundy, blush pink, cream and gold floating against a soft warm background, a few streamers.",
  niespodzianka: "An open gift box with golden light and sparkles rising out of it, burgundy ribbon untied beside it, magical warm glow.",
  choinka: "Close-up of a beautifully decorated Christmas tree with warm fairy lights, burgundy and gold baubles and many wrapped presents beneath it.",
  postacie: "An empty small stage with a vintage microphone on a stand under a warm spotlight, soft red velvet curtain behind, golden bokeh lights.",
  orkiestra_deta: "A festive still life of shiny brass band instruments: trumpets, a trombone and a big tuba with a navy-and-gold band cap resting on a bass drum, warm golden lights.",
  orkiestra_gornicza: "A ceremonial still life of a Polish miners' brass band: gleaming trumpets and a tuba, a bass drum and a black miner's shako hat with a white feather plume, a miner's lamp, warm golden lights.",
  gorale: "A Polish highlander still life: a violin and a double bass leaning by a wooden mountain hut wall, a black góral felt hat with small shells and a parzenica-embroidered white cloth, Tatra mountain peaks softly visible through a window.",
  folk: "A colourful Polish folk still life: a violin, an accordion and a small drum with a flower wreath with long colourful ribbons and a bright striped Łowicz cloth, wildflowers around.",
  akordeon: "A shiny red-and-pearl accordion with gold details and a small golden crown resting on it, on a festive table with flowers, warm golden bokeh.",
  kot: "A fairy-tale still life: tall brown leather boots with folded cuffs, a wide-brimmed hat with a long white feather and a small red cape beside a Spanish guitar, warm storybook light, no animals.",
  trzej_krolowie: "A festive still life of the Three Kings' gifts: three ornate caskets of gold, frankincense and myrrh with three jewelled golden crowns beside them, a bright shining star glowing above, warm Christmas light.",
  lata80: "A 1980s rock stage still life: a white Stratocaster electric guitar leaning on a vintage amplifier, a retro synthesizer keyboard, a cassette tape and a pair of headphones, soft pink and blue neon stage lights and warm bokeh.",
  lata60: "A 1960s beat still life: a vintage electric guitar leaning on a small cream tube amplifier, a classic drum kit and a vinyl single record, warm vintage stage lights and soft bokeh.",
  muzycy: "Musical instruments resting together on a small warm-lit stage: an accordion, a trumpet, a violin and an acoustic guitar, golden bokeh lights.",
};

async function main() {
  await mkdir(OUT, { recursive: true });
  const { config: cfg } = await getActiveAiConfig();
  const genai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ART);
  await Promise.all(ids.map(async (id) => {
    const file = path.join(OUT, `${id}.webp`);
    if (await exists(file)) return;
    const res = await genai.models.generateContent({
      model: cfg.models.geminiImage,
      contents: `${ART[id]} ${STYLE}`,
      config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
    });
    const data = (res.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data)?.inlineData?.data;
    if (!data) throw new Error(`Brak obrazu: ${id}`);
    await writeFile(file, await sharp(Buffer.from(data, "base64")).resize(960, 960, { fit: "cover" }).webp({ quality: 78 }).toBuffer());
    console.log(`✓ ${id}`);
  }));
}

main().catch((e) => { console.error(e); process.exit(1); });

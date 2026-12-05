/**
 * Picture templates of the name-day cards: premium advertising photography, always a gift (and
 * often our gold music note), the main subject on the right, the left side calmer for the text.
 * Each day every gender gets a different template, drawn at random; 1–26 December from the
 * Christmas set, the rest of the year from the year-round set with the season worked in.
 */

export interface Motif {
  id: string;
  /** Short Polish name for the admin panel. */
  label: string;
  scene: string;
}

export const CHRISTMAS_MOTIFS: Motif[] = [
  { id: "girlanda-krem", label: "Girlanda, czerwony prezent i porcelanowy Mikołaj",
    scene: "Warm ivory and champagne Christmas interior softly out of focus behind (blurred decorated tree, warm fairy-light bokeh). A lush fir garland with red and gold baubles and warm lights hangs across the top edge. Lower right: a deep red gift box with a big gold satin bow, a small porcelain Santa Claus ornament figurine beside it, glossy baubles, fir sprigs with fairy lights, a dusting of snow." },
  { id: "girlanda-szalwia", label: "Girlanda, prezent z bordową kokardą i drewniany renifer",
    scene: "Soft sage green Christmas interior softly out of focus behind (blurred tree with warm lights, a glowing window). A lush fir garland with baubles across the top edge. Lower right: a cream white gift with a wine-red velvet ribbon bow, a small wooden reindeer ornament, a miniature snowy fir tree with warm lights, frosted pine cones and gold baubles." },
  { id: "girlanda-zloto", label: "Girlanda, zielono-złote prezenty pod choinką",
    scene: "Warm golden beige, candle-lit Christmas room softly out of focus behind (bokeh lights, a blurred fireplace). A fir garland with glass baubles across the top edge. Lower right: two stacked gifts, emerald green and gold, with satin bows, under the lower branches of a decorated Christmas tree with warm fairy lights." },
  { id: "bombka", label: "Szklana bombka z prezentem i nutką w środku",
    scene: "A large clear glass Christmas bauble with an ornate gold cap hangs on a twine string from a dark green fir branch, right of centre. Inside the bauble: a tiny wrapped wine-red gift box with a gold bow and a small shiny gold music note, resting on fake snow. Background: a dark deep green decorated Christmas tree with warm golden fairy-light bokeh and a few red baubles." },
  { id: "okno", label: "Przytulne okno, świece i myszka z prezentem",
    scene: "A cosy Scandinavian windowsill at blue winter dusk: a fir wreath with a burgundy bow on the window, glowing white candles in metal lanterns, warm fairy lights, and on the right a cute plush toy mouse in a red knitted Santa hat and burgundy sweater holding a small wrapped gift with a gold ribbon. A soft knitted blanket in the foreground. Snow falling outside." },
  { id: "worek", label: "Worek Mikołaja z prezentami i złotą gwiazdą",
    scene: "Deep festive red backdrop with soft snowflake shapes. Lower right: Santa's red velvet sack with white fur trim and a gold rope, overflowing with beautifully wrapped gifts (kraft paper, red, gold, white with red stars, satin bows). A big shiny gold 3D star and a small gold music note fly past with motion blur. Bold, joyful, energetic." },
  { id: "pozytywka", label: "Pozytywka z baletnicą na prezencie",
    scene: "An open antique music box on the right, a tiny ballerina figurine dancing on top of a small wrapped gift inside it, small gold music notes floating up from the box. Background: a dark burgundy Christmas interior with warm bokeh lights and fir branches." },
  { id: "winyl", label: "Płyta winylowa przewiązana wstążką jak prezent",
    scene: "On the right a vintage vinyl record tied with a wide red satin ribbon and a bow like a gift, leaning on a small wrapped present, fir sprigs, cinnamon sticks and glowing candles around. Background: a dark warm wooden Christmas room with fairy-light bokeh." },
  { id: "kula-sniezna", label: "Kula śnieżna z domkiem i prezentem",
    scene: "A large glass snow globe on the right with a tiny snowy cottage, a little Christmas tree and a wrapped gift inside, snow swirling in the globe. Background: deep navy blue night with soft golden bokeh and falling snow." },
  { id: "skarpeta", label: "Skarpeta przy kominku z prezentem i nutką",
    scene: "A red and white knitted Christmas stocking hanging from a mantelpiece on the right, a wrapped gift with a gold bow and a small gold music note peeking out of it. Below, a crackling fireplace glows warm orange; fir garland and candles on the mantel. Background softly out of focus." },
  { id: "sanie", label: "Drewniane sanki pełne prezentów w zimowym lesie",
    scene: "Vintage wooden sled on the right, loaded with beautifully wrapped gifts with satin bows, standing in fresh snow. Background: a bright winter forest of snowy spruces with warm fairy lights, softly out of focus, gentle snowfall, soft daylight." },
  { id: "renifer", label: "Pluszowy renifer z prezentem",
    scene: "A cute plush reindeer toy with a red nose and a knitted scarf sitting on the right, holding a wrapped gift with a big bow. Background: a light cream Christmas living room softly out of focus with a decorated tree and warm lights." },
  { id: "pierniki", label: "Pierniczki w kształcie nutek i prezentów",
    scene: "On the right a baking tray with iced gingerbread cookies shaped like music notes, gift boxes, stars and Christmas trees, cinnamon sticks, star anise and a small wrapped gift with a red ribbon. Warm beige kitchen background softly out of focus with fairy lights." },
  { id: "kakao", label: "Kubek kakao z piankami i mały prezent",
    scene: "On the right a mug of hot cocoa with marshmallows on a Nordic-pattern knitted sweater, a small wrapped gift with a red bow and a sprig of fir beside it, steam rising. Background: a cosy warm room softly out of focus with fairy-light bokeh." },
  { id: "magiczny-prezent", label: "Otwierany prezent, z którego wylatuje światło i nutki",
    scene: "On the right a gift box with its lid lifting open, warm golden light pouring out of it and small gold music notes and sparkles flying up into the air. Background: dark, magical, deep plum and navy with golden bokeh and falling snow." },
  { id: "dzwonki", label: "Złote dzwonki z czerwoną kokardą",
    scene: "Two shiny gold Christmas bells tied with a red velvet bow and holly on the right, golden sparkle dust flowing from them like sound waves, a small wrapped gift below. Deep red backdrop with soft bokeh and falling snow." },
  { id: "zawieszka-nutka", label: "Złota nutka jako zawieszka na choince",
    scene: "Close-up of a decorated Christmas tree on the right: a shiny gold music note ornament hangs among red and gold baubles and warm fairy lights, a wrapped gift below on the branches. Background: dark green with rich golden bokeh." },
  { id: "skrzynka", label: "Czerwona skrzynka na listy z kartkami i prezentem",
    scene: "A vintage red mailbox on the right with snow on top, stuffed with Christmas cards and a wrapped gift with a gold bow sticking out. Background: a bright snowy street with warm lights and fir garlands, softly out of focus." },
  { id: "okno-z-zewnatrz", label: "Zaszronione okno domu, w środku choinka z prezentami",
    scene: "Looking from outside at a frosted window of a wooden house at night on the right: inside, warm light, a decorated Christmas tree and wrapped gifts. Snow on the window frame, a fir garland with lights around it. Deep blue snowy night around." },
  { id: "wieniec", label: "Wieniec na drzwiach z zawieszonym prezentem",
    scene: "A white front door on the right with a lush fir wreath with red berries and a velvet bow, a small wrapped gift hanging in the middle of the wreath, a lantern and snow on the doorstep. Bright winter daylight, soft and clean." },
  { id: "mis", label: "Pluszowy miś w szaliku przytula prezent",
    scene: "A plush teddy bear in a red knitted scarf sitting under a Christmas tree on the right, hugging a wrapped gift with a gold bow, other gifts around. Background: a warm brown and gold cosy room softly out of focus with fairy lights." },
  { id: "warsztat", label: "Stół z papierem pakowym, wstążkami i prezentem",
    scene: "On the right a wooden table with rolls of festive wrapping paper, satin ribbons, scissors, gift tags and one beautifully finished wrapped gift with a big bow. Warm, cosy workshop light, Christmas bokeh behind." },
  { id: "mikrofon", label: "Złoty mikrofon retro w lampkach i prezent",
    scene: "A gold retro microphone on a stand on the right, wrapped with a fir garland and warm fairy lights, a wrapped gift with a red bow at its base. Background: a dark stage with golden bokeh lights and falling snow." },
  { id: "wieza-prezentow", label: "Wieża z prezentów ze złotą gwiazdą",
    scene: "A tall tower of stacked beautifully wrapped gifts on the right, reaching towards the top of the image, a gold star on top. Background: bright warm gold and champagne with bokeh and sparkles." },
  { id: "las-noca", label: "Zimowy las nocą z prezentem na pniu",
    scene: "A snowy spruce forest at night with a soft aurora in the sky; on a tree stump on the right a wrapped gift glowing softly with fairy lights wrapped around it. Deep blue-green colours, falling snow." },
  { id: "sluchawki", label: "Złote słuchawki przewiązane wstążką",
    scene: "Gold headphones tied with a satin ribbon and bow lying on a wrapped gift on the right, fir sprigs and baubles around. Light cream background with warm bokeh." },
  { id: "balwan", label: "Bałwan w cylindrze trzyma prezent",
    scene: "A charming snowman on the right in front of a snowy cottage at night: a red knitted scarf, a black top hat with holly, a carrot nose, twig arms holding a wrapped red gift with a gold bow, a small glowing gold music note floating above the gift. Behind him softly out of focus: a glowing window, snowy fir trees with warm fairy lights, falling snow." },
];

/** The rest of the year: no Christmas, the season comes from the mood line. */
export const YEAR_MOTIFS: Motif[] = [
  { id: "prezent-studio", label: "Prezent z kokardą i złotą nutką",
    scene: "A beautifully wrapped gift box with a big satin bow on the right, a shiny gold music note floating beside it, a few soft petals and confetti. Elegant interior softly out of focus with warm light." },
  { id: "pozytywka", label: "Pozytywka z baletnicą na prezencie",
    scene: "An open antique music box on the right, a tiny ballerina figurine dancing on top of a small wrapped gift inside it, small gold music notes floating up. Warm elegant room softly out of focus." },
  { id: "winyl", label: "Płyta winylowa przewiązana wstążką",
    scene: "A vintage vinyl record tied with a wide satin ribbon and bow like a gift on the right, leaning on a small wrapped present, a few flowers around. Warm room softly out of focus." },
  { id: "magiczny-prezent", label: "Otwierany prezent z nutkami",
    scene: "A gift box with its lid lifting open on the right, warm golden light pouring out and small gold music notes and sparkles flying up. Rich, slightly dark, magical background with bokeh." },
  { id: "mikrofon", label: "Złoty mikrofon retro i prezent",
    scene: "A gold retro microphone on a stand on the right with a wrapped gift at its base, festive confetti. Background: a stage with warm golden bokeh lights." },
  { id: "sluchawki", label: "Złote słuchawki przewiązane wstążką",
    scene: "Gold headphones tied with a satin ribbon lying on a wrapped gift on the right, a few flowers around. Light, airy background with soft bokeh." },
  { id: "balony", label: "Balony i prezenty",
    scene: "A bunch of glossy helium balloons (gold, cream and one in a deep colour) tied to a wrapped gift on the right, a few more gifts and confetti on the floor. Bright festive room softly out of focus." },
  { id: "kwiaty", label: "Bukiet kwiatów i prezent",
    scene: "A lush bouquet of fresh flowers in a vase on the right with a wrapped gift and a small gold music note beside it. Elegant bright interior softly out of focus with sunlight." },
  { id: "tort", label: "Tort ze świeczkami i prezent",
    scene: "An elegant celebration cake with lit candles on the right, a wrapped gift with a satin bow beside it, confetti and soft bokeh lights. Warm festive interior softly out of focus." },
  { id: "wieza-prezentow", label: "Wieża z prezentów",
    scene: "A tall tower of stacked beautifully wrapped gifts on the right reaching towards the top of the image, ribbons and confetti. Bright warm background with bokeh and sparkles." },
];

/** 1–26 December: the Christmas set. */
export function isChristmasCards(dayKey: string): boolean {
  return dayKey >= "12-01" && dayKey <= "12-26";
}

/** `count` different templates for the day, at random. */
export function pickMotifs(dayKey: string, count: number, random: () => number = Math.random): Motif[] {
  const pool = [...(isChristmasCards(dayKey) ? CHRISTMAS_MOTIFS : YEAR_MOTIFS)];
  const out: Motif[] = [];
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
}

/** The picture prompt: our layout rules, the template's scene and the day's mood. */
export function motifPrompt(motif: Motif, mood: string): string {
  return `Photorealistic premium commercial ADVERTISING photography (a luxury brand's campaign), cinematic lighting, shallow depth of field, rich atmosphere with depth, warm bokeh lights.
COMPOSITION for a vertical ad with large text on the LEFT: the sharp main subject sits in the RIGHT half, in the middle band between 22% and 80% of the height, fully inside that band, at least 10% away from the right edge. The LEFT half from 18% to 80% of the height shows the same scene softly out of focus and calmer, so large text on top stays readable. The top and bottom 15% and the outer 8% at the left and right edges may be cropped: only background there, nothing important.
SCENE: ${motif.scene}
${mood}
ABSOLUTELY NO text, NO letters, NO numbers, NO logos, NO brand names, NO real people, NO human faces, NO hands, NO frames.`;
}

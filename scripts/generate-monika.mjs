// Full pipeline for Monika (cleaning & character like mother-in-law Ewa)
// Usage: node --env-file=.env.local scripts/generate-monika.mjs
import { GoogleGenAI, Type } from "@google/genai";
import { writeFile, mkdir } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);
const geminiKey = process.env.GEMINI_API_KEY;
const kieKey = process.env.KIE_API_KEY;
if (!geminiKey || !kieKey) throw new Error("Missing GEMINI_API_KEY or KIE_API_KEY");

const outDir = "/Users/dargrz/Projekty/stolatci.pl/public/demos";
await mkdir(outDir, { recursive: true });

const aiText = new GoogleGenAI({ apiKey: geminiKey });
const payload = {
  occasionType: "urodziny",
  recipientName: "Monika",
  hobbies: "sprzątanie, porządek w domu na błysk, ciepła i zabawna relacja z teściową Ewą (podobny charakter)",
  musicStyle: "polska piosenka biesiadno-taneczna, radosna, skoczna",
  mood: "zabawna",
};

console.log("1/4 Generowanie tekstu dla Moniki (Gemini)...");
const textRes = await aiText.models.generateContent({
  model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  contents: `Wygeneruj pełny tekst piosenki (docelowo 2:45-3:25) oraz prompty dla zamówienia:\n${JSON.stringify(payload)}`,
  config: {
    systemInstruction: [
      "Jesteś polskim autorem piosenek okolicznościowych StoLatCi.pl.",
      "Napisz ciepłą, wesołą i lekko żartobliwą piosenkę o Monice (odmiana: Moniko!), która uwielbia sprzątać na błysk i ma charakterek bardzo podobny do swojej teściowej Ewy (obie lubią porządek, rządzą w domu z uśmiechem i sercem).",
      "Struktura obowiązkowa (28-36 wersów, na pełne ~3 minuty): [Intro], [Verse 1] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Verse 2] (4-6 wersów), [Pre-Chorus] (2-4 wersy), [Chorus] (4 wersy), [Bridge] (4 wersy), [Instrumental Solo], [Final Chorus] (4-6 wersów), [Outro].",
      "Pole musicPrompt po angielsku: upbeat Polish cheerful pop-biesiada dance song, lively acoustic guitar, accordion, 124 BPM, warm Polish female or male vocals, catchy singalong chorus.",
      "Pole animationPrompt po angielsku: Pixar 3D style animation of a cheerful smiling Polish woman Monika in a cozy sunlit living room joyfully dancing with a feather duster while everything sparkles clean, warm golden lighting, 5 seconds seamless 16:9 loop, stable camera, no text, no watermarks.",
    ].join(" "),
    thinkingConfig: { thinkingBudget: 256 },
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        lyrics: { type: Type.STRING },
        musicPrompt: { type: Type.STRING },
        animationPrompt: { type: Type.STRING },
      },
      required: ["title", "lyrics", "musicPrompt", "animationPrompt"],
    },
  },
});

const meta = JSON.parse(textRes.text);
console.log("Tytuł:", meta.title);

console.log("2/4 Równolegle: Kartka + Muzyka (Kie/Suno) + Wideo (Gemini Omni 5s)...");
const aiOmni = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { apiVersion: "v1beta" } });

const cardPromise = (async () => {
  const res = await aiText.models.generateContent({
    model: "gemini-3.1-flash-image",
    contents: 'A 16:9 luxury celebratory Pixar 3D birthday card on a deep navy blue background with warm golden bokeh lights. Floating gold and navy balloons, a white frosted birthday cake with lit candles, and two crystal champagne flutes clinking. Centered in clean golden 3D lettering ONLY: "Sto Lat, Moniko!" and smaller subtitle below: "Wszystkiego najlepszego z okazji urodzin!". No hanging banners, no extra flags, no other text.',
    config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } },
  });
  const part = (res.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
  if (!part) throw new Error("Brak obrazka kartki");
  const cardPath = path.join(outDir, "monika-kartka.png");
  await writeFile(cardPath, Buffer.from(part.inlineData.data, "base64"));
  return cardPath;
})();

const musicPromise = (async () => {
  const res = await fetch("https://api.kie.ai/api/v1/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${kieKey}` },
    body: JSON.stringify({
      customMode: true,
      instrumental: false,
      model: process.env.KIE_MUSIC_MODEL || "V4_5",
      title: meta.title,
      prompt: meta.lyrics,
      style: meta.musicPrompt,
      callBackUrl: "https://stolatci.pl/api/webhooks/kie",
    }),
  });
  const submitData = await res.json();
  const taskId = submitData?.data?.taskId;
  if (!taskId) throw new Error("Kie submit failed: " + JSON.stringify(submitData));
  console.log("Kie taskId:", taskId);

  for (let i = 0; i < 35; i++) {
    await new Promise((r) => setTimeout(r, 8000));
    const st = await fetch(
      `https://api.kie.ai/api/v1/generate/record-info?taskId=${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${kieKey}` } }
    );
    const info = await st.json();
    const status = info?.data?.status;
    console.log(`Kie poll #${i + 1}:`, status);
    if (status === "SUCCESS") {
      const url = info?.data?.response?.sunoData?.[0]?.audioUrl;
      if (!url) throw new Error("Brak audioUrl w Kie");
      const audioRes = await fetch(url);
      const mp3Path = path.join(outDir, "monika.mp3");
      await writeFile(mp3Path, Buffer.from(await audioRes.arrayBuffer()));
      return mp3Path;
    }
    if (status === "FAILED") throw new Error("Kie failed: " + JSON.stringify(info));
  }
  throw new Error("Kie timeout");
})();

const videoPromise = (async () => {
  const interaction = await aiOmni.interactions.create({
    model: process.env.VIDEO_MODEL || "gemini-omni-flash-preview",
    input: [
      {
        type: "text",
        text: `${meta.animationPrompt} Exactly 5 seconds long, stable camera, Pixar 3D style, no text, no watermarks.`,
      },
    ],
  });
  console.log("Omni usage:", JSON.stringify(interaction.usage));
  const data = interaction.output_video?.data;
  if (!data) throw new Error("Brak wideo z Gemini Omni");
  const rawPath = path.join(outDir, "monika-raw.mp4");
  await writeFile(rawPath, Buffer.from(data, "base64"));
  return rawPath;
})();

const [cardPath, mp3Path, rawPath] = await Promise.all([cardPromise, musicPromise, videoPromise]);

console.log("3/4 Tworzenie bezszwowej pętli...");
const loopPath = path.join(outDir, "monika-loop.mp4");
await execFileAsync("/Users/dargrz/Projekty/stolatci.pl/scripts/make-loop.sh", [
  rawPath,
  loopPath,
  "1.2",
]);

console.log("4/4 Montaż finalnego teledysku 1080p z kartką na początku i końcu...");
const { stdout: durOut } = await execFileAsync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3Path,
]);
const dur = Number.parseFloat(durOut.trim());
const introDur = 3.5;
const outroDur = 3.5;
const fadeDur = 0.8;
const midDur = Math.max(4, dur - introDur - outroDur + fadeDur * 2);
const offset1 = (introDur - fadeDur).toFixed(2);
const offset2 = (introDur - fadeDur + midDur - fadeDur).toFixed(2);

const filterComplex = [
  `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=in:st=0:d=0.6[intro]`,
  `[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,trim=duration=${midDur.toFixed(2)},setpts=PTS-STARTPTS[mid]`,
  `[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=out:st=2.8:d=0.7[outro]`,
  `[intro][mid]xfade=transition=fade:duration=${fadeDur}:offset=${offset1}[v1]`,
  `[v1][outro]xfade=transition=fade:duration=${fadeDur}:offset=${offset2}[vout]`,
].join(";");

const finalPath = path.join(outDir, "monika-teledysk.mp4");
await execFileAsync("ffmpeg", [
  "-y", "-v", "error",
  "-loop", "1", "-t", String(introDur), "-i", cardPath,
  "-stream_loop", "-1", "-i", loopPath,
  "-loop", "1", "-t", String(outroDur), "-i", cardPath,
  "-i", mp3Path,
  "-filter_complex", filterComplex,
  "-map", "[vout]", "-map", "3:a:0",
  "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
  finalPath,
]);

const { stdout: probeOut } = await execFileAsync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration,size", "-of", "default=nw=1", finalPath,
]);
console.log("GOTOWE:", finalPath);
console.log(probeOut.trim());

function assTime(cs) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${Math.floor(cs / 360000)}:${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

/** Vertical lyrics sit low but inside the centre 4:5 of the frame (y 285–1635), the part the Facebook feed shows. */
export function buildKaraokeAss(words, vertical = false) {
  const events = [];
  let line = [];
  function flush() {
    if (!line.length) return;
    const start = line[0].start;
    const end = Math.max(line.at(-1).end, line.at(-1).start + 1);
    const text = line.map((w, i) => {
      const duration = Math.max(1, Math.min(w.end, line[i + 1]?.start ?? end) - w.start);
      return `{\\kt${w.start - start}\\kf${duration}}${w.text}`;
    }).join(" ");
    events.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Gift,,0,0,0,,${text}`);
    line = [];
  }
  for (const { word, startS, endS } of words) {
    if (typeof word !== "string" || !Number.isFinite(startS) || !Number.isFinite(endS) || startS < 0 || endS < startS)
      throw new Error("Invalid karaoke timing");
    // Keep lyrics inert in ASS: braces and backslashes introduce formatting commands.
    const text = word.replace(/[{}\\]/g, "").trim().replace(/\s+/g, " ");
    if (!text) continue;
    const start = Math.round(startS * 100);
    const end = Math.round(endS * 100);
    const last = line.at(-1);
    if (last && (/^\s*\n/.test(word) || start - last.end > 65 ||
        line.reduce((n, w) => n + w.text.length + 1, text.length) > (vertical ? 28 : 48))) flush();
    line.push({ text, start, end });
    if (/\n\s*$/.test(word)) flush();
  }
  flush();
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${vertical ? 1080 : 1920}
PlayResY: ${vertical ? 1920 : 1080}
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Gift,DejaVu Sans,${vertical ? 54 : 62},&H002A1066,&H00695E58,&H00F0F6FC,&H00F0F6FC,-1,0,0,0,100,100,0,0,3,7,0,2,70,70,${vertical ? 360 : 100},1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join("\n")}
`;
}

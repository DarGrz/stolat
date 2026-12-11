import { readFile } from "node:fs/promises";
import path from "node:path";
import React from "react";
import { ImageResponse } from "next/og";
import { formCardTitleSize, type FormCardText } from "./index";

/**
 * Lettering of the default card ("Jak w podglądzie"), drawn by our code over the picture like the
 * order form's preview: "Piosenka dla …" in Dancing Script, the occasion and the sender in Lora,
 * a small gold divider with a heart and the wish. Fonts: assets/fonts/card (OFL).
 */
const W = 1920;
const H = 1080;
const FONT_DIR = path.join(process.cwd(), "assets", "fonts", "card");
const CREAM = "#fbf6ef";

type Font = { name: string; data: Buffer; weight: 400 | 500 | 700; style: "normal" | "italic" };
let fonts: Promise<Font[]> | null = null;
function loadFonts(): Promise<Font[]> {
  fonts ??= Promise.all([
    ["Dancing Script", "dancing-script-latin-700-normal.woff", 700, "normal"],
    ["Dancing Script", "dancing-script-latin-ext-700-normal.woff", 700, "normal"],
    ["Lora", "lora-latin-500-normal.woff", 500, "normal"],
    ["Lora", "lora-latin-ext-500-normal.woff", 500, "normal"],
    ["Lora", "lora-latin-500-italic.woff", 500, "italic"],
    ["Lora", "lora-latin-ext-500-italic.woff", 500, "italic"],
  ].map(async ([name, file, weight, style]) => ({
    name: name as string, data: await readFile(path.join(FONT_DIR, file as string)), weight: weight as Font["weight"], style: style as Font["style"],
  })));
  return fonts;
}

/** The finished 16:9 card (PNG, 1920x1080): the picture with the lettering on its creamy lower part. */
export async function renderFormCard(picture: Buffer, text: FormCardText): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const bg = await sharp(picture).resize(W, H, { fit: "cover", position: "top" }).jpeg({ quality: 92 }).toBuffer();
  const title = `Piosenka ${text.recipient}`;
  const titleSize = formCardTitleSize(title);
  const res = new ImageResponse(
    <div style={{ width: W, height: H, display: "flex", position: "relative", background: CREAM }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered by Satori, not in a browser */}
      <img src={`data:image/jpeg;base64,${bg.toString("base64")}`} width={W} height={H} alt="" style={{ position: "absolute", left: 0, top: 0, width: W, height: H }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: H * 0.66, display: "flex", background: `linear-gradient(to bottom, rgba(251,246,239,0) 0%, rgba(251,246,239,0.78) 34%, ${CREAM} 58%)` }} />
      <div style={{ position: "absolute", left: 80, right: 80, bottom: 46, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", color: "#66102a" }}>
        <div style={{ fontFamily: "Dancing Script", fontWeight: 700, fontSize: titleSize, lineHeight: 1.02 }}>{title}</div>
        {text.occasion && <div style={{ fontFamily: "Lora", fontWeight: 500, fontSize: 44, marginTop: 6, color: "#9b5a2a" }}>{text.occasion}</div>}
        {text.sender && <div style={{ fontFamily: "Lora", fontStyle: "italic", fontWeight: 500, fontSize: 50, marginTop: 10, color: "#5a3a40" }}>{text.sender}</div>}
        <div style={{ display: "flex", alignItems: "center", marginTop: 16 }}>
          <div style={{ width: 120, height: 2, background: "linear-gradient(90deg, rgba(201,160,99,0), #c9a063)" }} />
          <div style={{ fontFamily: "Lora", fontSize: 26, color: "#b8894a", margin: "0 14px" }}>♥</div>
          <div style={{ width: 120, height: 2, background: "linear-gradient(90deg, #c9a063, rgba(201,160,99,0))" }} />
        </div>
        <div style={{ fontFamily: "Lora", fontStyle: "italic", fontWeight: 500, fontSize: 46, marginTop: 12 }}>{text.wish}</div>
      </div>
    </div>,
    { width: W, height: H, fonts: await loadFonts() },
  );
  return Buffer.from(await res.arrayBuffer());
}

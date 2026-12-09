import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { GoogleGenAI } from "@google/genai";
import type { AiConfig } from "@/lib/ai-config/schema";
import { deleteFromStorage, downloadFromStorage, uploadToStorage } from "@/lib/storage";
import type { OrderRecord } from "@/types/order";

/**
 * "Karta ze zdjęcia" (paid extra): the customer uploads a photo of the recipient (and, optionally,
 * one of themself), we check it and cut out the chosen face; the card is then drawn with that face
 * (workflows/production/photo-card). Photos stay in private storage, the film is never published,
 * and the photos are deleted 10 days after delivery (or with an unpaid order after 48 h).
 */

/** Longest side of a stored upload (the browser already scales it down before sending). */
const MAX_SIDE = 1600;
/** A face narrower than this (pixels in the stored upload) is too small to keep the likeness. */
export const MIN_FACE_PX = 90;
/** Uploads not used by an order are deleted after this long. */
export const UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;
/** Photos of a delivered order are kept this long (re-makes, complaints), then deleted. */
export const KEEP_AFTER_DELIVERY_MS = 10 * 24 * 60 * 60 * 1000;

const UPLOAD_DIR = "video/photo-uploads";

/** A face found in the photo: x, y, width, height as fractions of the photo (0–1). */
export interface PhotoFace { box: [number, number, number, number]; small: boolean }

export type PhotoCheck =
  | { ok: true; faces: PhotoFace[]; width: number; height: number }
  | { ok: false; error: string };

/** What the vision model reports about a photo (data for checkPhotoVerdict). */
export interface PhotoInspection {
  faces: Array<{ box_2d: [number, number, number, number]; minor?: boolean }>;
  minor?: boolean;
  nudity?: boolean;
  famous?: boolean;
  fromInternet?: boolean;
}

const INSPECT = `You check a photo a customer uploads so that the face of a person can be put on a personalised birthday card.
Answer with JSON only, no other text:
{"faces":[{"box_2d":[ymin,xmin,ymax,xmax],"minor":false}],"minor":false,"nudity":false,"famous":false,"fromInternet":false}
- faces: every clearly visible human face (not faces on posters, screens or in paintings), box_2d normalised to 0–1000; "minor": true when that person looks younger than 18.
- minor: true when ANY person in the photo, anywhere (also in the background), looks like a child or teenager under 18.
- nudity: true for nudity, underwear or swimwear focus, sexual or otherwise indecent content, violence or gore.
- famous: true when a person looks like a well-known celebrity, politician, athlete or other public figure.
- fromInternet: true for a screenshot, a press, stock or advertising photo, a photo with a watermark, a photographer's caption or a logo over it, a magazine cover, a meme or a drawing. A private photo (also a nice portrait or a wedding photo) is false.`;

/** Polish message for a rejected photo, or null when it may be used. */
export function checkPhotoVerdict(r: PhotoInspection): string | null {
  if (r.nudity) return "Tego zdjęcia nie możemy użyć. Wybierz inne zdjęcie.";
  if (r.minor || r.faces.some((f) => f.minor)) return "Na zdjęciu widać dziecko lub osobę niepełnoletnią. Wybierz zdjęcie, na którym są tylko dorośli.";
  if (r.famous || r.fromInternet) return "To zdjęcie wygląda na zdjęcie z internetu lub osoby publicznej. Użyj prywatnego zdjęcia osoby, która zgodziła się na jego użycie.";
  if (!r.faces.length) return "Nie widzimy na zdjęciu twarzy. Wybierz zdjęcie, na którym dobrze widać twarz.";
  return null;
}

function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "replace_me") throw new Error("Brak klucza GEMINI_API_KEY.");
  return new GoogleGenAI({ apiKey });
}

/** The photo upright (EXIF), scaled to at most MAX_SIDE, as JPEG. */
export async function normalizePhoto(input: Buffer): Promise<{ image: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(input, { failOn: "error" }).rotate()
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
  return { image: data, width: info.width, height: info.height };
}

function parseInspection(text: string): PhotoInspection {
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const raw = JSON.parse(json) as Partial<PhotoInspection>;
  const faces = Array.isArray(raw.faces) ? raw.faces.filter((f) => Array.isArray(f?.box_2d) && f.box_2d.length === 4 && f.box_2d.every((n) => Number.isFinite(n))) : [];
  return { ...raw, faces };
}

/** Checks a photo with the vision model and lists its faces (largest first). */
export async function checkPhoto(cfg: AiConfig, image: Buffer, width: number, height: number): Promise<PhotoCheck> {
  const res = await gemini().models.generateContent({
    model: cfg.models.geminiText,
    contents: [{ inlineData: { mimeType: "image/jpeg", data: image.toString("base64") } }, { text: INSPECT }],
    config: { responseMimeType: "application/json" },
  });
  let inspection: PhotoInspection;
  try {
    inspection = parseInspection(res.text ?? "");
  } catch {
    throw new Error("Nie udało się sprawdzić zdjęcia.");
  }
  const error = checkPhotoVerdict(inspection);
  if (error) return { ok: false, error };
  const faces = inspection.faces.map(({ box_2d: [ymin, xmin, ymax, xmax] }): PhotoFace => {
    const box: PhotoFace["box"] = [xmin / 1000, ymin / 1000, Math.max(0, xmax - xmin) / 1000, Math.max(0, ymax - ymin) / 1000];
    return { box, small: box[2] * width < MIN_FACE_PX };
  }).filter((f) => f.box[2] > 0 && f.box[3] > 0)
    .sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3])
    .slice(0, 12);
  if (!faces.length) return { ok: false, error: "Nie widzimy na zdjęciu twarzy. Wybierz zdjęcie, na którym dobrze widać twarz." };
  return { ok: true, faces, width, height };
}

/**
 * The area around a face kept for the card: head and shoulders (about 2.6 face widths wide,
 * 3.2 face heights tall, the face in the upper part), inside the photo. Pixels.
 */
export function faceCrop(face: PhotoFace["box"], width: number, height: number): { left: number; top: number; width: number; height: number } {
  const [x, y, w, h] = face;
  const cw = Math.min(1, w * 2.6), ch = Math.min(1, h * 3.2);
  const cx = x + w / 2;
  let left = cx - cw / 2, top = y - h * 0.9;
  left = Math.min(Math.max(0, left), 1 - cw);
  top = Math.min(Math.max(0, top), 1 - ch);
  const px = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v * max)));
  const l = px(left, width), t = px(top, height);
  return { left: l, top: t, width: Math.max(1, Math.min(width - l, px(cw, width))), height: Math.max(1, Math.min(height - t, px(ch, height))) };
}

/** Saved upload: the photo and its check, so the order uses only a checked photo and face. */
interface UploadRecord { faces: PhotoFace[]; width: number; height: number; checkedAt: string }

export async function saveUpload(image: Buffer, check: Extract<PhotoCheck, { ok: true }>): Promise<string> {
  const id = randomUUID();
  const record: UploadRecord = { faces: check.faces, width: check.width, height: check.height, checkedAt: new Date().toISOString() };
  await Promise.all([
    uploadToStorage(`${UPLOAD_DIR}/${id}.jpg`, image, "image/jpeg"),
    uploadToStorage(`${UPLOAD_DIR}/${id}.json`, Buffer.from(JSON.stringify(record)), "application/json"),
  ]);
  return id;
}

/**
 * The chosen face of an upload, cut out and stored with the order. Throws a Polish message when
 * the upload is gone, too old or the face cannot be used.
 */
export async function takeFace(uploadId: string, faceIndex: number, target: string): Promise<string> {
  let record: UploadRecord, image: Buffer;
  try {
    [record, image] = await Promise.all([
      downloadFromStorage(`${UPLOAD_DIR}/${uploadId}.json`).then((b) => JSON.parse(b.toString("utf8")) as UploadRecord),
      downloadFromStorage(`${UPLOAD_DIR}/${uploadId}.jpg`),
    ]);
  } catch {
    throw new Error("Zdjęcie wygasło. Dodaj je ponownie w kroku „Zdjęcie”.");
  }
  if (Date.now() - Date.parse(record.checkedAt) > UPLOAD_TTL_MS) throw new Error("Zdjęcie wygasło. Dodaj je ponownie w kroku „Zdjęcie”.");
  const face = record.faces[faceIndex];
  if (!face) throw new Error("Wskaż twarz na zdjęciu w kroku „Zdjęcie”.");
  if (face.small) throw new Error("Wybrana twarz jest za mała. Dodaj zdjęcie, na którym ta osoba jest bliżej.");
  const crop = await sharp(image).extract(faceCrop(face.box, record.width, record.height)).jpeg({ quality: 92 }).toBuffer();
  return uploadToStorage(target, crop, "image/jpeg");
}

/** Deletes the uploads an order used (best effort). */
export async function deleteUploads(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await deleteFromStorage(ids.flatMap((id) => [`${UPLOAD_DIR}/${id}.jpg`, `${UPLOAD_DIR}/${id}.json`])).catch((e: unknown) => console.error("[photo] uploads not deleted:", e));
}

/** The order's photo files (faces and the card made before payment). */
export function orderPhotoFiles(order: Pick<OrderRecord, "photo" | "assets">): string[] {
  return [order.photo?.recipient, order.photo?.self, order.assets?.photoCard].filter((p): p is string => Boolean(p));
}

import sharp from "sharp";
import { sql } from "./db";
import { sniff, blobOn, putBlob } from "./images";

// «Дэлхий хаана» мэдээний зураг: Бот API-аас ирсэн холбоосоор зургийг татаж, 1600px хүртэл WEBP болгон хадгална.
const MAX_IN = 12_000_000;

function badHost(h) {
  h = String(h || "").toLowerCase();
  return !h.includes(".") || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")
    || /^(\d+\.){3}\d+$/.test(h) || h.startsWith("[");
}

// { url, source } шалгана. Алдаа бол { error }
export function cleanImage(raw) {
  const url = String(raw?.url || "").trim();
  const source = String(raw?.source || "").trim().replace(/\s+/g, " ").slice(0, 150);
  const page = String(raw?.page || "").trim();
  let u;
  try { u = new URL(url); } catch (e) { return { error: "Зургийн холбоос (image.url) буруу байна" }; }
  if (u.protocol !== "https:" || badHost(u.hostname)) return { error: "Зургийн холбоос https нийтийн хаяг байна" };
  if (!source) return { error: "Зургийн эх сурвалж, зохиогчийг (image.source) бичнэ үү" };
  return { url: u.href, source, page: /^https?:\/\/\S+$/i.test(page) ? page.slice(0, 300) : null };
}

// Зургийг татаж images хүснэгтэд хадгална. Амжилттай бол зургийн дугаар, үгүй бол алдааны тайлбар
export async function storeRemoteImage(ownerId, url) {
  let res;
  try {
    res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (compatible; ScienceSparkBot/1.0)", Accept: "image/*" } });
  } catch (e) {
    return { error: "Зургийг татаж чадсангүй" };
  }
  if (!res.ok) return { error: `Зургийг татаж чадсангүй (${res.status})` };
  if (Number(res.headers.get("content-length") || 0) > MAX_IN) return { error: "Зураг хэт том байна" };
  const raw = Buffer.from(await res.arrayBuffer());
  if (raw.length > MAX_IN) return { error: "Зураг хэт том байна" };
  let buf, info;
  try {
    const out = await sharp(raw, { failOn: "none" }).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    buf = out.data; info = out.info;
  } catch (e) {
    return { error: "Зургийн файл уншигдсангүй (JPG, PNG, WEBP байна)" };
  }
  if (info.width < 400) return { error: "Зураг хэт жижиг байна (400px-ээс өргөн байна)" };
  const mime = sniff(buf) || "image/webp";
  let stored = null;
  if (blobOn()) {
    try { stored = await putBlob(`w${ownerId}`, buf, mime); } catch (e) { console.error("blob upload failed", e?.message || e); }
  }
  const [r] = stored
    ? await sql`INSERT INTO images (owner_id, mime, url, width, height, bytes) VALUES (${ownerId}, ${mime}, ${stored}, ${info.width}, ${info.height}, ${buf.length}) RETURNING id`
    : await sql`INSERT INTO images (owner_id, mime, data, width, height, bytes)
                VALUES (${ownerId}, ${mime}, decode(${buf.toString("base64")}, 'base64'), ${info.width}, ${info.height}, ${buf.length}) RETURNING id`;
  return { id: r.id };
}

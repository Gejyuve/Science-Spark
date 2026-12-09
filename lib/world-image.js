import sharp from "sharp";
import { sql } from "./db";
import { sniff, blobOn, putBlob } from "./images";
import { cleanInfographic, renderInfographic, INFO_SOURCE } from "./infographic";

// «Дэлхий хаана» мэдээний зураг: Бот API-аас ирсэн холбоосоор зургийг татаж, 1600px хүртэл WEBP болгон хадгална.
const MAX_IN = 12_000_000;

function badHost(h) {
  h = String(h || "").toLowerCase();
  return !h.includes(".") || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")
    || /^(\d+\.){3}\d+$/.test(h) || h.startsWith("[");
}

// { url?, page?, source } шалгана. url байхгүй бол page хуудасны og:image-ийг хожим уншина. Алдаа бол { error }
export function cleanImage(raw) {
  const url = String(raw?.url || "").trim();
  const source = String(raw?.source || "").trim().replace(/\s+/g, " ").slice(0, 150);
  const page = String(raw?.page || "").trim();
  if (!url && /^https:\/\/\S+$/i.test(page)) {
    if (!source) return { error: "Зургийн эх сурвалж, зохиогчийг (image.source) бичнэ үү" };
    return { url: null, source, page: page.slice(0, 300) };
  }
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
  return storeImageBuffer(ownerId, buf, info);
}

// Бэлэн WEBP буферийг Blob (эсвэл DB) -д хадгална
export async function storeImageBuffer(ownerId, buf, info) {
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

// Хуудасны og:image (эсвэл twitter:image) зургийн холбоосыг олно
export async function pageImage(page) {
  let html = "";
  try {
    const res = await fetch(page, { redirect: "follow", signal: AbortSignal.timeout(10000), headers: { "User-Agent": "Mozilla/5.0 (compatible; ScienceSparkBot/1.0)", Accept: "text/html" } });
    if (!res.ok) return null;
    html = (await res.text()).slice(0, 2_000_000);
  } catch (e) {
    return null;
  }
  const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["'][^>]*>/i);
  const c = m && m[0].match(/content=["']([^"']+)["']/i);
  if (!c) return null;
  try {
    const u = new URL(c[1].replace(/&amp;/g, "&"), page);
    return u.protocol === "https:" && !badHost(u.hostname) ? u.href : null;
  } catch (e) {
    return null;
  }
}

// Редакторт санал болгох 1-3 зураг: тус бүрийг татаж хадгална. Амжилттай нь [{ id, source, url }]
export async function storeImageOptions(ownerId, list) {
  const out = [];
  const errors = [];
  for (const raw of list.slice(0, 3)) {
    const img = cleanImage(raw);
    if (img.error) { errors.push(img.error); continue; }
    const url = img.url || (await pageImage(img.page));
    if (!url) { errors.push("Хуудаснаас зураг олдсонгүй"); continue; }
    const got = await storeRemoteImage(ownerId, url);
    if (got.error) { errors.push(got.error); continue; }
    out.push({ id: got.id, source: img.source, url: img.page });
  }
  return { options: out, error: out.length ? null : errors[0] || "Зураг алга" };
}

// Мэдээний агуулгаас инфографик зурж хадгална: { option } эсвэл { error }
export async function storeInfographic(ownerId, raw) {
  const spec = cleanInfographic(raw);
  if (spec.error) return spec;
  try {
    const r = await renderInfographic(spec);
    const got = await storeImageBuffer(ownerId, r.data, { width: r.width, height: r.height });
    return { option: { id: got.id, source: INFO_SOURCE, url: null, info: true } };
  } catch (e) {
    console.error("infographic failed", e?.message || e);
    return { error: "Инфографик зурж чадсангүй" };
  }
}

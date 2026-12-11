import sharp from "sharp";
import { sql } from "./db";
import { readBlob } from "./images";
import { storeImageBuffer } from "./world-image";

// PR #220-оос өмнө нийтлэл, мэдээний коверыг 740:280 (1600x605) харьцаагаар тайрч хадгалдаг байсан.
// Одоо ковер 16:9 тул тэр зургийг томруулж тайрахад бүдэг харагдана. Тайрахаас өмнөх эх зураг (meta.cover.src)
// хадгалагдсан нийтлэлүүдийн коверыг эх зургаас нь 16:9-өөр (1600x900 хүртэл) нэг удаа дахин тайрна.
const MARK = "cover169:2026-12-11";
const RATIO = 16 / 9;
let started = false;

async function imageBuffer(id) {
  const [r] = await sql`SELECT url, CASE WHEN url IS NULL THEN encode(data, 'base64') END AS b64 FROM images WHERE id = ${id}`;
  if (!r) return null;
  if (!r.url) return r.b64 ? Buffer.from(r.b64, "base64") : null;
  const body = await readBlob(r.url);
  return body ? Buffer.from(await new Response(body).arrayBuffer()) : null;
}

// "50% 30%" -> { x: 50, y: 30 }
function parsePos(v) {
  const m = String(v || "").match(/^(\d{1,3})% (\d{1,3})%$/);
  return m ? { x: Math.min(100, +m[1]), y: Math.min(100, +m[2]) } : { x: 50, y: 50 };
}

// Эх зургаас 16:9 хэсгийг (ImageInput-ийн render()-тэй ижил тооцоогоор) тайрч, 1600px хүртэл WEBP болгоно
export async function crop169(buf, posStr) {
  const { data: flat, info: meta } = await sharp(buf, { failOn: "none" }).rotate().toBuffer({ resolveWithObject: true });
  const iw = meta.width, ih = meta.height;
  const pos = parsePos(posStr);
  let left = 0, top = 0, w = iw, h = ih;
  if (iw / ih > RATIO) { w = Math.round(ih * RATIO); left = Math.round(((iw - w) * pos.x) / 100); }
  else { h = Math.round(iw / RATIO); top = Math.round(((ih - h) * pos.y) / 100); }
  const out = await sharp(flat)
    .extract({ left, top, width: w, height: h })
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer({ resolveWithObject: true });
  return { buf: out.data, info: out.info };
}

export async function fixOldCovers() {
  if (started || process.env.VERCEL_ENV === "preview") return;
  started = true;
  try {
    // Тэмдгийг эхэнд нь авч, хэд хэдэн сервер зэрэг ажиллахаас сэргийлнэ
    const claim = await sql`INSERT INTO world_seed (name) VALUES (${MARK}) ON CONFLICT DO NOTHING RETURNING name`;
    if (!claim.length) return;
    const rows = await sql`
      SELECT p.id, p.image_id, p.meta->'cover'->>'src' AS src, p.meta->'cover'->>'pos' AS pos, i.owner_id, i.width, i.height
      FROM posts p JOIN images i ON i.id = p.image_id
      WHERE p.kind IN ('Нийтлэл', 'Мэдээ')
        AND p.meta->'cover'->>'img' = p.image_id::text
        AND p.meta->'cover'->>'src' ~ '^[0-9]+$'
      ORDER BY p.id`;
    let fixed = 0;
    for (const r of rows) {
      try {
        if (r.width && r.height && Math.abs(r.width / r.height - RATIO) / RATIO < 0.02) continue;
        const src = await imageBuffer(Number(r.src));
        if (!src) continue;
        const { buf, info } = await crop169(src, r.pos);
        const { id } = await storeImageBuffer(r.owner_id, buf, info);
        await sql`UPDATE posts SET image_id = ${id}, meta = jsonb_set(meta, '{cover,img}', to_jsonb(${id}::int))
                  WHERE id = ${r.id} AND image_id = ${r.image_id}`;
        fixed++;
      } catch (e) {
        console.error("cover fix failed", r.id, e?.message || e);
      }
    }
    console.log("cover fix done", fixed, "of", rows.length);
  } catch (e) {
    started = false;
    await sql`DELETE FROM world_seed WHERE name = ${MARK}`.catch(() => {});
  }
}

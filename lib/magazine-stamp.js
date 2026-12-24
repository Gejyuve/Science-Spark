import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import opentype from "opentype.js";
import { SITE_NAME } from "@/lib/brand";

// Сэтгүүлийн хуудсыг сервер дээр боловсруулна:
// - stampPage: уншигчийн нэртэй усан тэмдгийг (watermark) зурагт нь шууд шингээнэ (CSS биш тул арилгах боломжгүй)
// - blurPage: түгжээтэй хуудасны жижигрүүлж бүдгэрүүлсэн хувилбар. Тод зураг хэрэглэгч рүү огт очихгүй.
// Бичгийг фонтоор биш path болгож зурна (Vercel дээр системийн фонт байхгүй тул).

let fontP = null;
const font = () => (fontP ||= readFile(join(process.cwd(), "lib/og-assets/Inter-SemiBold.otf")).then((b) =>
  opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))));

const toBuf = async (body) => (Buffer.isBuffer(body) ? body : Buffer.from(await new Response(body).arrayBuffer()));
const f1 = (n) => Math.round(n * 10) / 10;

const fit = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// Усан тэмдэг: уншигчийн нэр бүхий мөрийг хуудас даяар ташуу, бүдгээр давтана
async function markSvg(W, H, { name, issue, date }, dark) {
  const f = await font();
  const size = Math.max(14, Math.round(W * 0.026));
  const text = `${fit(String(name || ""), 32)}       ${SITE_NAME} №${issue}       ${date}`;
  const line = f.getPath(text, 0, 0, size).toPathData(1);
  const w = f.getAdvanceWidth(text, size) + size * 3;
  const gapY = size * 5.2;
  const diag = Math.ceil(Math.hypot(W, H));
  const rows = [];
  for (let y = -diag / 2, k = 0; y < diag / 2; y += gapY, k++) {
    const shift = (k % 2) * (w / 2);
    for (let x = -diag / 2 - w + shift; x < diag / 2; x += w) rows.push(`<use xlink:href="#l" x="${f1(x)}" y="${f1(y)}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><path id="l" d="${line}"/></defs>
  <g fill="${dark ? "#ffffff" : "#0f172a"}" opacity="${dark ? 0.14 : 0.09}" transform="translate(${f1(W / 2)} ${f1(H / 2)}) rotate(-30)">${rows.join("")}</g>
</svg>`;
}

export async function stampPage(body, info) {
  const buf = await toBuf(body);
  const img = sharp(buf);
  const { width, height } = await img.metadata();
  if (!width || !height) return { body: buf, mime: null };
  // Бараан хуудсанд цайвар, цайвар хуудсанд бараан бичгээр
  const st = await sharp(buf).stats().catch(() => null);
  const lum = st ? (st.channels[0].mean * 0.3 + st.channels[1].mean * 0.59 + st.channels[2].mean * 0.11) : 255;
  const svg = Buffer.from(await markSvg(width, height, info, lum < 110));
  const out = await img.composite([{ input: svg }]).webp({ quality: 84 }).toBuffer();
  return { body: out, mime: "image/webp" };
}

// Түгжээтэй хуудас: 420px өргөн болгож бүдгэрүүлнэ. Зураг, гарчгийн хэлбэр харагдана, бичиг уншигдахгүй.
export async function blurPage(body) {
  const buf = await toBuf(body);
  const out = await sharp(buf).resize({ width: 420, withoutEnlargement: true }).blur(3.2).webp({ quality: 62 }).toBuffer();
  return { body: out, mime: "image/webp" };
}

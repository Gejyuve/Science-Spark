import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import opentype from "opentype.js";

// Сэтгүүлийн хуудсыг сервер дээр боловсруулна:
// - stampPage: уншигчийн нэртэй дугуй тамгыг зураг дээр нь шууд «дарна» (CSS биш, зурагт шингэсэн тул арилгах боломжгүй)
// - blurPage: түгжээтэй хуудасны жижигрүүлж бүдгэрүүлсэн хувилбар. Тод зураг хэрэглэгч рүү огт очихгүй.
// Бичгийг фонтоор биш path болгож зурна (Vercel дээр системийн фонт байхгүй тул).

let fontP = null;
const font = () => (fontP ||= readFile(join(process.cwd(), "lib/og-assets/Inter-SemiBold.otf")).then((b) =>
  opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))));

const toBuf = async (body) => (Buffer.isBuffer(body) ? body : Buffer.from(await new Response(body).arrayBuffer()));
const f1 = (n) => Math.round(n * 10) / 10;
const DEG = Math.PI / 180;

// Тойргийн дагуу бичиг: top = дээд нуман дээр (гадагш харсан), эс бөгөөс доод нуман дээр (зүүнээс баруун тийш уншигдана)
function arcText(f, text, cx, cy, r, size, top, track) {
  const scale = size / f.unitsPerEm;
  const glyphs = f.stringToGlyphs(text);
  const adv = glyphs.map((g) => g.advanceWidth * scale + track);
  const total = adv.reduce((a, b) => a + b, 0) - track;
  let at = 0;
  return glyphs.map((g, k) => {
    const mid = (at + adv[k] / 2 - track / 2) / r;
    at += adv[k];
    const th = top ? -Math.PI / 2 - total / 2 / r + mid : Math.PI / 2 + total / 2 / r - mid;
    const rot = top ? th / DEG + 90 : th / DEG - 90;
    const d = g.getPath(-(g.advanceWidth * scale) / 2, 0, size).toPathData(1);
    return d ? `<path transform="translate(${f1(cx + r * Math.cos(th))} ${f1(cy + r * Math.sin(th))}) rotate(${f1(rot)})" d="${d}"/>` : "";
  }).join("");
}

function lineText(f, text, cx, y, size) {
  const p = f.getPath(text, 0, 0, size);
  const w = f.getAdvanceWidth(text, size);
  return `<path transform="translate(${f1(cx - w / 2)} ${f1(y)})" d="${p.toPathData(1)}"/>`;
}

const fit = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// Тамганы SVG: давхар хүрээ, дээд нуман дээр уншигчийн нэр, доор SCIENCE SPARK · №N, голд од + огноо
async function stampSvg(W, H, { name, issue, date }, dark) {
  const f = await font();
  const D = Math.round(Math.min(W, H) * 0.24);
  const R = D / 2;
  const pad = Math.round(W * 0.045);
  const cx = W - pad - R, cy = H - pad - R;
  const ink = dark ? "#5eead4" : "#0f766e";
  const sw = D * 0.022;
  const ringIn = R * 0.7;
  const big = R * 0.16;
  const topName = fit(String(name || "").toUpperCase(), 24);
  const nameSize = topName.length > 16 ? big * 0.85 : big * 1.05;
  const star = (s) => `M0 ${-s}C0 ${-s * 0.33} ${s * 0.33} 0 ${s} 0C${s * 0.33} 0 0 ${s * 0.33} 0 ${s}C0 ${s * 0.33} ${-s * 0.33} 0 ${-s} 0C${-s * 0.33} 0 0 ${-s * 0.33} 0 ${-s}Z`;
  const dots = [180, 0].map((a) => `<circle cx="${f1(cx + R * 0.8 * Math.cos(a * DEG))}" cy="${f1(cy + R * 0.8 * Math.sin(a * DEG))}" r="${f1(sw * 1.2)}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <g opacity="${dark ? 0.6 : 0.55}" fill="${ink}" transform="rotate(-14 ${f1(cx)} ${f1(cy)})">
    <circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(R - sw)}" fill="none" stroke="${ink}" stroke-width="${f1(sw * 2)}"/>
    <circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(R - sw * 3.2)}" fill="none" stroke="${ink}" stroke-width="${f1(sw * 0.7)}"/>
    <circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(ringIn)}" fill="none" stroke="${ink}" stroke-width="${f1(sw * 0.9)}"/>
    ${arcText(f, topName, cx, cy, R * 0.775, nameSize, true, nameSize * 0.12)}
    ${arcText(f, `SCIENCE SPARK · №${issue}`, cx, cy, R * 0.865, big * 0.8, false, big * 0.1)}
    ${dots}
    <path transform="translate(${f1(cx)} ${f1(cy - R * 0.12)})" d="${star(R * 0.3)}"/>
    ${lineText(f, date, cx, cy + R * 0.42, R * 0.135)}
  </g>
</svg>`;
}

export async function stampPage(body, info) {
  const buf = await toBuf(body);
  const img = sharp(buf);
  const { width, height } = await img.metadata();
  if (!width || !height) return { body: buf, mime: null };
  // Тамга буух хэсэг бараан бол цайвар бэх, цайвар бол бараан бэх
  const D = Math.round(Math.min(width, height) * 0.3);
  const st = await sharp(buf).extract({ left: width - D, top: height - D, width: D, height: D }).stats().catch(() => null);
  const lum = st ? (st.channels[0].mean * 0.3 + st.channels[1].mean * 0.59 + st.channels[2].mean * 0.11) : 255;
  const svg = Buffer.from(await stampSvg(width, height, info, lum < 110));
  const out = await img.composite([{ input: svg }]).webp({ quality: 84 }).toBuffer();
  return { body: out, mime: "image/webp" };
}

// Түгжээтэй хуудас: 420px өргөн болгож бүдгэрүүлнэ. Зураг, гарчгийн хэлбэр харагдана, бичиг уншигдахгүй.
export async function blurPage(body) {
  const buf = await toBuf(body);
  const out = await sharp(buf).resize({ width: 420, withoutEnlargement: true }).blur(3.2).webp({ quality: 62 }).toBuffer();
  return { body: out, mime: "image/webp" };
}

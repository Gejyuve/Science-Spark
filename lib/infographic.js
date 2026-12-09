import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import opentype from "opentype.js";

// «Дэлхий хаана» мэдээний инфографик: ботоос ирсэн энгийн бүтэцтэй өгөгдлөөр (SVG биш) сервер дээр
// сайтын өнгө төрхтэй, минимал 4:3 зураг зурна. Бичгийг path болгоно (Vercel дээр системийн фонт байхгүй).
//   { type: "steps", title, items: [{ label }], note }          - эрдэмтэд юу хийсэн: 3-5 алхам
//   { type: "stats", title, items: [{ value, label }], note }   - гол тоонууд: 2-4 том тоо
export const INFO_TYPES = ["steps", "stats"];
export const INFO_SOURCE = "Science Spark инфографик";
const BAD = /["“”„«»<>—–·]/;

const W = 1200, H = 900, PAD = 80;
const C = { bg: "#ffffff", panel: "#f5f8fa", ink: "#12232e", text: "#485a66", muted: "#879dab", teal: "#00a89b", tealBg: "#e6f7f5", line: "#e3ebef" };

// Фонтын замыг бүтнээр нь бичнэ: Vercel файлын мөшгилт (tracing) зөвхөн тогтмол замыг багцад оруулдаг
const parse = (b) => opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
let boldP = null, medP = null;
const fontBold = () => (boldP ||= readFile(join(process.cwd(), "lib/og-assets/Inter-SemiBold.otf")).then(parse));
const fontMed = () => (medP ||= readFile(join(process.cwd(), "lib/og-assets/Inter-Medium.otf")).then(parse));

const clean = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// Бүтцийг шалгана. Алдаа бол { error }
export function cleanInfographic(raw) {
  if (!raw || typeof raw !== "object") return { error: "Инфографикийн өгөгдөл (infographic) буруу байна" };
  const type = INFO_TYPES.includes(raw.type) ? raw.type : null;
  if (!type) return { error: "infographic.type нь steps эсвэл stats байна" };
  const title = clean(raw.title, 80);
  const note = clean(raw.note, 70);
  const items = (Array.isArray(raw.items) ? raw.items : []).map((i) => ({ value: clean(i?.value, 12), label: clean(i?.label, 90) })).filter((i) => i.label);
  const [min, max] = type === "steps" ? [3, 5] : [2, 4];
  if (!title) return { error: "Инфографикийн гарчгийг (infographic.title) бичнэ үү" };
  if (items.length < min || items.length > max) return { error: `Инфографик ${type === "steps" ? "3-5 алхам" : "2-4 тоо"}тэй байна` };
  if (type === "stats" && items.some((i) => !i.value)) return { error: "stats төрөлд тоо бүр value-тай байна" };
  if (BAD.test(title + note + items.map((i) => i.value + i.label).join(""))) return { error: "Инфографикт хашилт, «», <>, урт зураас, дунд цэг хэрэглэхгүй" };
  return { type, title, note, items };
}

// Үгээр нь мөр болгон хуваана; maxLines-аас хэтэрвэл сүүлийнхийг «...»-ээр таслана
function wrap(f, text, size, width, maxLines) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (f.getAdvanceWidth(t, size) <= width || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    let last = lines.slice(maxLines - 1).join(" ");
    while (last && f.getAdvanceWidth(last + "...", size) > width) last = last.slice(0, -1);
    lines.splice(maxLines - 1, lines.length, last.trimEnd() + "...");
  }
  return lines;
}

const r1 = (n) => Math.round(n * 10) / 10;
const path = (f, text, x, y, size, fill) => `<path fill="${fill}" d="${f.getPath(text, x, y, size).toPathData(1)}"/>`;
const center = (f, text, cx, y, size, fill) => path(f, text, cx - f.getAdvanceWidth(text, size) / 2, y, size, fill);

// Логоны од (сайтын очны дүрс): дөрвөн хошуут
const star = (cx, cy, r, fill) => `<path fill="${fill}" d="M${cx} ${cy - r} C${cx + r * 0.16} ${cy - r * 0.16} ${cx + r * 0.16} ${cy - r * 0.16} ${cx + r} ${cy} C${cx + r * 0.16} ${cy + r * 0.16} ${cx + r * 0.16} ${cy + r * 0.16} ${cx} ${cy + r} C${cx - r * 0.16} ${cy + r * 0.16} ${cx - r * 0.16} ${cy + r * 0.16} ${cx - r} ${cy} C${cx - r * 0.16} ${cy - r * 0.16} ${cx - r * 0.16} ${cy - r * 0.16} ${cx} ${cy - r}Z"/>`;

export async function infographicSvg(spec) {
  const [bold, med] = await Promise.all([fontBold(), fontMed()]);
  const out = [];
  // Гарчиг (2 мөр хүртэл)
  const tSize = 50;
  // Баруун дээд буланд картын «Хянах» товч байрладаг тул гарчиг тэр хэсэгт орохгүй
  const tLines = wrap(bold, spec.title, tSize, W - PAD * 2 - 180, 2);
  out.push(`<rect x="${PAD}" y="${PAD - 6}" width="56" height="8" rx="4" fill="${C.teal}"/>`);
  tLines.forEach((l, i) => out.push(path(bold, l, PAD, PAD + 70 + i * 62, tSize, C.ink)));
  const top = PAD + 70 + (tLines.length - 1) * 62 + 56;
  const bottom = H - 110;
  if (spec.type === "steps") {
    const n = spec.items.length;
    const rowH = (bottom - top) / n;
    const lSize = n >= 5 ? 28 : 31;
    spec.items.forEach((it, i) => {
      const cy = top + rowH * i + rowH / 2;
      const rad = Math.min(30, rowH / 2 - 8);
      // Алхмуудыг холбосон зураас
      if (i < n - 1) out.push(`<rect x="${PAD + rad - 2}" y="${r1(cy + rad)}" width="4" height="${r1(rowH - rad * 2)}" fill="${C.tealBg}"/>`);
      out.push(`<circle cx="${PAD + rad}" cy="${r1(cy)}" r="${r1(rad)}" fill="${C.teal}"/>`);
      out.push(center(bold, String(i + 1), PAD + rad, cy + rad * 0.36, rad, "#ffffff"));
      const lines = wrap(med, it.label, lSize, W - PAD * 2 - rad * 2 - 36, 2);
      const lh = lSize * 1.3;
      const y0 = cy - ((lines.length - 1) * lh) / 2 + lSize * 0.36;
      lines.forEach((l, k) => out.push(path(med, l, PAD + rad * 2 + 36, y0 + k * lh, lSize, i === n - 1 ? C.ink : C.text)));
    });
  } else {
    const n = spec.items.length;
    const cols = n === 4 ? 2 : n;
    const rows = Math.ceil(n / cols);
    const gap = 28;
    const cw = (W - PAD * 2 - gap * (cols - 1)) / cols;
    const ch = (bottom - top - gap * (rows - 1)) / rows;
    spec.items.forEach((it, i) => {
      const x = PAD + (i % cols) * (cw + gap);
      const y = top + Math.floor(i / cols) * (ch + gap);
      out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(cw)}" height="${r1(ch)}" rx="28" fill="${C.panel}"/>`);
      let vSize = Math.min(rows === 1 ? 110 : 92, ch * 0.42);
      while (vSize > 40 && bold.getAdvanceWidth(it.value, vSize) > cw - 64) vSize -= 4;
      const lSize = cols >= 3 ? 28 : 30;
      const maxL = Math.max(1, Math.min(4, Math.floor((ch - 80 - vSize) / (lSize * 1.3))));
      const lines = wrap(med, it.label, lSize, cw - 64, maxL);
      // Тоо, тайлбарыг хайрцгийн дунд босоо тэнцүүлнэ
      const blockH = vSize * 0.74 + 22 + lines.length * lSize * 1.3;
      const vy = y + (ch - blockH) / 2 + vSize * 0.74;
      out.push(path(bold, it.value, x + 32, vy, vSize, C.teal));
      lines.forEach((l, k) => out.push(path(med, l, x + 32, vy + 22 + lSize + k * lSize * 1.3, lSize, C.text)));
    });
  }
  // Доод мөр: брэнд, эх сурвалж
  out.push(`<rect x="${PAD}" y="${H - 92}" width="${W - PAD * 2}" height="2" fill="${C.line}"/>`);
  out.push(star(PAD + 13, H - 45, 14, C.teal));
  out.push(path(bold, "Science Spark", PAD + 38, H - 35, 26, C.ink));
  if (spec.note) {
    const ns = 22;
    let note = spec.note;
    while (note && med.getAdvanceWidth(note, ns) > W - PAD * 2 - 260) note = note.slice(0, -1);
    out.push(path(med, note, W - PAD - med.getAdvanceWidth(note, ns), H - 37, ns, C.muted));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${C.bg}"/>${out.join("")}</svg>`;
}

// WEBP зураг (1200x900)
export async function renderInfographic(spec) {
  const svg = await infographicSvg(spec);
  const data = await sharp(Buffer.from(svg)).webp({ quality: 90 }).toBuffer();
  return { data, width: W, height: H };
}

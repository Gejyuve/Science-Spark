import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import opentype from "opentype.js";

// «Дэлхий хаана» мэдээний инфографик: мэдээний агуулгыг зургаар дүрсэлсэн минимал схем.
// Бот 1600x780 талбайд зөвхөн дүрс (path, circle, ...) бүхий SVG илгээнэ; сервер түүнийг хатуу шүүж
// (script, холбоос, бичиг, гадны зураг хориотой), сайтын хүрээнд (цагаан дэвсгэр, доод мөрөнд од, эх сурвалж) байрлуулна.
//   { svg: "<g>...</g>", labels?: [{ x, y, text, size?, anchor?: start|middle|end, color? }], note? }
// Бичиг нь заавал биш, богино шошго л (5 үг хүртэл); сервер Inter фонтоор path болгож зурна (Vercel-д системийн фонт байхгүй).
export const INFO_SOURCE = "Science Spark инфографик";
// Мэдээний ковер 16:9 (1600x900, PR #220): зурах талбай 1600x780, доод 120px мөрөнд брэнд, эх сурвалж
export const INFO_W = 1600, INFO_H = 780; // зурах талбай
const W = 1600, H = 900;
const BAD = /["“”„«»<>—–·]/;
const C = { ink: "#12232e", muted: "#879dab", teal: "#00a89b", line: "#e3ebef" };

const TAGS = new Set(["g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "defs", "linearGradient", "radialGradient", "stop"]);
const ATTRS = new Set(["d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "fx", "fy", "width", "height", "points",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-opacity", "fill-opacity", "fill-rule",
  "opacity", "transform", "id", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod"]);
const SAFE_VAL = /^[\w\s#.,%()\-+]*$/;

// Хатуу шүүлтүүр: зөвшөөрсөн шошго, шинж чанарыг л үлдээнэ. Бичиг (text node) байвал алдаа.
export function cleanSvg(src) {
  const s = String(src || "");
  if (!s.trim()) return { error: "infographic.svg хоосон байна" };
  if (s.length > 80_000) return { error: "infographic.svg хэт урт байна (80KB хүртэл)" };
  const out = [];
  const stack = [];
  const re = /<\s*(\/?)\s*([a-zA-Z][\w-]*)([^<>]*?)(\/?)\s*>/g;
  const ar = /([a-zA-Z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    if (s.slice(last, m.index).trim()) return { error: "SVG-д бичиг (text) бүү оруул, шошгыг labels-ээр өгнө" };
    last = re.lastIndex;
    const [, close, tag, rest, self] = m;
    if (!TAGS.has(tag)) return { error: `SVG-д ${tag} шошго хэрэглэхгүй` };
    if (close) {
      if (stack.pop() !== tag) return { error: "SVG-ийн шошгууд зөв хаагдаагүй" };
      out.push(`</${tag}>`);
      continue;
    }
    const attrs = [];
    const left = rest.replace(ar, (_, name, v1, v2) => {
      const val = v1 ?? v2 ?? "";
      if (!ATTRS.has(name)) return "";
      const ok = /url\(/i.test(val) ? /^url\(#[\w-]+\)$/.test(val.trim()) : SAFE_VAL.test(val);
      if (ok) attrs.push(`${name}="${val}"`);
      return "";
    });
    if (left.trim()) return { error: "SVG-ийн шинж чанар буруу бичигдсэн байна" };
    out.push(`<${tag}${attrs.length ? " " + attrs.join(" ") : ""}${self ? "/" : ""}>`);
    if (!self) stack.push(tag);
  }
  if (s.slice(last).trim()) return { error: "SVG-д бичиг (text) бүү оруул, шошгыг labels-ээр өгнө" };
  if (stack.length) return { error: "SVG-ийн шошгууд зөв хаагдаагүй" };
  if (!out.some((t) => /^<(path|circle|ellipse|rect|line|polyline|polygon)\b/.test(t))) return { error: "SVG-д дүрс алга" };
  return { svg: out.join("") };
}

const clean = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);

// Бүтцийг шалгана. Алдаа бол { error }
export function cleanInfographic(raw) {
  if (!raw || typeof raw !== "object") return { error: "Инфографикийн өгөгдөл (infographic) буруу байна" };
  const sv = cleanSvg(raw.svg);
  if (sv.error) return sv;
  const note = clean(raw.note, 70);
  const labels = (Array.isArray(raw.labels) ? raw.labels : []).slice(0, 8).map((l) => ({
    x: num(l?.x, 0, INFO_W, 0), y: num(l?.y, 0, INFO_H, 0), text: clean(l?.text, 40),
    size: num(l?.size, 18, 44, 26), anchor: ["start", "middle", "end"].includes(l?.anchor) ? l.anchor : "start",
    color: /^#[0-9a-fA-F]{6}$/.test(l?.color || "") ? l.color : C.ink,
  })).filter((l) => l.text);
  if (labels.some((l) => l.text.split(" ").length > 5)) return { error: "Шошго 5 үгээс урт байж болохгүй: агуулгыг зургаар дүрсэлнэ" };
  if (BAD.test(note + labels.map((l) => l.text).join(""))) return { error: "Инфографикт хашилт, «», <>, урт зураас, дунд цэг хэрэглэхгүй" };
  return { svg: sv.svg, labels, note };
}

// Фонтын замыг бүтнээр нь бичнэ: Vercel файлын мөшгилт (tracing) зөвхөн тогтмол замыг багцад оруулдаг
const parse = (b) => opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
let boldP = null, medP = null;
const fontBold = () => (boldP ||= readFile(join(process.cwd(), "lib/og-assets/Inter-SemiBold.otf")).then(parse));
const fontMed = () => (medP ||= readFile(join(process.cwd(), "lib/og-assets/Inter-Medium.otf")).then(parse));

const path = (f, text, x, y, size, fill) => `<path fill="${fill}" d="${f.getPath(text, x, y, size).toPathData(1)}"/>`;
// Логоны од (сайтын очны дүрс): дөрвөн хошуут
const star = (cx, cy, r, fill) => `<path fill="${fill}" d="M${cx} ${cy - r} C${cx + r * 0.16} ${cy - r * 0.16} ${cx + r * 0.16} ${cy - r * 0.16} ${cx + r} ${cy} C${cx + r * 0.16} ${cy + r * 0.16} ${cx + r * 0.16} ${cy + r * 0.16} ${cx} ${cy + r} C${cx - r * 0.16} ${cy + r * 0.16} ${cx - r * 0.16} ${cy + r * 0.16} ${cx - r} ${cy} C${cx - r * 0.16} ${cy - r * 0.16} ${cx - r * 0.16} ${cy - r * 0.16} ${cx} ${cy - r}Z"/>`;

export async function infographicSvg(spec) {
  const [bold, med] = await Promise.all([fontBold(), fontMed()]);
  const out = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  // Дүрслэл: 1600x780 талбай, гадагш гарсныг тайрна
  out.push(`<defs><clipPath id="area"><rect width="${INFO_W}" height="${INFO_H}"/></clipPath></defs><g clip-path="url(#area)">${spec.svg}</g>`);
  for (const l of spec.labels) {
    const w = med.getAdvanceWidth(l.text, l.size);
    const x = l.anchor === "middle" ? l.x - w / 2 : l.anchor === "end" ? l.x - w : l.x;
    out.push(path(med, l.text, x, l.y, l.size, l.color));
  }
  // Доод мөр: брэнд, эх сурвалж
  out.push(`<rect x="80" y="${H - 92}" width="${W - 160}" height="2" fill="${C.line}"/>`);
  out.push(star(93, H - 45, 14, C.teal));
  out.push(path(bold, "Science Spark", 118, H - 35, 26, C.ink));
  if (spec.note) {
    let note = spec.note;
    while (note && med.getAdvanceWidth(note, 22) > W - 420) note = note.slice(0, -1);
    out.push(path(med, note, W - 80 - med.getAdvanceWidth(note, 22), H - 37, 22, C.muted));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join("")}</svg>`;
}

// WEBP зураг (1600x900, 16:9)
export async function renderInfographic(spec) {
  const svg = await infographicSvg(spec);
  const data = await sharp(Buffer.from(svg)).webp({ quality: 90 }).toBuffer();
  return { data, width: W, height: H };
}

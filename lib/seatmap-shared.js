// Эвентийн ширээ, суудлын зураглал (клиент, сервер хоёуланд).
// data = { w, h, stage: { x, y, w, h, rot, label } | null, tables: [{ n, x, y, w, h, rot, seats, shape, type }] }
// x, y = ширээний төв. rot = градус. shape: rect | round. type = ticket_types.id (үнийн ангилал).
// Суудлын id = "<ширээний дугаар>-<суудлын дугаар>" (жишээ нь "12-3"), тасалбарт tickets.seat болж хадгалагдана.

export const MAX_TABLES = 300;
export const MAX_SEATS_PER_TABLE = 16;
export const MAX_PICK = 16; // нэг төлбөрөөр сонгох суудал
export const SEAT = 16; // суудлын хэмжээ
const GAP = 6; // ширээ, суудлын зай

export const seatLabel = (id) => {
  const m = /^(.+)-(\d+)$/.exec(String(id || ""));
  return m ? `Ширээ ${m[1]} · ${m[2]}-р суудал` : String(id || "");
};
export const shortSeat = (id) => String(id || "").replace("-", "·");

// Ширээний суудлуудын байрлал (ширээний төвөөс, эргүүлэхээс өмнө)
export function seatsOf(t) {
  const n = Math.max(0, Math.min(MAX_SEATS_PER_TABLE, t.seats | 0));
  const out = [];
  if (t.shape === "round") {
    const r = Math.max(t.w, t.h) / 2 + GAP + SEAT / 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      out.push({ id: `${t.n}-${i + 1}`, x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    return out;
  }
  // Тэгш өнцөгт: урт тал бүрт хагасаар (дээд талд илүү нь)
  const top = Math.ceil(n / 2), bottom = n - top;
  const row = (k, y, from) => {
    const step = t.w / k;
    for (let i = 0; i < k; i++) out.push({ id: `${t.n}-${from + i + 1}`, x: -t.w / 2 + step * (i + 0.5), y });
  };
  row(top, -t.h / 2 - GAP - SEAT / 2, 0);
  if (bottom) row(bottom, t.h / 2 + GAP + SEAT / 2, top);
  return out;
}

// Эргүүлсэн байрлал (зургийн координатаар)
export function placeSeats(t) {
  const a = ((t.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return seatsOf(t).map((p) => ({ ...p, x: t.x + p.x * c - p.y * s, y: t.y + p.x * s + p.y * c, table: t.n, type: t.type ?? null }));
}

export const allSeats = (data) => (data?.tables || []).flatMap(placeSeats);
export const seatIndex = (data) => Object.fromEntries(allSeats(data).map((s) => [s.id, s]));

// Үнийн ангилал бүрт өнгө (зураг, тайлбар хоёуланд)
export const TIER_COLORS = ["#2fc4b4", "#f59e0b", "#a78bfa", "#f472b6", "#60a5fa", "#84cc16", "#fb7185", "#22d3ee"];

// Хадгалахын өмнө шалгаж цэвэрлэнэ. Алдаа бол string буцаана.
export function cleanMap(raw, typeIds) {
  const num = (v, lo, hi, d = 0) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d);
  if (!raw || !Array.isArray(raw.tables)) return "Зураглал хоосон байна";
  if (raw.tables.length > MAX_TABLES) return `${MAX_TABLES}-аас олон ширээ байж болохгүй`;
  const w = num(raw.w, 300, 4000, 1000), h = num(raw.h, 300, 4000, 800);
  const seen = new Set();
  const tables = [];
  for (const t of raw.tables) {
    const n = String(t.n ?? "").trim().slice(0, 6);
    if (!n || !/^[\p{L}\p{N}]+$/u.test(n)) return "Ширээний дугаарт үсэг, тоо л бичнэ";
    if (seen.has(n)) return `«${n}» дугаартай ширээ давхардсан байна`;
    seen.add(n);
    const type = t.type == null || t.type === "" ? null : Number(t.type);
    if (type != null && !typeIds.includes(type)) return `Ширээ ${n}-ийн тасалбарын төрөл олдсонгүй`;
    tables.push({
      n, x: num(t.x, 0, w), y: num(t.y, 0, h), w: num(t.w, 20, 400, 80), h: num(t.h, 20, 400, 36),
      rot: num(t.rot, -180, 180), seats: num(t.seats, 1, MAX_SEATS_PER_TABLE, 6), shape: t.shape === "round" ? "round" : "rect", type,
    });
  }
  const st = raw.stage;
  const stage = st ? { x: num(st.x, 0, w), y: num(st.y, 0, h), w: num(st.w, 40, 2000, 240), h: num(st.h, 20, 1000, 70), rot: num(st.rot, -180, 180), label: String(st.label || "ТАЙЗ").slice(0, 20) } : null;
  return { v: 1, w, h, stage, tables };
}

// Туршилтын «Quiz League» эвентийн танхим (хэрэглэгчийн илгээсэн зургийн дагуу): 40 ширээ, ширээ бүр 6 суудал.
// a = энгийн ширээний төрөл, b = VIP (баруун талын 33-40)
export function quizDemoMap(a, b) {
  const tables = [];
  const T = (n, x, y, rot, type, extra = {}) => tables.push({ n: String(n), x, y, w: 64, h: 28, rot, seats: 6, shape: "rect", type, ...extra });
  // Дээд эгнээ 28-32 (босоо)
  [28, 29, 30, 31, 32].forEach((n, i) => T(n, 250 + i * 100, 80, 90, a));
  // Баруун багана 33-40 (хэвтээ, VIP)
  for (let i = 0; i < 8; i++) T(33 + i, 880, 170 + i * 82, 0, b);
  // Төв хэсэг: 45° налуу эгнээнүүд (1-26). Эгнээ бүр баруун дээш сунана, дараагийн эгнээ баруун доош шилжинэ.
  const rows = [
    [3, 10, 15, 20, 25],
    [4, 8, 14, 19, 24],
    [9, 6, 13, 18, 23],
    [2, 7, 12, 17, 22, 26],
    [1, 5, 11, 16, 21],
  ];
  const ox = 160, oy = 440, step = 57, gap = 63;
  rows.forEach((row, r) => row.forEach((n, i) => T(n, ox + r * gap + i * step, oy + r * gap - i * step, -45, a)));
  T(27, 780, 80, 0, a, { shape: "round", w: 36, h: 36 });
  return { v: 1, w: 1000, h: 820, stage: { x: 150, y: 700, w: 220, h: 60, rot: 45, label: "ТАЙЗ" }, tables };
}

// Эвентийн тасалбар: клиент, сервер хоёуланд хэрэглэх тогтмол, туслах функцууд
import { COMMISSION_PCT } from "./market-shared";

export const TICKET_FEE_PCT = COMMISSION_PCT; // маркетын бусад бараатай адил 4% зуучлалын шимтгэл
export const ticketFee = (amount) => Math.round((Number(amount) || 0) * TICKET_FEE_PCT / 100);
export const MAX_PER_ORDER = 10; // нэг төлбөрөөр авах дээд тоо
export const MAX_TYPES = 8; // нэг эвентэд тасалбарын төрөл
export const MAX_QTY = 100000;
export const HOLD_MIN = 20; // төлөгдөөгүй төлбөрийн хуудас тасалбарыг энэ хугацаанд түр барина

export const TICKET_STATUS = {
  valid: ["Хүчинтэй", "ok"],
  used: ["Ашигласан", "gray"],
  refunded: ["Мөнгө буцаасан", "gray"],
  cancelled: ["Цуцалсан", "gray"],
};

// Тасалбарын код: андуурагдах тэмдэгтгүй (0/O, 1/I), 10 тэмдэгт
export function ticketCode(prefix = "", n = 10) {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = prefix;
  for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}
export const TICKET_RE = /^[A-HJ-NP-Z2-9]{10}$/;
export const CHECKOUT_RE = /^TK-[A-HJ-NP-Z2-9]{8}$/;

// Уншуулсан QR (хаяг) эсвэл гараар бичсэн текстээс тасалбарын кодыг гаргана
export function codeFrom(text) {
  const s = String(text || "").trim().toUpperCase();
  const m = /\/T(?:ICKETS)?\/([A-Z0-9]{10})\b/.exec(s) || /^([A-Z0-9]{10})$/.exec(s.replace(/[\s-]/g, ""));
  return m && TICKET_RE.test(m[1]) ? m[1] : null;
}
// Кодыг уншихад хялбар болгож 5-5 хуваана
export const prettyCode = (c) => (c ? `${c.slice(0, 5)}-${c.slice(5)}` : "");

// Хаалган дээр оруулж чадаагүй шалтгаан
export const checkInMsg = (r) =>
  r.reason === "used" ? `Энэ тасалбараар аль хэдийн орсон байна${r.t?.used_at ? ` (${new Date(r.t.used_at).toLocaleTimeString("en-GB", { timeZone: "Asia/Ulaanbaatar", hour: "2-digit", minute: "2-digit" })})` : ""}`
  : r.reason === "refunded" || r.reason === "cancelled" ? "Энэ тасалбар цуцлагдсан байна"
  : r.reason === "other" ? "Энэ тасалбар өөр эвентийнх байна"
  : "Ийм тасалбар олдсонгүй";

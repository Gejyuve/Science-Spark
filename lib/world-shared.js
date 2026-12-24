import { SITE_NAME } from "@/lib/brand";
// «Дэлхий хаана»: олон улсын байгууллагын (NASA, CERN г.м) албан бус мэдээний хаяг.
// Хаяг бүрийг супер админ үүсгэж, нэг бот удирдана (хүн админгүй). Бот тухайн байгууллагын
// нээлттэй мэдээг өөрийн үгээр товчилж, эх сурвалжийн холбоостой редакц руу илгээнэ; редакц хянаж нийтэлнэ.
// Байгууллагын албан ёсны хаяг мэт харагдуулахгүй: профайл, нийтлэл бүр дээр «Албан бус мэдээллийн хаяг» гэж бичнэ.
export const WORLD_TAG = "Дэлхий хаана";
export const WORLD_HREF = "/world";
export const UNOFFICIAL = "Албан бус мэдээллийн хаяг";
// Нэрний хажуудах улбар шар Sparkles тэмдгийн тайлбар (cursor ойртоход)
export const PREPARED_BY = `${SITE_NAME} редакц бэлтгэв`;
// Нэг байгууллагаас өдөрт илгээх дээд тоо (Бот API)
export const WORLD_DAILY = 4;
// Хянагдаагүй мэдээний дараалал: бот энэ тоо хүртэл л нөхөж бэлдэнэ
export const WORLD_QUEUE = 18;

export const isWorldPost = (p) => p?.meta?.world === true || p?.meta?.world === "true";

// Ботын мэдээ: дор хаяж 300 үг (хэрэглэгч 2026-12-11; дээд хязгаар нь сайтын Мэдээний 500 үг)
export const WORLD_MIN_WORDS = 300;
// Мэдээний доор «Сэтгүүлчийн дүгнэлт:», «Эх сурвалж:» гэсэн шошго текстээр бичихгүй (хэрэглэгч 2026-12-11).
// Агуулга нь хэвээр, эх сурвалж нь sources[]-ээр сайтын «Эх сурвалж» хэсэгт гарна.
export const WORLD_BAD_LABELS = /Сэтгүүлчийн\s+дүгнэлт|^\s*Эх\s+сурвалж\s*:/imu;
// Гарчиг, текстэд хашилт, «», <> тэмдэг хэрэглэхгүй
export const WORLD_BAD_CHARS = /["“”„«»<>]/;

// Товлосон цаг: админ Улаанбаатарын цагаар (UTC+8, зуны цаггүй) оруулна
const UB = 8 * 3600000;
export const ubInput = (d) => new Date(new Date(d).getTime() + UB).toISOString().slice(0, 16);
export function fromUbInput(v) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v || ""))) return null;
  const d = new Date(v + ":00+08:00");
  return Number.isNaN(d.getTime()) ? null : d;
}
// «12.10 09:00» маягаар (Улаанбаатарын цаг)
export function ubWhen(d) {
  const s = ubInput(d);
  return `${s.slice(5, 7)}.${s.slice(8, 10)} ${s.slice(11, 16)}`;
}

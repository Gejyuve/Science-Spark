// Сэтгүүл хэсэг бүх хэрэглэгчид байнга нээлттэй (хуучин settings.magazinePublic унтраалгыг хассан).
export const MAGAZINE_PUBLIC = true;

export const ISSUE_STATUS = { draft: ["Бэлтгэж байна", "gray"], soon: ["Удахгүй гарна", "warn"], published: ["Нийтлэгдсэн", "ok"], archived: ["Архивласан", "gray"] };
export const ORDER_STATUS = { preorder: ["Урьдчилсан захиалга, хэвлэгдмэгц хүргэнэ", "teal"], paid: ["Төлсөн, хүргэлт хүлээж байна", "warn"], sent: ["Хүргэлтэд гарсан", "teal"], failed: ["Хүргэж чадаагүй", "bad"], delivered: ["Хүргэгдсэн", "ok"], cancelled: ["Цуцалсан, мөнгө буцсан", "gray"] };
export const REQUEST_STATUS = { new: ["Шинэ", "warn"], accepted: ["Хүлээн авсан", "teal"], declined: ["Татгалзсан", "gray"], done: ["Нийтлэгдсэн", "ok"] };
export const REQUEST_KIND = { article: "Нийтлэл", banner: "Баннер зар", join: "Сэтгүүлд оролцох" };
export const BANNER_SIZES = ["Бүтэн хуудас", "Хагас хуудас", "1/4 хуудас", "Ар хавтас", "Дотор хавтас"];
// Улаанбаатарын дүүргүүд (хаяг бөглөхөд)
// Орон нутагт сэтгүүлийг зөвхөн аймгийн төв дотор хүргэнэ (сум руу хүргэхгүй)
export const AIMAG_CENTERS = {
  "Архангай": "Цэцэрлэг", "Баян-Өлгий": "Өлгий", "Баянхонгор": "Баянхонгор", "Булган": "Булган", "Говь-Алтай": "Алтай",
  "Говьсүмбэр": "Чойр", "Дархан-Уул": "Дархан", "Дорноговь": "Сайншанд", "Дорнод": "Чойбалсан", "Дундговь": "Мандалговь",
  "Завхан": "Улиастай", "Орхон": "Эрдэнэт", "Өвөрхангай": "Арвайхээр", "Өмнөговь": "Даланзадгад", "Сүхбаатар": "Баруун-Урт",
  "Сэлэнгэ": "Сүхбаатар", "Төв": "Зуунмод", "Увс": "Улаангом", "Ховд": "Ховд", "Хөвсгөл": "Мөрөн", "Хэнтий": "Чингис хот",
};

export const UB_DISTRICTS = ["Багануур", "Багахангай", "Баянгол", "Баянзүрх", "Налайх", "Сонгинохайрхан", "Сүхбаатар", "Хан-Уул", "Чингэлтэй"];
export const MAX_PAGES = 400;
export const MAX_ORDER_QTY = 20;
// Дууссан дугаарыг урьдчилан захиална: төлбөр ормогц «preorder» төлөвтэй хүлээж, дахин хэвлэгдэхэд супер админ хүргэлтэд гаргана
export const PREORDER_NOTE = "Хэвлэгдсэн даруйд хамгийн түрүүнд таны гарт хүргэж өгнө.";

// Хэвлэмэл нэг хувийн жин (кг, савлагаатай). UBCab-ийн тарифаар хүргэлтийн үнэ тооцоход хэрэглэнэ.
export const MAG_WEIGHT = 0.5;
// Хүргэлтийн үнэ: Тохиргооны UBCab тариф (Улаанбаатар / орон нутаг, кг-аар). Тариф хоосон бол дугаарт бичсэн хуучин үнэ.
export function magDeliveryFee(tariff = {}, city, qty, fallback = 0) {
  const ub = city === "Улаанбаатар";
  const base = Number(ub ? tariff.ub : tariff.aimag);
  if (!base) return Number(fallback) || 0;
  const extra = Math.max(0, Math.ceil(MAG_WEIGHT * (Number(qty) || 1) - 1));
  return base + extra * (Number(tariff.perKg) || 0);
}

// Дугаар бүрийн эхний 10 хуудсыг хүн бүр үнэгүй уншина (админ үүнээс олныг тохируулж болно)
export const FREE_MIN = 10;
export const freePages = (issue) => Math.max(FREE_MIN, issue.preview_pages || 0);

// Бүртгэлтэй гишүүний давуу тал: сэтгүүлийн үнээс 10% хөнгөлөлт (хүргэлтэд хамаарахгүй), хүргэгдмэгц +250 оч
export const MEMBER_DISCOUNT = 0.1;
// Сэтгүүлийн дугаар, багцын үнэ: нэвтэрсэн гишүүнд 10% хөнгөлөлттэй
export const memberPrice = (price, member) => (member ? Math.round(Number(price) * (1 - MEMBER_DISCOUNT)) : Number(price));
export const ORDER_SPARK = 250;
export const unitPrice = (issue, member) => (member ? Math.round(issue.print_price * (1 - MEMBER_DISCOUNT)) : Number(issue.print_price));

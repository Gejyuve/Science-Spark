"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { notifySupers } from "@/lib/magazine";
import { UB_DISTRICTS, AIMAG_CENTERS } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import { inMongolia } from "@/lib/geo";

const clean = (v, n) => String(v || "").trim().replace(/\s+/g, " ").slice(0, n);
const text = (v, n) => String(v || "").trim().slice(0, n);
const go = (path, key, msg, hash = "") => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}${hash}`);
const phoneOf = (v) => {
  const d = String(v || "").replace(/[\s\-()]/g, "").replace(/^\+?976/, "");
  return /^[5-9]\d{7}$/.test(d) ? d : null;
};

// Сэтгүүл бэлгэнд авах хүсэлт бүртгэх (бүртгэлтэй гишүүн, нэг удаад нэг нээлттэй хүсэлт).
// Газрын нэр, танилцуулга, профайл нь нийтэд харагдана; хүлээн авагчийн нэр, утас, хаяг зөвхөн хүргэлтэд очно.
export async function addWish(formData) {
  const user = await getUser();
  if (!user) redirect("/login?next=/market/gift/wish");
  await ensureSchema();
  const path = "/market/gift/wish";
  if (user.restricted_at) go(path, "error", "Таны эрх хязгаарлагдсан байна");
  const [open] = await sql`SELECT id FROM magazine_wishes WHERE user_id = ${user.id} AND status = 'open' LIMIT 1`;
  if (open) go("/market/gift", "error", "Танд нээлттэй хүсэлт байна. Түүнийг хаасны дараа шинээр бүртгэнэ", "#wishes");
  const place = clean(formData.get("place"), 120);
  const about = text(formData.get("about"), 400);
  const full = clean(formData.get("fullname"), 120).split(" ");
  const name = clean(full.length > 1 ? full.slice(1).join(" ") : full[0], 60);
  const lastName = full.length > 1 ? clean(full[0], 60) : "";
  const phone = phoneOf(formData.get("phone"));
  const phone2 = phoneOf(formData.get("phone2"));
  const city = clean(formData.get("city"), 40);
  const district = city === "Улаанбаатар" ? clean(formData.get("district"), 60) : AIMAG_CENTERS[city] || "";
  const khoroo = clean(formData.get("khoroo"), 60);
  const address = text(formData.get("address"), 400);
  const pt = { lat: Number(formData.get("lat")), lng: Number(formData.get("lng")) };
  if (place.length < 2) go(path, "error", "Газрын нэрийг бичнэ үү (жишээ: 5-р сургуулийн номын сан)");
  if (about.length < 10) go(path, "error", "Сэтгүүл яагаад хэрэгтэй байгаагаа товч бичнэ үү");
  if (name.length < 2 || lastName.length < 1) go(path, "error", "Хүлээн авах хүний овог, нэрийг бичнэ үү (жишээ: Батын Болд)");
  if (!phone || !phone2) go(path, "error", "Хоёр утасны дугаараа 8 оронтойгоор бичнэ үү");
  if (phone === phone2) go(path, "error", "Хоёр өөр утасны дугаар бичнэ үү");
  if (!MN_CITIES.includes(city)) go(path, "error", "Хот, аймгаа сонгоно уу");
  if (city === "Улаанбаатар" && !UB_DISTRICTS.includes(district)) go(path, "error", "Дүүргээ сонгоно уу");
  if (khoroo.length < 1) go(path, "error", city === "Улаанбаатар" ? "Хороогоо бичнэ үү" : "Аймгийн төвийн багаа бичнэ үү");
  if (address.length < 8) go(path, "error", "Байр, орц, давхар, тоот зэргийг дэлгэрэнгүй бичнэ үү");
  if (!Number.isFinite(pt.lat) || !Number.isFinite(pt.lng) || !inMongolia(pt)) go(path, "error", "Газрын зураг дээр хүлээн авах байршлаа тэмдэглэнэ үү");
  const [w] = await sql`INSERT INTO magazine_wishes (user_id, place, about, name, last_name, phone, phone2, city, district, khoroo, address, lat, lng)
                        VALUES (${user.id}, ${place}, ${about}, ${name}, ${lastName}, ${phone}, ${phone2}, ${city}, ${district || null}, ${khoroo}, ${address}, ${pt.lat}, ${pt.lng})
                        RETURNING id`;
  await notifySupers({ kind: "mag_wish_new", actorId: user.id, note: `${place} · ${city}` });
  revalidatePath("/market/gift");
  go("/market/gift", "ok", "Хүсэлт тань бүртгэгдлээ. Хэн нэгэн бэлэглэхэд танд мэдэгдэл очно", `#wish-${w.id}`);
}

// Хүсэлтээ хаах (эзэн нь) эсвэл нуух (редакц). Бэлэглэгдсэн хүсэлтийг хаахгүй.
export async function closeWish(formData) {
  const user = await getUser();
  if (!user) redirect("/login?next=/market/gift");
  await ensureSchema();
  const id = Number(formData.get("wid"));
  const [w] = await sql`SELECT id, user_id, place, status FROM magazine_wishes WHERE id = ${id}`;
  const staff = ["admin", "superadmin"].includes(user.role);
  if (!w || w.status !== "open" || (w.user_id !== user.id && !staff)) go("/market/gift", "error", "Энэ хүсэлтийг хаах боломжгүй", "#wishes");
  const own = w.user_id === user.id;
  await sql`UPDATE magazine_wishes SET status = ${own ? "closed" : "hidden"}, updated_at = now() WHERE id = ${id} AND status = 'open'`;
  if (!own) await notify({ userId: w.user_id, kind: "mag_wish_hidden", actorId: user.id, note: w.place });
  revalidatePath("/market/gift");
  go("/market/gift", "ok", own ? "Хүсэлтээ хаалаа" : "Хүсэлтийг нууж, эзэнд нь мэдэгдлээ", "#wishes");
}

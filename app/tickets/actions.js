"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { audit } from "@/lib/admin";
import { walletBalance, fmtMnt } from "@/lib/money";
import { validLocal } from "@/lib/events";
import {
  loadEvent, canManage, listTypes, leftOf, saleOpen, claimFree, createCheckout, getCheckout, payCheckoutWallet,
  sellerFor, refundEvent, checkIn, notifyBought, notifyOrganizer, mailTickets, eventCancelled,
} from "@/lib/tickets";
import { MAX_PER_ORDER, MAX_TYPES, MAX_QTY, codeFrom, checkInMsg } from "@/lib/tickets-shared";

const clean = (v, n) => String(v || "").trim().replace(/\s+/g, " ").slice(0, n);
const int = (v) => {
  const s = String(v ?? "").replace(/[\s,₮]/g, "");
  const n = s === "" ? NaN : Number(s);
  return Number.isInteger(n) ? n : NaN;
};
const go = (path, key, msg, hash = "") => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}${hash}`);

// Эвентийн хуудаснаас тасалбар авах: үнэгүй бол шууд, төлбөртэй бол төлбөрийн хуудас руу
export async function getTicket(formData) {
  const user = await getUser();
  const postId = int(formData.get("post"));
  if (!user) redirect("/login");
  await ensureSchema();
  const path = `/post/${postId}`;
  const ev = await loadEvent(postId);
  if (!ev) redirect("/events");
  if (user.restricted_at) go(path, "terr", "Таны эрх хязгаарлагдсан байна", "#tickets");
  const t = (await listTypes(ev.id)).find((x) => x.id === int(formData.get("type")));
  if (!t || !saleOpen(t, ev)) go(path, "terr", "Энэ тасалбарын борлуулалт хаагдсан байна", "#tickets");
  if (t.price === 0) {
    const r = await claimFree(user, t);
    if (!r) go(path, "terr", "Уучлаарай, тасалбар дууссан байна", "#tickets");
    if (r.fresh) {
      await notifyBought(user.id, ev, t.name);
      await notifyOrganizer(ev, "ticket_sold", user.id, `${t.name} · үнэгүй`);
      if (leftOf({ ...t, sold: t.sold + 1 }) <= 0) await notifyOrganizer(ev, "ticket_soldout", null, t.name);
      await mailTickets(user.id, ev, { code: r.code });
    }
    revalidatePath(path);
    redirect(`/t/${r.code}${r.fresh ? "?new=1" : ""}`);
  }
  const qty = int(formData.get("qty"));
  const max = Math.min(t.per_order || MAX_PER_ORDER, MAX_PER_ORDER);
  if (!(qty >= 1 && qty <= max)) go(path, "terr", `Нэг удаад 1-${max} тасалбар авна`, "#tickets");
  if (leftOf(t) < qty) go(path, "terr", leftOf(t) ? `${leftOf(t)} тасалбар л үлдсэн байна` : "Уучлаарай, тасалбар дууссан байна", "#tickets");
  // Төлөгдөөгүй төлбөрийн хуудас хэт олон үүсгэхгүй (цагт 5)
  const [p] = await sql`SELECT COUNT(*)::int AS n FROM ticket_checkouts WHERE user_id = ${user.id} AND status = 'pending' AND created_at > now() - interval '1 hour'`;
  if (p.n >= 5) go(path, "terr", "Төлөгдөөгүй төлбөр олон байна. Өмнөхөө төлөх эсвэл түр хүлээгээд дахин оролдоно уу", "#tickets");
  const code = await createCheckout(user, t, qty, ev.title);
  if (!code) go(path, "terr", "Уучлаарай, тасалбар дууссан байна", "#tickets");
  redirect(`/tickets/pay/${code}`);
}

// Төлбөрийн хуудаснаас хэтэвчээр төлөх
export async function payTicketWallet(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  const c = await getCheckout(String(formData.get("code") || ""));
  if (!c || c.user_id !== user.id) redirect("/tickets");
  const path = `/tickets/pay/${c.code}`;
  if (c.status !== "pending") redirect(path);
  const bal = Number(await walletBalance(user.id));
  if (bal < c.amount) go(path, "error", `Хэтэвчинд ${fmtMnt(c.amount)} хэрэгтэй, танд ${fmtMnt(bal)} байна`);
  if (!(await payCheckoutWallet(c, user.id))) go(path, "error", "Төлж чадсангүй. Үлдэгдлээ шалгаад дахин оролдоно уу");
  revalidatePath("/tickets");
  revalidatePath("/wallet");
  redirect(path);
}

// --- Зохион байгуулагч ---

async function manager(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  const ev = await loadEvent(int(formData.get("post")));
  if (!ev || !canManage(user, ev)) redirect("/events");
  return { user, ev, path: `/post/${ev.id}/tickets` };
}

// Тасалбарын төрөл нэмэх, засах
export async function saveType(formData) {
  const { user, ev, path } = await manager(formData);
  if (eventCancelled(ev)) go(path, "error", "Цуцлагдсан эвентэд тасалбар нэмэхгүй");
  const id = int(formData.get("type"));
  const types = await listTypes(ev.id);
  const cur = Number.isInteger(id) ? types.find((t) => t.id === id) : null;
  if (Number.isInteger(id) && !cur) redirect(path);
  if (!cur && types.length >= MAX_TYPES) go(path, "error", `Нэг эвентэд ${MAX_TYPES} хүртэл төрлийн тасалбар нээнэ`);
  const name = clean(formData.get("name"), 60);
  const note = clean(formData.get("note"), 160) || null;
  const paid = formData.get("paid") === "1";
  const price = paid ? int(formData.get("price")) : 0;
  const qty = int(formData.get("qty"));
  const perOrder = paid ? int(formData.get("per_order")) : 1;
  const until = String(formData.get("sale_until") || "").trim();
  if (name.length < 2) go(path, "error", "Тасалбарын нэрийг бичнэ үү (жишээ нь «Энгийн», «Оюутан»)");
  if (paid && !(price >= 100 && price <= 10000000)) go(path, "error", "Үнийг 100₮-өөс дээш бичнэ үү");
  if (!(qty >= 1 && qty <= MAX_QTY)) go(path, "error", "Нийт тоог бичнэ үү");
  if (paid && !(perOrder >= 1 && perOrder <= MAX_PER_ORDER)) go(path, "error", `Нэг хүн нэг удаад 1-${MAX_PER_ORDER} тасалбар авна`);
  if (until && !validLocal(until)) go(path, "error", "Борлуулалт хаагдах огноог зөв сонгоно уу");
  if (cur && qty < cur.sold) go(path, "error", `${cur.sold} тасалбар аль хэдийн зарагдсан тул нийт тоог түүнээс бага болгохгүй`);
  if (cur && cur.sold > 0 && (cur.price !== price)) go(path, "error", "Зарагдаж эхэлсэн тасалбарын үнийг өөрчлөхгүй. Шинэ төрөл нэмнэ үү");
  // Төлбөртэй тасалбарыг зөвхөн гэрээтэй мерчант зарна
  let merchantId = cur?.merchant_id || null;
  if (price > 0 && !merchantId) {
    const m = await sellerFor(user);
    if (!m) go(path, "error", "Төлбөртэй тасалбар зарахын тулд мерчантаар бүртгүүлж гэрээ байгуулна уу");
    merchantId = m.id;
  }
  if (price === 0) merchantId = null;
  if (cur) {
    await sql`UPDATE ticket_types SET name = ${name}, note = ${note}, price = ${price}, qty = ${qty}, per_order = ${perOrder},
              sale_until = ${until || null}, merchant_id = ${merchantId} WHERE id = ${cur.id}`;
  } else {
    await sql`INSERT INTO ticket_types (post_id, merchant_id, name, note, price, qty, per_order, sale_until, created_by)
              VALUES (${ev.id}, ${merchantId}, ${name}, ${note}, ${price}, ${qty}, ${perOrder}, ${until || null}, ${user.id})`;
  }
  revalidatePath(`/post/${ev.id}`);
  go(path, "ok", cur ? "Тасалбарыг шинэчиллээ" : ev.status === "published" ? "Тасалбар нээгдлээ. Эвентийн хуудсанд харагдаж байна" : "Тасалбар бэлэн. Эвент нийтлэгдмэгц зарагдаж эхэлнэ");
}

// Борлуулалтыг түр зогсоох / дахин нээх
export async function toggleType(formData) {
  const { ev, path } = await manager(formData);
  const id = int(formData.get("type"));
  await sql`UPDATE ticket_types SET status = CASE WHEN status = 'on' THEN 'off' ELSE 'on' END WHERE id = ${id} AND post_id = ${ev.id}`;
  revalidatePath(`/post/${ev.id}`);
  redirect(path);
}

// Нэг ч зарагдаагүй төрлийг устгана
export async function deleteType(formData) {
  const { ev, path } = await manager(formData);
  const id = int(formData.get("type"));
  const d = await sql`DELETE FROM ticket_types t WHERE t.id = ${id} AND t.post_id = ${ev.id}
                      AND NOT EXISTS (SELECT 1 FROM tickets k WHERE k.type_id = t.id)
                      AND NOT EXISTS (SELECT 1 FROM ticket_checkouts c WHERE c.type_id = t.id AND c.status = 'paid') RETURNING id`;
  if (!d.length) go(path, "error", "Тасалбар зарагдсан тул устгахгүй. Борлуулалтыг зогсоож болно");
  revalidatePath(`/post/${ev.id}`);
  go(path, "ok", "Устгалаа");
}

// Эвентийг цуцалж бүх тасалбарын мөнгийг хэтэвчинд буцаана
export async function cancelEvent(formData) {
  const { user, ev, path } = await manager(formData);
  if (eventCancelled(ev)) redirect(path);
  if (clean(formData.get("confirm"), 20).toUpperCase() !== "ЦУЦЛА") go(path, "error", "Баталгаажуулахын тулд ЦУЦЛА гэж бичнэ үү", "#cancel");
  await sql`UPDATE posts SET meta = meta || ${JSON.stringify({ cancelled: true, cancelled_at: new Date().toISOString() })}::jsonb WHERE id = ${ev.id}`;
  await sql`UPDATE ticket_types SET status = 'off' WHERE post_id = ${ev.id}`;
  const r = await refundEvent(ev, user.id);
  if (r.total > 0) {
    try {
      await sql`INSERT INTO notifications (user_id, kind, actor_id, post_id, note)
                SELECT id, 'ticket_cancel_staff', ${user.id}, ${ev.id}, ${`${r.n} тасалбар · ${fmtMnt(r.total)} буцаасан`} FROM users
                WHERE role = 'superadmin' AND NOT is_bot AND id <> ${user.id}`;
    } catch (e) {}
  }
  await audit({ actorId: user.id, category: "money", action: `Эвент цуцалж тасалбар буцаасан: ${r.n} ширхэг, ${fmtMnt(r.total)}`, targetType: "post", targetId: ev.id, targetLabel: ev.title });
  revalidatePath(`/post/${ev.id}`);
  revalidatePath("/events");
  go(path, "ok", r.n ? `Эвентийг цуцаллаа. ${r.n} тасалбарыг цуцалж, ${fmtMnt(r.total)}-ийг хэтэвчинд нь буцаалаа` : "Эвентийг цуцаллаа");
}

// Хаалган дээр кодоор (гараар бичсэн эсвэл тасалбарын хуудаснаас) оруулах
export async function checkInForm(formData) {
  const { user, ev, path } = await manager(formData);
  const code = codeFrom(formData.get("code"));
  const back = formData.get("back") === "ticket" && code ? `/t/${code}` : path;
  if (!code) go(back, "error", "Тасалбарын код буруу байна", "#door");
  const r = await checkIn(code, ev, user.id);
  if (r.ok) go(back, "ok", `✓ ${r.t.type_name} · ${r.t.first_name ? `${r.t.initial}.${r.t.first_name}` : "зочин"} орлоо`, "#door");
  go(back, "error", checkInMsg(r), "#door");
}

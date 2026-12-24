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
  loadSeatMap, reserveSeats, confirmFree,
} from "@/lib/tickets";
import { cleanMap, seatIndex, allSeats, MAX_PICK, seatLabel } from "@/lib/seatmap-shared";
import { MAX_PER_ORDER, MAX_TYPES, MAX_QTY, codeFrom, checkInMsg } from "@/lib/tickets-shared";
import { SITE_OF } from "@/lib/brand";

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
  if (await loadSeatMap(ev.id)) redirect(`/post/${ev.id}/seats`);
  const t = (await listTypes(ev.id)).find((x) => x.id === int(formData.get("type")));
  if (!t || !saleOpen(t, ev)) go(path, "terr", "Энэ тасалбарын борлуулалт хаагдсан байна", "#tickets");
  if (t.price === 0) {
    const r = await claimFree(user, t);
    if (!r) go(path, "terr", "Уучлаарай, тасалбар дууссан байна", "#tickets");
    if (r.fresh) {
      await notifyBought(user.id, ev, t.name);
      await notifyOrganizer(ev, "ticket_sold", user.id, `${t.name}, үнэгүй`);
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
  let qty = int(formData.get("qty"));
  const perOrder = paid ? int(formData.get("per_order")) : 1;
  const until = String(formData.get("sale_until") || "").trim();
  // Суудлын зураглалтай эвентэд нийт тоо = тухайн төрөлд оноосон суудлын тоо
  const map = await loadSeatMap(ev.id);
  if (map) qty = cur ? allSeats(map).filter((x) => x.type === cur.id).length : 0;
  if (name.length < 2) go(path, "error", "Тасалбарын нэрийг бичнэ үү (жишээ нь «Энгийн», «Оюутан»)");
  if (paid && !(price >= 100 && price <= 10000000)) go(path, "error", "Үнийг 100₮-өөс дээш бичнэ үү");
  if (!map && !(qty >= 1 && qty <= MAX_QTY)) go(path, "error", "Нийт тоог бичнэ үү");
  if (paid && !map && !(perOrder >= 1 && perOrder <= MAX_PER_ORDER)) go(path, "error", `Нэг хүн нэг удаад 1-${MAX_PER_ORDER} тасалбар авна`);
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
    await sql`UPDATE ticket_types SET name = ${name}, note = ${note}, price = ${price}, qty = ${qty}, per_order = ${Number.isInteger(perOrder) ? perOrder : cur.per_order},
              sale_until = ${until || null}, merchant_id = ${merchantId} WHERE id = ${cur.id}`;
  } else {
    await sql`INSERT INTO ticket_types (post_id, merchant_id, name, note, price, qty, per_order, sale_until, created_by)
              VALUES (${ev.id}, ${merchantId}, ${name}, ${note}, ${price}, ${qty}, ${Number.isInteger(perOrder) ? perOrder : 1}, ${until || null}, ${user.id})`;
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
                SELECT id, 'ticket_cancel_staff', ${user.id}, ${ev.id}, ${`${r.n} тасалбар, ${fmtMnt(r.total)} буцаасан`} FROM users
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
  if (r.ok) go(back, "ok", `✓ ${r.t.type_name}${r.t.seat ? `, ${seatLabel(r.t.seat)}` : ""}, ${r.t.first_name ? `${r.t.initial}.${r.t.first_name}` : "зочин"} орлоо`, "#door");
  go(back, "error", checkInMsg(r), "#door");
}

// --- Ширээ, суудал ---

// Худалдан авагч сонгосон суудлуудаа баталгаажуулна: үнэгүй бол шууд, төлбөртэй бол төлбөрийн хуудас руу
export async function pickSeats(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  const ev = await loadEvent(int(formData.get("post")));
  if (!ev) redirect("/events");
  const path = `/post/${ev.id}/seats`;
  if (user.restricted_at) go(path, "error", "Таны эрх хязгаарлагдсан байна");
  const map = await loadSeatMap(ev.id);
  if (!map) redirect(`/post/${ev.id}`);
  let ids = [];
  try { ids = JSON.parse(String(formData.get("seats") || "[]")); } catch (e) {}
  ids = [...new Set((Array.isArray(ids) ? ids : []).map(String))];
  if (!ids.length) go(path, "error", "Суудлаа сонгоно уу");
  if (ids.length > MAX_PICK) go(path, "error", `Нэг удаад ${MAX_PICK} хүртэл суудал сонгоно`);
  const idx = seatIndex(map);
  const types = Object.fromEntries((await listTypes(ev.id)).map((t) => [t.id, t]));
  const picks = [];
  for (const id of ids) {
    const seat = idx[id];
    const t = seat && types[seat.type];
    if (!t) go(path, "error", `${id} суудал зарагдахгүй байна`);
    if (!saleOpen(t, ev)) go(path, "error", `«${t.name}» тасалбарын борлуулалт хаагдсан байна`);
    picks.push({ seat: id, type_id: t.id, price: t.price });
  }
  // Төлбөртэй суудлууд нэг мерчантынх байна (нэг төлбөрөөр нэг мерчантад)
  const merchants = new Set(picks.filter((x) => x.price > 0).map((x) => types[x.type_id].merchant_id));
  if (merchants.size > 1) go(path, "error", "Өөр өөр борлуулагчийн суудлыг тусад нь авна уу");
  const [p] = await sql`SELECT COUNT(*)::int AS n FROM ticket_checkouts WHERE user_id = ${user.id} AND status = 'pending' AND created_at > now() - interval '1 hour'`;
  if (p.n >= 5) go(path, "error", "Төлөгдөөгүй төлбөр олон байна. Өмнөхөө төлөх эсвэл түр хүлээгээд дахин оролдоно уу");
  // Үнэгүй суудал: нэг хүн нэг эвентэд MAX_PICK хүртэл
  if (picks.every((x) => x.price === 0)) {
    const [h] = await sql`SELECT COUNT(*)::int AS n FROM tickets WHERE post_id = ${ev.id} AND user_id = ${user.id} AND status IN ('valid', 'used')`;
    if (h.n + picks.length > MAX_PICK) go(path, "error", `Үнэгүй суудлыг нэг хүн ${MAX_PICK} хүртэл авна`);
  }
  const code = await reserveSeats(user, ev, picks, ev.title);
  if (!code) go(path, "error", "Уучлаарай, сонгосон суудлын зарим нь дөнгөж сая захиалагдлаа. Дахин сонгоно уу");
  if (picks.every((x) => x.price === 0)) {
    await confirmFree(await getCheckout(code));
    revalidatePath(`/post/${ev.id}`);
  }
  redirect(`/tickets/pay/${code}`);
}

// Зохион байгуулагч зураглалаа хадгална
// Зураглалыг зөвхөн суперадмин засна (зохион байгуулагчийн хүсэлтээр)
async function mapEditor(formData) {
  const m = await manager(formData);
  if (m.user?.role !== "superadmin") go(m.path, "error", `Суудлын зураглалыг ${SITE_OF} баг засна`);
  return m;
}

export async function saveSeatMap(formData) {
  const { ev, path } = await mapEditor(formData);
  const mapPath = `${path}/map`;
  if (eventCancelled(ev)) go(mapPath, "error", "Цуцлагдсан эвент");
  let raw = null;
  try { raw = JSON.parse(String(formData.get("map") || "")); } catch (e) {}
  const types = await listTypes(ev.id);
  const data = cleanMap(raw, types.map((t) => t.id));
  if (typeof data === "string") go(mapPath, "error", data);
  // Зарагдсан суудал зураглалд хэвээр, ижил төрөлтэй үлдэнэ
  const idx = seatIndex(data);
  const sold = await sql`SELECT seat, type_id FROM tickets WHERE post_id = ${ev.id} AND seat IS NOT NULL AND status IN ('valid', 'used')`;
  const lost = sold.filter((t) => !idx[t.seat] || idx[t.seat].type !== t.type_id);
  if (lost.length) go(mapPath, "error", `Зарагдсан суудлыг хасах, төрлийг нь солих боломжгүй: ${lost.slice(0, 6).map((t) => t.seat).join(", ")}`);
  await sql.transaction([
    sql`INSERT INTO seat_maps (post_id, data) VALUES (${ev.id}, ${JSON.stringify(data)}::jsonb)
        ON CONFLICT (post_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    ...types.map((t) => sql`UPDATE ticket_types SET qty = ${allSeats(data).filter((x) => x.type === t.id).length} WHERE id = ${t.id}`),
  ]);
  revalidatePath(`/post/${ev.id}`);
  go(mapPath, "ok", `Хадгаллаа: ${data.tables.length} ширээ, ${allSeats(data).length} суудал`);
}

// Зураглалыг устгана (суудалтай тасалбар зарагдаагүй бол)
export async function deleteSeatMap(formData) {
  const { ev, path } = await mapEditor(formData);
  const [h] = await sql`SELECT COUNT(*)::int AS n FROM tickets WHERE post_id = ${ev.id} AND seat IS NOT NULL AND status IN ('valid', 'used')`;
  if (h.n) go(`${path}/map`, "error", "Суудалтай тасалбар зарагдсан тул зураглалыг устгахгүй");
  await sql`DELETE FROM seat_maps WHERE post_id = ${ev.id}`;
  revalidatePath(`/post/${ev.id}`);
  go(path, "ok", "Суудлын зураглалыг устгалаа. Тасалбарын нийт тоог шинээр оруулна уу");
}

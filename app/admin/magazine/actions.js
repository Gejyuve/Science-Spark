"use server";

import { redirect } from "next/navigation";
import { resolveLatLng } from "@/lib/pickup";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireSection, audit } from "@/lib/admin";
import { notify, notifyProduct } from "@/lib/notify";
import { notifyNewIssue, sendToCourier, deletePages, releasePreorders, returnStock } from "@/lib/magazine";
import { ISSUE_STATUS, MAX_PAGES } from "@/lib/magazine-shared";
import { loadSettings, saveSettings } from "@/lib/settings";

// Сэтгүүлийг зөвхөн супер админ удирдана (Админ > Сэтгүүл)
async function requireSuper() {
  const me = await requireSection("magazine");
  if (me.role !== "superadmin") redirect("/admin");
  return me;
}

const clean = (v, n) => String(v || "").trim().slice(0, n);
const back = (path, key, msg) => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`);
const refresh = () => {
  revalidatePath("/admin/magazine", "layout");
  revalidatePath("/magazine", "layout");
  revalidatePath("/");
};

// Маягтын утгуудыг шалгана. Алдаатай бол { error } буцаана.
async function issueFields(formData, id = null) {
  const f = {
    number: Math.round(Number(formData.get("number"))),
    title: clean(formData.get("title"), 140),
    copyright: clean(formData.get("copyright"), 120) || null,
    issuedOn: /^\d{4}-\d{2}-\d{2}$/.test(String(formData.get("issued_on") || "")) ? formData.get("issued_on") : null,
    preview: Math.min(50, Math.max(10, Math.round(Number(formData.get("preview_pages")) || 0))),
  };
  if (!(f.number >= 1 && f.number <= 10000)) return { error: "Дугаарын тоог бичнэ үү" };
  if (f.title.length < 2) return { error: "Дугаарын гарчгийг бичнэ үү" };
  const [dup] = await sql`SELECT id FROM magazine_issues WHERE number = ${f.number} AND id IS DISTINCT FROM ${id}::int`;
  if (dup) return { error: `№${f.number} дугаар аль хэдийн бий` };
  return f;
}

// Шинэ дугаар үүсгэнэ (хөтөч дараа нь PDF-ийг шууд оруулна). Онлайн, хэвлэмэл үнэ, тайлбарыг Маркетын бүтээгдэхүүнээс засна.
export async function createIssue(formData) {
  const me = await requireSuper();
  const f = await issueFields(formData);
  if (f.error) return f;
  const [n] = await sql`INSERT INTO magazine_issues (number, title, copyright, issued_on, preview_pages, created_by)
                        VALUES (${f.number}, ${f.title}, ${f.copyright}, ${f.issuedOn}, ${f.preview}, ${me.id}) RETURNING id`;
  await audit({ actorId: me.id, category: "content", action: "Сэтгүүлийн дугаар нэмсэн", targetType: "magazine", targetId: n.id, targetLabel: `№${f.number} ${f.title}` });
  refresh();
  return { id: n.id };
}

// Дугаарын мэдээллийг засна (үнэ, тайлбар нь Маркетад)
export async function saveIssue(formData) {
  const me = await requireSuper();
  const id = Number(formData.get("iid")) || 0;
  const path = `/admin/magazine/${id}`;
  const f = await issueFields(formData, id);
  if (f.error) back(path, "error", f.error);
  const [u] = await sql`UPDATE magazine_issues SET number = ${f.number}, title = ${f.title}, copyright = ${f.copyright}, issued_on = ${f.issuedOn},
                          preview_pages = ${f.preview}, updated_at = now()
                        WHERE id = ${id} RETURNING id`;
  if (!u) back("/admin/magazine", "error", "Дугаар олдсонгүй");
  await audit({ actorId: me.id, category: "content", action: "Сэтгүүлийн дугаар засварласан", targetType: "magazine", targetId: id, targetLabel: `№${f.number} ${f.title}` });
  refresh();
  back(path, "ok", "Хадгаллаа");
}

// Хөтөч бүх хуудсыг илгээж дуусахад дуудна: хуудасны тоог хадгалж, илүү үлдсэн хуучин хуудсыг устгана
export async function finishPages(issueId, total) {
  const me = await requireSuper();
  const id = Number(issueId);
  const n = Math.round(Number(total));
  if (!(n >= 1 && n <= MAX_PAGES)) return { error: "Хуудасны тоо буруу" };
  const [have] = await sql`SELECT COUNT(*)::int AS c FROM magazine_pages WHERE issue_id = ${id} AND page <= ${n}`;
  if (have.c < n) return { error: `${n - have.c} хуудас дутуу орсон байна. Дахин оруулна уу` };
  await deletePages(id, n + 1);
  const [u] = await sql`UPDATE magazine_issues SET pages = ${n}, updated_at = now() WHERE id = ${id} RETURNING number, title`;
  if (!u) return { error: "Дугаар олдсонгүй" };
  await audit({ actorId: me.id, category: "content", action: `Сэтгүүлийн PDF оруулсан (${n} хуудас)`, targetType: "magazine", targetId: id, targetLabel: `№${u.number} ${u.title}` });
  refresh();
  return { ok: true };
}

// Төлөв: бэлтгэж байна → удахгүй гарна → нийтлэгдсэн → архив. Нийтлэхэд хэрэглэгчдэд мэдэгдэнэ.
export async function setIssueStatus(formData) {
  const me = await requireSuper();
  const id = Number(formData.get("iid"));
  const status = String(formData.get("status"));
  if (!ISSUE_STATUS[status]) back(`/admin/magazine/${id}`, "error", "Төлөв буруу");
  const [i] = await sql`SELECT * FROM magazine_issues WHERE id = ${id}`;
  if (!i) back("/admin/magazine", "error", "Дугаар олдсонгүй");
  if (status === "published" && i.pages < 1) back(`/admin/magazine/${id}`, "error", "Нийтлэхийн өмнө PDF файлаа оруулна уу");
  await sql`UPDATE magazine_issues SET status = ${status}, updated_at = now() WHERE id = ${id}`;
  let note = "";
  if (status === "published" && i.status !== "published") {
    await notifyNewIssue(i);
    // Маркетад ноорог бүтээгдэхүүн үүсгэж, сэтгүүлийн мерчантад үнэ, тайлбарыг нь оруулахыг мэдэгдэнэ
    const { seedPlatformProducts } = await import("@/lib/market");
    await seedPlatformProducts().catch(() => 0);
    const [p] = await sql`SELECT id, user_id, status FROM products WHERE issue_id = ${id} AND seller = 'platform' AND kind = 'item' LIMIT 1`;
    if (p && p.status !== "published") {
      await notifyProduct({ to: p.user_id, kind: "product_price", actorId: me.id, productId: p.id, note: `№${i.number} ${i.title}` });
      note = ". Маркетад ноорог бүтээгдэхүүн үүслээ: үнэ, тайлбарыг тэндээс оруулна уу";
    }
    revalidatePath("/market", "layout");
  }
  await audit({ actorId: me.id, category: "content", action: `Сэтгүүлийн төлөв: ${ISSUE_STATUS[status][0]}`, targetType: "magazine", targetId: id, targetLabel: `№${i.number} ${i.title}` });
  refresh();
  back(`/admin/magazine/${id}`, "ok", `Төлөв: ${ISSUE_STATUS[status][0]}${note}`);
}

// Худалдаж авсан, захиалсан хүнгүй дугаарыг л бүрмөсөн устгана (бусад үед архивлана)
export async function deleteIssue(formData) {
  const me = await requireSuper();
  const id = Number(formData.get("iid"));
  const [i] = await sql`SELECT i.number, i.title,
                          (SELECT COUNT(*) FROM magazine_unlocks WHERE issue_id = i.id)::int AS buyers,
                          (SELECT COUNT(*) FROM magazine_orders WHERE issue_id = i.id)::int AS orders
                        FROM magazine_issues i WHERE i.id = ${id}`;
  if (!i) back("/admin/magazine", "error", "Дугаар олдсонгүй");
  if (i.buyers || i.orders) back(`/admin/magazine/${id}`, "error", "Энэ дугаарыг худалдаж авсан, захиалсан хүн байгаа тул устгах боломжгүй. Архивлана уу");
  await deletePages(id, 1);
  await sql`DELETE FROM magazine_issues WHERE id = ${id}`;
  await audit({ actorId: me.id, category: "content", action: "Сэтгүүлийн дугаар устгасан", targetType: "magazine", targetId: id, targetLabel: `№${i.number} ${i.title}` });
  refresh();
  back("/admin/magazine", "ok", `№${i.number} дугаарыг устгалаа`);
}

// Сэтгүүлийн захиалга: хүргэлтийн төлвийг бүхэлд нь UBCab мэдээлнэ (хүргэж чадаагүй бол UBCab өөрөө дахин үнэгүй хүргэнэ).
// Энд зөвхөн UBCab руу бүртгэж чадаагүй захиалгыг дахин илгээнэ.
export async function orderAction(formData) {
  const me = await requireSuper();
  const id = Number(formData.get("oid"));
  const path = "/admin/magazine?tab=orders";
  // Туршилтын захиалгыг бүр мөсөн устгана: захиалга, QPay нэхэмжлэл, мөнгөний бичилт (хэтэвчийн төлбөр, буцаалт, шимтгэл)
  if (String(formData.get("act")) === "delete") {
    const st = String(formData.get("st") || "");
    const to = `${path}${st ? `&st=${st}` : ""}`;
    if (formData.get("sure") !== "on") back(to, "error", "Устгахын өмнө «Туршилтын захиалга» гэдгийг тэмдэглэнэ үү");
    const [o] = await sql`SELECT o.id, o.total, o.issue_id, i.number, c.code FROM magazine_orders o JOIN magazine_issues i ON i.id = o.issue_id
                          LEFT JOIN magazine_checkouts c ON c.order_id = o.id WHERE o.id = ${id}`;
    if (!o) back(to, "error", "Захиалга олдсонгүй");
    await sql.transaction([
      returnStock(id),
      sql`DELETE FROM money_ledger WHERE ref_id = ${id} AND kind IN ('mag_print', 'mag_refund')`,
      sql`DELETE FROM money_ledger WHERE kind = 'fee' AND account = 'out' AND note = ${o.code || ""} AND ${!!o.code}`,
      sql`DELETE FROM magazine_checkouts WHERE order_id = ${id}`,
      sql`UPDATE magazine_wishes SET status = 'open', order_id = NULL, updated_at = now() WHERE order_id = ${id}`,
      sql`DELETE FROM magazine_orders WHERE id = ${id}`,
    ]);
    await audit({ actorId: me.id, category: "money", action: `Туршилтын сэтгүүлийн захиалга устгасан: №${id} (${o.total}₮)`, targetType: "magazine", targetId: o.issue_id, targetLabel: `№${o.number}` });
    refresh();
    back(to, "ok", `№${id} захиалгыг устгалаа`);
  }
  // Урьдчилсан захиалга: дугаар хэвлэгдмэгц нэгийг эсвэл тухайн дугаарын бүгдийг хүргэлтэд гаргана
  const act = String(formData.get("act"));
  if (act === "release" || act === "release_all" || act === "release_every") {
    // «Хэвлэлтээс гарсан»: бүх урьдчилсан захиалгыг нэг дор UBCab Express рүү
    const n = await releasePreorders(act === "release" ? { orderId: id } : act === "release_every" ? {} : { issueId: Number(formData.get("iid")) || -1 });
    refresh();
    back(`${path}&st=preorder`, n ? "ok" : "error", n ? `${n} урьдчилсан захиалгыг хүргэлтэд гаргалаа` : "Урьдчилсан захиалга олдсонгүй");
  }
  if (act !== "courier") back(path, "error", "Хүргэлтийн төлвийг UBCab Express мэдээлнэ");
  const [o] = await sql`SELECT id FROM magazine_orders WHERE id = ${id}`;
  if (!o) back(path, "error", "Захиалга олдсонгүй");
  const s = await sendToCourier(id);
  refresh();
  back(path, s === "sent" ? "ok" : "error", s === "sent" ? "UBCab Express рүү илгээлээ" : s ? `UBCab Express хүлээж авсангүй (${s.replace(/^failed: ?/, "")}). Хаягийг шалгаад дахин оролдоно уу` : "UBCab Express холбогдоогүй эсвэл захиалга хаагдсан байна");
}

// Байршуулах хүсэлтийн хариу: хүлээн авах, татгалзах, нийтлэгдсэн гэж тэмдэглэх
export async function requestAction(formData) {
  const me = await requireSuper();
  const id = Number(formData.get("rid"));
  const act = String(formData.get("act"));
  const reply = clean(formData.get("reply"), 1000) || null;
  const path = "/admin/magazine?tab=requests";
  const next = { accept: "accepted", decline: "declined", done: "done" }[act];
  if (!next) back(path, "error", "Үйлдэл буруу");
  const [r] = await sql`UPDATE magazine_requests SET status = ${next}, reply = COALESCE(${reply}, reply), updated_at = now()
                        WHERE id = ${id} AND status <> ${next} RETURNING user_id, issue_id, kind`;
  if (!r) back(path, "error", "Хүсэлт олдсонгүй эсвэл аль хэдийн шийдсэн");
  await notify({ userId: r.user_id, kind: next === "accepted" ? "mag_req_ok" : next === "declined" ? "mag_req_no" : "mag_req_done", actorId: me.id, note: reply, magId: r.issue_id });
  refresh();
  back(path, "ok", "Хүсэлтийн хариуг илгээлээ");
}

// Очиж авах цэгүүд (маркетын сэтгүүлийн хуудасны «Очиж авах» товч)
export async function savePickup(f) {
  const me = await requireSuper();
  const one = (k, i, n) => String(f.get(`pp_${k}_${i}`) || "").replace(/\s+/g, " ").trim().slice(0, n);
  const pickupPoints = [];
  for (let i = 0; i < 40; i++) {
    if (!f.has(`pp_name_${i}`) || !one("name", i, 80)) continue;
    const map = one("map", i, 300);
    const ok = /^https:\/\//i.test(map) || /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(map);
    pickupPoints.push({ name: one("name", i, 80), address: one("address", i, 200), hours: one("hours", i, 80), phone: one("phone", i, 40), map: ok ? map : "" });
  }
  // Газрын зурагт харуулах координат (богино Google Maps холбоосыг дагаж тайлна)
  await Promise.all(pickupPoints.map(async (p) => { const c = await resolveLatLng(p.map); if (c) Object.assign(p, c); }));
  await saveSettings({ ...(await loadSettings()), pickupPoints: pickupPoints.slice(0, 20) });
  await audit({ actorId: me.id, category: "settings", action: `Сэтгүүл очиж авах цэг хадгалсан (${pickupPoints.length})` });
  revalidatePath("/market", "layout");
  back("/admin/magazine?tab=pickup", "ok", "Хадгалагдлаа");
}

// UBCab хүргэлтийн тариф (маркет, сэтгүүлийн биет хувийн хүргэлтийн үнэ). Хоосон бол «тарифаар тооцно» гэж харагдана.
export async function updateUbcab(f) {
  const me = await requireSuper();
  const prev = await loadSettings();
  const num = (k, max) => {
    const v = Math.round(Number(String(f.get(k) || "").replace(/[^\d]/g, "")) || 0);
    return v > 0 && v <= max ? v : null;
  };
  const ubcab = { ub: num("uc_ub", 1000000), aimag: num("uc_aimag", 1000000), perKg: num("uc_perKg", 1000000), ubDays: num("uc_ubDays", 2000), aimagDays: num("uc_aimagDays", 2000) };
  const { mongolPost, ...rest } = prev;
  await saveSettings({ ...rest, ubcab });
  const changed = JSON.stringify(prev.ubcab || {}) !== JSON.stringify(ubcab);
  if (changed) await audit({ actorId: me.id, category: "settings", action: "UBCab Express хүргэлтийн тариф өөрчилсөн" });
  revalidatePath("/", "layout");
  back("/admin/magazine?tab=delivery", "ok", changed ? "UBCab Express хүргэлтийн тариф хадгалагдлаа" : "Өөрчлөлт алга");
}

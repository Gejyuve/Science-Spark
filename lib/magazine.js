import { put, del, get } from "@vercel/blob";
import { sql } from "./db";
import { isStaff, isSuperAdmin, realUser } from "./auth";
import { blobOn } from "./images";
import { ubcabOn, createShipment } from "./ubcab";
import { qpayOn, createInvoice, checkInvoice, cancelInvoice } from "./qpay";
import { QPAY_FEE } from "./money";
import { notify, notifyProduct } from "./notify";
import { currentPeriod } from "./spark";
import { ORDER_SPARK } from "./magazine-shared";
import { loadSettings } from "./settings";
import { mailReady, sendMail, siteUrl } from "./mail";

// Сэтгүүл: PDF-ийг супер админы хөтөч дээр хуудас бүрээр нь зураг болгож оруулна (PDF файл сайт дээр хадгалагдахгүй).
// Хуудасны зургийг зөвхөн /api/magazine/page-ээр, эрхийг нь шалгаж дамжуулна. Blob-ийн жинхэнэ хаяг хэрэглэгчид очихгүй.

// Сэтгүүл хэсэг бүх хэрэглэгчид байнга нээлттэй
export const canSeeMagazine = () => true;

// Нүүр хуудасны 3D үзэсгэлэнд хэрэгтэй дугаарууд (хуучнаас шинэ рүү)
export async function showcaseData(user) {
  const issues = (await listIssues(user))
    .map((i) => ({
      id: i.id, number: i.number, title: i.title, status: i.status, pages: i.pages, updated_at: i.updated_at, price_mnt: i.price_mnt,
      print_price: i.print_price, preview_pages: i.preview_pages, unlocked: !!i.unlocked, own: hasIssueAccess(user, i, i.unlocked),
    }))
    .reverse();
  return { issues };
}

// Хэрэглэгчид харагдах дугаарууд: нийтлэгдсэн + удахгүй гарах. Супер админ бэлтгэж буйг ч харна.
export const visibleStatuses = (user) => (isSuperAdmin(user?.operator || user) ? ["published", "soon", "draft"] : ["published", "soon"]);

export const isFreeIssue = (i) => !i.price_mnt;

// Бүтэн унших эрх: үнэгүй дугаар, редакц, эсвэл худалдаж авсан
export function hasIssueAccess(user, issue, unlocked) {
  if (isFreeIssue(issue)) return true;
  if (!user) return false;
  return isStaff(user.operator || user) || !!unlocked;
}

export { freePages } from "./magazine-shared";

export async function getIssue(id, user) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  const [i] = await sql`
    SELECT i.*, un.user_id IS NOT NULL AS unlocked, COALESCE(un.last_page, 1) AS last_page
    FROM magazine_issues i
    LEFT JOIN magazine_unlocks un ON un.issue_id = i.id AND un.user_id = ${user?.id || 0}
    WHERE i.id = ${n} AND i.status = ANY(${visibleStatuses(user)})`;
  return i || null;
}

export async function listIssues(user) {
  return sql`
    SELECT i.*, un.user_id IS NOT NULL AS unlocked
    FROM magazine_issues i
    LEFT JOIN magazine_unlocks un ON un.issue_id = i.id AND un.user_id = ${user?.id || 0}
    WHERE i.status = ANY(${visibleStatuses(user)})
    ORDER BY i.number DESC, i.id DESC`;
}

// Дараагийн (удахгүй гарах) дугаар: нийтлэл, баннерын хүсэлтэд сонгоно
export const upcomingIssues = () =>
  sql`SELECT id, number, title FROM magazine_issues WHERE status IN ('soon', 'draft') ORDER BY number, id`;

// Хэтэвчнээс төлж дугаарыг нээнэ. Нэг хүний төлбөр ээлжилнэ (давхар хасахгүй).
export async function payIssue(userId, issue, period) {
  const note = `Сэтгүүл №${issue.number}`;
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8202, ${userId})`,
    sql`
      WITH bal AS (SELECT COALESCE(SUM(delta), 0) AS b FROM money_ledger WHERE account = 'wallet' AND user_id = ${userId}),
      u AS (
        INSERT INTO magazine_unlocks (user_id, issue_id, paid_mnt)
        SELECT ${userId}, ${issue.id}, ${issue.price_mnt} FROM bal WHERE bal.b >= ${issue.price_mnt}
        ON CONFLICT DO NOTHING RETURNING issue_id
      ),
      w AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
            SELECT 'wallet', ${userId}, 'magazine', ${-issue.price_mnt}, ${period}, issue_id, ${note} FROM u RETURNING 1),
      pl AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
             SELECT 'platform', NULL, 'magazine', ${issue.price_mnt}, ${period}, issue_id, ${note} FROM u RETURNING 1)
      SELECT issue_id FROM u`,
  ]);
  return rows.length > 0;
}

// Биет хувь захиалж, хэтэвчнээс нийт дүнг (хувь × нэгж үнэ + хүргэлт) хасна. Захиалгын дугаарыг буцаана.
// o.unit: гишүүнд хөнгөлөлттэй нэгж үнэ (unitPrice)
export async function placeOrder(userId, issue, o, period) {
  const total = o.qty * o.unit + o.fee;
  const note = `Сэтгүүл №${issue.number}, ${o.qty} хувь`;
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8203, ${userId})`,
    sql`
      WITH bal AS (SELECT COALESCE(SUM(delta), 0) AS b FROM money_ledger WHERE account = 'wallet' AND user_id = ${userId}),
      o AS (
        INSERT INTO magazine_orders (user_id, issue_id, qty, total, delivery_fee, unit_price, paid_via, name, last_name, phone, phone2, city, district, khoroo, address, note,
                                     lat, lng, addr_id, addr_label, postal_code, gift_to, gift_note)
        SELECT ${userId}, ${issue.id}, ${o.qty}, ${total}, ${o.fee}, ${o.unit}, 'wallet', ${o.name}, ${o.lastName}, ${o.phone}, ${o.phone2 || null}, ${o.city}, ${o.district}, ${o.khoroo}, ${o.address}, ${o.note},
               ${o.lat}, ${o.lng}, ${o.addrId}, ${o.addrLabel}, ${o.zip}, ${o.giftTo || null}, ${o.giftNote || null}
        FROM bal WHERE bal.b >= ${total}
        RETURNING id
      ),
      w AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
            SELECT 'wallet', ${userId}, 'mag_print', ${-total}, ${period}, id, ${note} FROM o RETURNING 1),
      pl AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
             SELECT 'platform', NULL, 'mag_print', ${total}, ${period}, id, ${note} FROM o RETURNING 1)
      SELECT id FROM o`,
  ]);
  if (rows[0]?.id) await takeStock(rows[0].id);
  return rows[0]?.id || null;
}

// --- Шууд төлбөр (QPay): хэтэвч цэнэглэхгүйгээр, бүртгэлгүй зочин ч захиална ---
// Захиалгын мэдээллийг magazine_checkouts-д хадгалаад QPay нэхэмжлэх үүсгэнэ. Төлбөр ормогц л magazine_orders-д
// захиалга үүсэж UBCab руу очно. Зочны төлбөрийн хуудас (/magazine/pay/MG-...) нь захиалгын төлөвийг харуулах хуудас ч болно.
export const directPayOn = qpayOn;

function checkoutCode() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "MG-";
  for (let i = 0; i < 8; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}

// Захиалсан зүйлийн нэр: нэг дугаар бол «№N», багц бол «4 дугаар багц»
export const itemLabel = (number, d) => (d?.issueIds?.length > 1 ? `${d.issueIds.length} дугаар багц` : `№${number}`);

// Төлбөрийн хуудас үүсгэж кодыг буцаана. QPay холбогдсон бол нэхэмжлэх үүсгэнэ (алдаа гарвал зочинд null).
// Гишүүн QPay-гүй ч хэтэвчээрээ тэр хуудаснаас төлж болно.
export async function createCheckout(userId, issue, o) {
  const amount = o.qty * o.unit + o.fee;
  const code = checkoutCode();
  const [c] = await sql`INSERT INTO magazine_checkouts (code, user_id, issue_id, data, amount)
                        VALUES (${code}, ${userId}, ${issue.id}, ${JSON.stringify(o)}::jsonb, ${amount}) RETURNING id`;
  if (!qpayOn()) {
    if (userId) return code;
    await sql`UPDATE magazine_checkouts SET status = 'cancelled' WHERE id = ${c.id}`;
    return null;
  }
  try {
    const inv = await createInvoice({ code, userId: userId || "guest", amount, description: `Science Spark сэтгүүл ${itemLabel(issue.number, o)}, ${o.qty} хувь` });
    const data = { qr_image: inv.qr_image, short_url: inv.short_url, urls: inv.urls };
    await sql`UPDATE magazine_checkouts SET qpay_invoice = ${inv.invoice_id}, qpay = ${JSON.stringify(data)}::jsonb WHERE id = ${c.id}`;
    return code;
  } catch (e) {
    console.error("QPay magazine invoice", e.message);
    if (userId) return code;
    await sql`UPDATE magazine_checkouts SET status = 'cancelled' WHERE id = ${c.id}`;
    return null;
  }
}

export async function getCheckout(code) {
  if (!/^MG-[A-Z0-9]{8}$/.test(String(code))) return null;
  const [c] = await sql`
    SELECT c.*, i.number, i.title, o.status AS order_status, o.courier_ref, o.ship_status, o.ship_desc, o.driver, o.staff_note
    FROM magazine_checkouts c JOIN magazine_issues i ON i.id = c.issue_id
    LEFT JOIN magazine_orders o ON o.id = c.order_id
    WHERE c.code = ${code}`;
  return c || null;
}

// QPay-ээс төлөгдсөн эсэхийг шалгана. Төлөгдсөн бол нэг л удаа захиалга үүсгэж, данс бичиж, UBCab руу илгээнэ.
// Callback-д итгэхгүй. gap: хуудас тогтмол асуухад нэг төлбөрийг энэ хугацаанаас (мс) ойр дахин шалгахгүй.
const lastCheck = new Map();
export async function syncCheckout(c, gap = 0) {
  if (!qpayOn() || !c.qpay_invoice || c.status === "paid") return c.status;
  const now = Date.now();
  if (gap && now - (lastCheck.get(c.id) || 0) < gap) return c.status;
  lastCheck.set(c.id, now);
  if (lastCheck.size > 5000) lastCheck.clear();
  let paid;
  try {
    paid = await checkInvoice(c.qpay_invoice);
  } catch (e) {
    console.error("QPay magazine check", e.message);
    return c.status;
  }
  if (!paid.paymentId || paid.amount < c.amount) return c.status;
  const d = c.data;
  const fee = Math.round(c.amount * QPAY_FEE);
  const period = currentPeriod();
  const note = `Сэтгүүл ${itemLabel(c.number, d)}, ${d.qty} хувь, QPay ${c.code}`;
  const [, , rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8205, ${c.id})`,
    sql`UPDATE magazine_checkouts SET status = 'paid', paid_at = now(), qpay_payment = ${paid.paymentId}
        WHERE id = ${c.id} AND status IN ('pending', 'cancelled')`,
    orderFromCheckout(c, "qpay", period, [
      ["out", "fee", fee, c.code],
      ["platform", "mag_print", c.amount - fee, note],
    ]),
  ]);
  return afterCheckout(c, rows[0]?.id, "QPay");
}

// Төлөгдсөн checkout-оос нэг л удаа захиалга үүсгэж, дансны мөрүүдийг бичнэ. rowsSpec: [account, kind, delta, note]
function orderFromCheckout(c, via, period, rowsSpec) {
  const d = c.data;
  const [a, b] = rowsSpec;
  return sql`
    WITH ck AS (SELECT id FROM magazine_checkouts WHERE id = ${c.id} AND status = 'paid' AND order_id IS NULL),
    o AS (
      INSERT INTO magazine_orders (user_id, issue_id, qty, total, delivery_fee, unit_price, paid_via, name, last_name, phone, phone2, city, district, khoroo, address, note,
                                   lat, lng, addr_id, addr_label, postal_code, gift_to, gift_note, issue_ids, wish_id, buyer_phone, buyer_email, status)
      SELECT ${c.user_id}, ${c.issue_id}, ${d.qty}, ${c.amount}, ${d.fee}, ${d.unit}, ${via}, ${d.name}, ${d.lastName}, ${d.phone}, ${d.phone2 || null}, ${d.city}, ${d.district}, ${d.khoroo}, ${d.address}, ${d.note},
             ${d.lat}, ${d.lng}, ${d.addrId}, ${d.addrLabel}, ${d.zip}, ${d.giftTo || null}, ${d.giftNote || null}, ${d.issueIds?.length > 1 ? d.issueIds : null}::int[], ${d.wishId || null}::int, ${d.buyerPhone || null}, ${d.buyerEmail || null}, ${d.pre ? "preorder" : "paid"}
      FROM ck RETURNING id
    ),
    l1 AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
           SELECT ${a[0]}, ${a[0] === "wallet" ? c.user_id : null}, ${a[1]}, ${a[2]}::int, ${period}, id, ${a[3]} FROM o WHERE ${a[2]}::int <> 0 RETURNING 1),
    l2 AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
           SELECT ${b[0]}, ${b[0] === "wallet" ? c.user_id : null}, ${b[1]}, ${b[2]}::int, ${period}, id, ${b[3]} FROM o WHERE ${b[2]}::int <> 0 RETURNING 1),
    u AS (UPDATE magazine_checkouts SET order_id = (SELECT id FROM o) WHERE id = ${c.id} AND EXISTS (SELECT 1 FROM o) RETURNING 1)
    SELECT id FROM o`;
}

async function afterCheckout(c, id, via) {
  if (!id) return "paid";
  const d = c.data;
  // Урьдчилсан захиалга: дугаар дахин хэвлэгдэх хүртэл хүргэлт рүү илгээхгүй
  if (!d.pre) await takeStock(id);
  const sent = d.pre ? null : await sendToCourier(id);
  // Бэлгэнд авах хүсэлтэд бэлэглэсэн бол хүсэлтийг хааж, хүсэгчид мэдэгдэнэ
  if (d.wishId) {
    const [w] = await sql`UPDATE magazine_wishes SET status = 'gifted', order_id = ${id}, updated_at = now()
                          WHERE id = ${d.wishId} AND status = 'open' RETURNING user_id, place`;
    if (w) await notify({ userId: w.user_id, kind: "mag_wish_gifted", actorId: c.user_id, note: `${w.place}, ${itemLabel(c.number, d)}`, magId: c.issue_id });
  }
  await notifySupers({ kind: "mag_order", actorId: c.user_id, note: `${itemLabel(c.number, d)}, ${d.qty} хувь, ${d.city}, ${via}${d.pre ? ", урьдчилсан захиалга" : ""}${c.user_id ? "" : ", зочин"}${sent && sent !== "sent" ? ", хүргэлт рүү илгээж чадсангүй" : ""}`, magId: c.issue_id });
  await tellBuyer({ orderId: id, userId: c.user_id, kind: d.pre ? "mag_order_pre" : "mag_order_paid", note: `Захиалга №${id}, ${itemLabel(c.number, d)}`, magId: c.issue_id });
  return "paid";
}

// Бүртгэлгүй захиалагчид имэйлээр очих захиалгын явц (гишүүнд ижил төрлийн мэдэгдэл сайт дээр очно)
const BUYER_MAIL = {
  mag_order_paid: ["Төлбөр орлоо", "Сэтгүүлийн захиалгын төлбөр орж, UBCab Express-ийн хүргэлтэд бүртгэгдлээ."],
  mag_order_pre: ["Урьдчилсан захиалга бүртгэгдлээ", "Урьдчилсан захиалгын төлбөр орлоо. Сэтгүүл хэвлэгдсэн даруйд хүргэлтэд гаргана."],
  mag_order_ready: ["Хүргэлтэд бүртгэгдлээ", "Урьдчилан захиалсан сэтгүүл хэвлэгдэж, UBCab Express-ийн хүргэлтэд бүртгэгдлээ."],
  mag_order_sent: ["Хүргэлтэд гарлаа", "Сэтгүүл хүргэлтэд гарлаа. Хүргэгч хүлээн авагч руу залгаж хүргэнэ."],
  mag_order_done: ["Хүргэгдлээ", "Сэтгүүл хүргэгдлээ. Сайхан уншаарай!"],
  mag_gift_done: ["Бэлэг хүргэгдлээ", "Таны бэлэглэсэн сэтгүүл хүргэгдлээ. Шинжлэх ухааныг түгээсэнд баярлалаа!"],
  mag_order_fail: ["Хүргэж чадсангүй", "UBCab Express сэтгүүлийг хүргэж чадсангүй. UBCab Express хүлээн авагчтай холбогдож дахин хүргэнэ."],
};
const esc = (v) => String(v).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

// Захиалгын явцыг захиалагчид мэдэгдэнэ: гишүүнд сайтын мэдэгдэл, бүртгэлгүй зочинд (имэйл үлдээсэн бол) имэйл.
// Имэйлийн холбоос нь зочны төлбөрийн хуудас (/magazine/pay/MG-...), тэнд захиалгын явц харагдана.
export async function tellBuyer({ orderId, userId, kind, note = null, magId = null }) {
  if (userId) return notify({ userId, kind, note, magId });
  const m = BUYER_MAIL[kind];
  if (!m || !mailReady()) return;
  try {
    const [o] = await sql`SELECT o.buyer_email, o.gift_to, c.code FROM magazine_orders o
                          LEFT JOIN magazine_checkouts c ON c.order_id = o.id WHERE o.id = ${orderId}`;
    if (!o?.buyer_email) return;
    const link = o.code ? `${siteUrl()}/magazine/pay/${o.code}` : siteUrl();
    const head = `${o.gift_to ? "🎁 " : ""}${m[0]}`;
    const lines = [m[1], note, o.gift_to && !String(note || "").includes(o.gift_to) ? `Бэлэг: ${o.gift_to}` : null].filter(Boolean);
    await sendMail({
      to: o.buyer_email,
      subject: `${m[0]}: сэтгүүлийн захиалга №${orderId} | Science Spark`,
      text: `${lines.join("\n")}\n\nЗахиалгын явцыг эндээс харна: ${link}\n\nScience Spark`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1b2430;max-width:520px">
        <h2 style="font-size:18px;margin:0 0 12px">${esc(head)}</h2>
        ${lines.map((l) => `<p style="margin:0 0 8px">${esc(l)}</p>`).join("")}
        <p style="margin:18px 0"><a href="${esc(link)}" style="background:#12a594;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Захиалгын явцыг харах</a></p>
        <p style="color:#6b7785;font-size:13px">Science Spark сэтгүүл захиалсанд баярлалаа. Энэ имэйлийг та захиалга өгөхдөө хаягаа үлдээсэн тул илгээв.</p>
      </div>`,
    });
  } catch (e) {
    console.error("magazine buyer mail", e.message);
  }
}

// Гишүүн төлбөрийн хуудаснаас хэтэвчээрээ төлнө. Үлдэгдэл хүрэхгүй бол false.
export async function payCheckoutWallet(c, userId) {
  if (!userId || c.user_id !== userId || c.status !== "pending") return false;
  const period = currentPeriod();
  const note = `Сэтгүүл ${itemLabel(c.number, c.data)}, ${c.data.qty} хувь`;
  const [, , rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8203, ${userId})`,
    sql`UPDATE magazine_checkouts SET status = 'paid', paid_at = now()
        WHERE id = ${c.id} AND user_id = ${userId} AND status = 'pending'
          AND (SELECT COALESCE(SUM(delta), 0) FROM money_ledger WHERE account = 'wallet' AND user_id = ${userId}) >= ${c.amount}`,
    orderFromCheckout(c, "wallet", period, [["wallet", "mag_print", -c.amount, note], ["platform", "mag_print", c.amount, note]]),
  ]);
  const id = rows[0]?.id;
  if (!id) return false;
  if (c.qpay_invoice) await cancelInvoice(c.qpay_invoice);
  await afterCheckout(c, id, "хэтэвч");
  return id;
}

export { cancelInvoice };

// Бүртгэлтэй гишүүнд сэтгүүл хүргэгдмэгц +250 оч (нэг дугаарт нэг л удаа)
export async function awardOrderSpark(orderId) {
  try {
    const [r] = await sql`
      WITH o AS (
        UPDATE magazine_orders SET spark_at = now()
        WHERE id = ${orderId} AND user_id IS NOT NULL AND spark_at IS NULL AND status = 'delivered'
        RETURNING user_id, issue_id
      )
      INSERT INTO points_ledger (user_id, delta, reason)
      SELECT o.user_id, ${ORDER_SPARK}, 'mag_order:' || o.issue_id FROM o
      WHERE NOT EXISTS (SELECT 1 FROM points_ledger p WHERE p.user_id = o.user_id AND p.reason = 'mag_order:' || o.issue_id)
      RETURNING user_id, reason`;
    if (r) await notify({ userId: r.user_id, kind: "mag_spark", magId: Number(r.reason.split(":")[1]) || null });
  } catch (e) {
    console.error("magazine order spark", e.message);
  }
}

// --- Маркетын үлдэгдэл ---
// Төлөгдсөн (урьдчилсан биш) захиалга бүр сэтгүүлийн бүтээгдэхүүний үлдэгдлээс нэг л удаа хасагдана (stock_at).
// Багц бол доторх дугаар бүрээс хасна (багцын үлдэгдэл = дугааруудын хамгийн бага үлдэгдэл). Үлдэгдэл хоосон = хязгааргүй.
export async function takeStock(orderId) {
  try {
    const rows = await sql`
      WITH o AS (
        UPDATE magazine_orders SET stock_at = now()
        WHERE id = ${orderId} AND stock_at IS NULL AND status IN ('paid', 'sent', 'failed', 'delivered')
        RETURNING qty, COALESCE(issue_ids, ARRAY[issue_id]) AS ids
      )
      UPDATE products p SET stock = GREATEST(p.stock - o.qty, 0), updated_at = now()
      FROM o WHERE p.seller = 'platform' AND p.kind = 'item' AND p.issue_id = ANY(o.ids) AND p.stock IS NOT NULL
      RETURNING p.id, p.title, p.stock, p.user_id`;
    // Үлдэгдэл дуусвал сэтгүүлийн мерчант, супер админд мэдэгдэнэ (дараагийн захиалга урьдчилсан болно)
    for (const p of rows.filter((r) => Number(r.stock) < 1)) {
      await notifyProduct({ to: p.user_id, kind: "product_soldout", productId: p.id, note: p.title });
      await notifyProduct({ to: "super", kind: "product_soldout", productId: p.id, note: p.title });
    }
  } catch (e) {
    console.error("magazine stock", e.message);
  }
}

// Цуцалсан, устгасан захиалгын хасагдсан үлдэгдлийг буцаана
export const returnStock = (orderId) => sql`
  WITH o AS (
    UPDATE magazine_orders SET stock_at = NULL WHERE id = ${orderId} AND stock_at IS NOT NULL
    RETURNING qty, COALESCE(issue_ids, ARRAY[issue_id]) AS ids
  )
  UPDATE products p SET stock = p.stock + o.qty, updated_at = now()
  FROM o WHERE p.seller = 'platform' AND p.kind = 'item' AND p.issue_id = ANY(o.ids) AND p.stock IS NOT NULL`;

// Захиалгыг цуцалж, төлсөн мөнгийг хэтэвчинд нь буцаана (хүргэгдсэн, цуцалсан захиалгыг дахин цуцлахгүй)
export async function refundOrder(orderId, period) {
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8204, ${orderId})`,
    sql`
      WITH o AS (
        UPDATE magazine_orders SET status = 'cancelled', updated_at = now()
        WHERE id = ${orderId} AND status IN ('preorder', 'paid', 'sent', 'failed')
        RETURNING id, user_id, total
      ),
      w AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
            SELECT 'wallet', user_id, 'mag_refund', total, ${period}, id, 'Сэтгүүлийн захиалга цуцалсан' FROM o WHERE user_id IS NOT NULL RETURNING 1),
      pl AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
             SELECT 'platform', NULL, 'mag_refund', -total, ${period}, id, 'Сэтгүүлийн захиалга цуцалсан' FROM o WHERE user_id IS NOT NULL RETURNING 1)
      SELECT id, user_id FROM o`,
  ]);
  // Бэлгэнд авах хүсэлтийн бэлэг цуцлагдвал хүсэлт дахин нээгдэнэ
  if (rows[0]) await sql`UPDATE magazine_wishes SET status = 'open', order_id = NULL, updated_at = now() WHERE order_id = ${orderId} AND status = 'gifted'`;
  if (rows[0]) await returnStock(orderId);
  return rows[0] || null;
}

// Хүргэлт: UBCab (lib/ubcab.js). Сэтгүүлүүд UBCab-ийн агуулахад байгаа тул захиалга бүрийг шууд UBCab руу бүртгэнэ.
// Vercel-д UBCAB_CLIENT_ID, UBCAB_CLIENT_SECRET тохируулаагүй бол зөвхөн Админ > Сэтгүүл > Захиалга жагсаалтад үлдэнэ.
export const courierOn = ubcabOn;

export async function sendToCourier(orderId) {
  if (!courierOn()) return null;
  const [o] = await sql`
    SELECT o.*, i.number, i.title FROM magazine_orders o JOIN magazine_issues i ON i.id = o.issue_id WHERE o.id = ${orderId}`;
  if (!o || o.status === "cancelled" || o.status === "delivered") return null;
  const status = await createShipment(o);
  await sql`UPDATE magazine_orders SET courier_status = ${status},
              courier_ref = CASE WHEN ${status} = 'sent' THEN ${"SS-MAG-" + o.id} ELSE courier_ref END, updated_at = now()
            WHERE id = ${orderId}`;
  return status;
}

// Урьдчилсан захиалгыг (дугаар дахин хэвлэгдсэн) хүргэлтэд гаргана: төлөв «paid» болж UBCab руу очно, захиалагчид мэдэгдэнэ.
// Гаргасан захиалгын тоог буцаана. issueId өгвөл тухайн дугаарын бүх урьдчилсан захиалгыг гаргана.
export async function releasePreorders({ orderId = null, issueId = null }) {
  const rows = await sql`
    UPDATE magazine_orders o SET status = 'paid', updated_at = now()
    FROM magazine_issues i
    WHERE i.id = o.issue_id AND o.status = 'preorder'
      AND (${orderId}::int IS NULL OR o.id = ${orderId}::int) AND (${issueId}::int IS NULL OR o.issue_id = ${issueId}::int)
    RETURNING o.id, o.user_id, o.issue_id, o.issue_ids, i.number`;
  for (const o of rows) {
    await takeStock(o.id);
    await sendToCourier(o.id);
    await tellBuyer({ orderId: o.id, userId: o.user_id, kind: "mag_order_ready", note: `Захиалга №${o.id}, ${o.issue_ids?.length > 1 ? `${o.issue_ids.length} дугаар багц` : `№${o.number}`}`, magId: o.issue_id });
  }
  return rows.length;
}

// Сэтгүүлийн хэсгийг удирддаг супер админуудад мэдэгдэнэ
export async function notifySupers({ kind, actorId = null, note = null, magId = null }) {
  try {
    await sql`INSERT INTO notifications (user_id, kind, actor_id, note, mag_id)
              SELECT u.id, ${kind}, ${actorId}, ${note}, ${magId} FROM users u
              WHERE u.role = 'superadmin' AND NOT u.is_bot AND u.id IS DISTINCT FROM ${actorId}::int`;
  } catch (e) {}
}

// «Оролцох» хүсэлтийг хүлээж авах хүмүүс: супер админууд + сэтгүүл эрхлэгч байгууллагын (settings.marketSellerId, Unread Media) удирдагч
export async function joinEditorIds() {
  const s = await loadSettings().catch(() => ({}));
  const org = Number(s.marketSellerId) || 0;
  const rows = await sql`
    SELECT id FROM users WHERE role = 'superadmin' AND NOT is_bot
    UNION SELECT leader_id FROM clubs WHERE kind = 'org' AND id = ${org} AND leader_id IS NOT NULL`;
  return rows.map((r) => r.id);
}

// «Оролцох» цонхонд харуулах дараагийн дугаар (зөвхөн нийтэд зарласан «удахгүй» дугаар)
export async function joinTheme() {
  const [i] = await sql`SELECT number, title FROM magazine_issues WHERE status = 'soon' ORDER BY number, id LIMIT 1`.catch(() => []);
  return i || null;
}

// Сэтгүүлд оролцох хүсэлтүүдийг үзэж, хариулах эрхтэй эсэх
export async function canReviewJoin(user) {
  const me = realUser(user);
  if (!me) return false;
  if (isSuperAdmin(me)) return true;
  return (await joinEditorIds()).includes(me.id);
}

// Шинэ дугаар нийтлэгдэхэд бүх хэрэглэгчид нэг удаа мэдэгдэнэ
export async function notifyNewIssue(issue) {
  try {
    await sql`INSERT INTO notifications (user_id, kind, note, mag_id)
              SELECT u.id, 'mag_new', ${`№${issue.number}: ${issue.title}`}, ${issue.id} FROM users u
              WHERE NOT u.is_bot AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = u.id AND n.kind = 'mag_new' AND n.mag_id = ${issue.id})`;
  } catch (e) {}
}

// --- Хуудасны зураг ---

export const PAGE_MAX_BYTES = 4_000_000;

// Сан Public эсвэл Private байж болно. Public бол хаяг нь санамсаргүй урт нэртэй, хэрэглэгчид хэзээ ч харагдахгүй.
let access = null;
async function putPage(path, buf, mime) {
  const opts = (a) => ({ access: a, contentType: mime, addRandomSuffix: true });
  if (access) return (await put(path, buf, opts(access))).url;
  try {
    const b = await put(path, buf, opts("private"));
    access = "private";
    return b.url;
  } catch (e) {
    const b = await put(path, buf, opts("public"));
    access = "public";
    return b.url;
  }
}

export async function storePage(issueId, page, buf, mime, w, h) {
  let url = null;
  if (blobOn()) {
    try {
      url = await putPage(`mag/${issueId}/p${String(page).padStart(3, "0")}.webp`, buf, mime);
    } catch (e) {
      console.error("magazine blob upload failed", e?.message || e);
    }
  }
  const [old] = await sql`SELECT url FROM magazine_pages WHERE issue_id = ${issueId} AND page = ${page}`;
  if (url) {
    await sql`INSERT INTO magazine_pages (issue_id, page, mime, url, data, width, height, bytes)
              VALUES (${issueId}, ${page}, ${mime}, ${url}, NULL, ${w}, ${h}, ${buf.length})
              ON CONFLICT (issue_id, page) DO UPDATE SET mime = EXCLUDED.mime, url = EXCLUDED.url, data = NULL,
                width = EXCLUDED.width, height = EXCLUDED.height, bytes = EXCLUDED.bytes`;
  } else {
    await sql`INSERT INTO magazine_pages (issue_id, page, mime, url, data, width, height, bytes)
              VALUES (${issueId}, ${page}, ${mime}, NULL, decode(${buf.toString("base64")}, 'base64'), ${w}, ${h}, ${buf.length})
              ON CONFLICT (issue_id, page) DO UPDATE SET mime = EXCLUDED.mime, url = NULL, data = EXCLUDED.data,
                width = EXCLUDED.width, height = EXCLUDED.height, bytes = EXCLUDED.bytes`;
  }
  if (old?.url && old.url !== url) await del(old.url).catch(() => {});
}

export async function readPage(issueId, page) {
  const [r] = await sql`SELECT mime, url, CASE WHEN url IS NULL THEN encode(data, 'base64') END AS b64
                        FROM magazine_pages WHERE issue_id = ${issueId} AND page = ${page}`;
  if (!r) return null;
  if (!r.url) return { mime: r.mime, body: Buffer.from(r.b64 || "", "base64") };
  if (!/\.private\.blob\./.test(r.url)) {
    const res = await fetch(r.url, { cache: "no-store" });
    if (res.ok) return { mime: r.mime, body: res.body };
  }
  const g = await get(r.url, { access: "private" });
  return g ? { mime: r.mime, body: g.stream } : null;
}

// Тухайн хуудаснаас хойшхи (эсвэл бүх) хуудсыг устгана: шинэ PDF богино бол илүү хуудас үлдэхгүй
export async function deletePages(issueId, fromPage = 1) {
  const rows = await sql`DELETE FROM magazine_pages WHERE issue_id = ${issueId} AND page >= ${fromPage} RETURNING url`;
  const urls = rows.map((r) => r.url).filter(Boolean);
  for (let i = 0; i < urls.length; i += 100) await del(urls.slice(i, i + 100)).catch(() => {});
}

// Дугаарын маркет дахь бүтээгдэхүүн (платформын, нийтлэгдсэн нэг дугаар). Захиалга тэр хуудсанд хийгдэнэ.
export async function issueProductId(issueId) {
  const [p] = await sql`SELECT id FROM products WHERE seller = 'platform' AND kind = 'item' AND issue_id = ${issueId} AND status = 'published'
                        ORDER BY id LIMIT 1`;
  return p?.id || null;
}

// Маркетад тухайн дугаарын үлдэгдэл дууссан эсэх (үлдэгдэл хоосон = хязгааргүй)
export async function issueSoldOut(issueId) {
  const [p] = await sql`SELECT stock FROM products WHERE seller = 'platform' AND kind = 'item' AND issue_id = ${issueId} AND status = 'published'
                        ORDER BY id LIMIT 1`;
  return !!p && p.stock !== null && Number(p.stock) < 1;
}

// Багцын аль нэг дугаар дууссан эсэх: тэгвэл багцыг урьдчилан захиална (дууссан дугаар хэвлэгдмэгц бүгдийг хамт илгээнэ)
export async function anySoldOut(issueIds) {
  for (const id of issueIds || []) if (await issueSoldOut(id)) return true;
  return false;
}

// Бэлэглэх боломжтой платформын багц (нийтлэгдсэн, доторх бүх дугаар нийтлэгдсэн, хэвлэмэл үнэтэй).
// issueIds: дугаарын дарааллаар; null = багц алга
export async function giftBundle() {
  const [b] = await sql`SELECT id, title, price, bundle_ids FROM products
                        WHERE seller = 'platform' AND kind = 'bundle' AND status = 'published' AND price > 0 AND cardinality(bundle_ids) > 1
                        ORDER BY id LIMIT 1`;
  if (!b) return null;
  const iss = await sql`SELECT DISTINCT i.id, i.number FROM products p JOIN magazine_issues i ON i.id = p.issue_id
                        WHERE p.id = ANY(${b.bundle_ids}) AND i.status = 'published' AND i.print_price > 0 ORDER BY i.number`;
  if (iss.length !== b.bundle_ids.length) return null;
  return { id: b.id, title: b.title, price: Number(b.price), issueIds: iss.map((i) => i.id) };
}

// Бэлгэнд авах хүсэлт: нээлттэй нэгийг (хаяг, утас нь зөвхөн сервер талд)
export async function getWish(id) {
  if (!(Number(id) > 0)) return null;
  const [w] = await sql`SELECT * FROM magazine_wishes WHERE id = ${Number(id)}`;
  return w || null;
}

// Бэлгэнд авах хүсэлтээр бэлэглэсэн сэтгүүл хүргэгдвэл хүсэгчид мэдэгдэнэ
export async function notifyWishDone(o) {
  if (!o?.wish_id) return;
  const [w] = await sql`SELECT user_id, place FROM magazine_wishes WHERE id = ${o.wish_id}`;
  if (w) await notify({ userId: w.user_id, kind: "mag_wish_done", note: w.place, magId: o.issue_id, once: true });
}

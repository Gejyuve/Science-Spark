import { sql } from "./db";
import { qpayOn, createInvoice, checkInvoice, cancelInvoice } from "./qpay";
import { QPAY_FEE, fmtMnt } from "./money";
import { notify } from "./notify";
import { currentPeriod } from "./spark";
import { sendMail, mailReady, siteUrl } from "./mail";
import { sendToCourier, notifySupers } from "./magazine";

// Хүргэж чадаагүй захиалгыг дахин хүргэх төлбөр.
// Админ дүнг бичиж холбоос (/magazine/redeliver/RD-XXXXXXXX) үүсгэнэ. Холбоосыг и-мэйлээр (гишүүнд автоматаар),
// эсвэл хуулж SMS-ээр явуулна. Хэрэглэгч нэвтрэхгүйгээр QPay-ээр төлнө. Төлөгдмөгц захиалга шинэ дугаартайгаар
// (SS-MAG-12-R1) UBCab руу дахин бүртгэгдэж, хэрэглэгч, супер админд мэдэгдэл очно.

export const redeliverUrl = (code) => `${siteUrl()}/magazine/redeliver/${code}`;

function newCode() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "RD-";
  for (let i = 0; i < 8; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}

const orderLabel = (o) => `Захиалга №${o.id} · ${o.issue_ids?.length > 1 ? `${o.issue_ids.length} дугаар багц` : `№${o.number}`}`;

// Холбоос үүсгэнэ. Өмнөх төлөгдөөгүй холбоосыг цуцална. { code } эсвэл { error } буцаана.
export async function createRedelivery(orderId, amount, actorId) {
  if (!qpayOn()) return { error: "QPay холбогдоогүй тул төлбөрийн холбоос үүсгэх боломжгүй" };
  const [o] = await sql`
    SELECT o.*, i.number, u.email FROM magazine_orders o JOIN magazine_issues i ON i.id = o.issue_id LEFT JOIN users u ON u.id = o.user_id
    WHERE o.id = ${orderId}`;
  if (!o) return { error: "Захиалга олдсонгүй" };
  if (o.status !== "failed") return { error: "Зөвхөн хүргэж чадаагүй захиалгад дахин хүргэх төлбөр үүсгэнэ" };
  const old = await sql`UPDATE magazine_redeliveries SET status = 'cancelled' WHERE order_id = ${orderId} AND status = 'pending' RETURNING qpay_invoice`;
  for (const r of old) if (r.qpay_invoice) await cancelInvoice(r.qpay_invoice);
  const code = newCode();
  const [r] = await sql`INSERT INTO magazine_redeliveries (code, order_id, amount, created_by)
                        VALUES (${code}, ${orderId}, ${amount}, ${actorId}) RETURNING id`;
  try {
    const inv = await createInvoice({ code, userId: o.user_id || "guest", amount, description: `Science Spark · ${orderLabel(o)} · дахин хүргэлт` });
    const data = { qr_image: inv.qr_image, short_url: inv.short_url, urls: inv.urls };
    await sql`UPDATE magazine_redeliveries SET qpay_invoice = ${inv.invoice_id}, qpay = ${JSON.stringify(data)}::jsonb WHERE id = ${r.id}`;
  } catch (e) {
    console.error("QPay redelivery invoice", e.message);
    await sql`UPDATE magazine_redeliveries SET status = 'cancelled' WHERE id = ${r.id}`;
    return { error: "QPay нэхэмжлэх үүсгэж чадсангүй. Дараа дахин оролдоно уу" };
  }
  // Гишүүнд мэдэгдэл, и-мэйл
  const note = `${orderLabel(o)} · ${fmtMnt(amount)} · ${code}`;
  await notify({ userId: o.user_id, kind: "mag_redeliver_link", actorId, note, magId: o.issue_id });
  let emailed = null;
  if (o.email && mailReady()) {
    const url = redeliverUrl(code);
    try {
      await sendMail({
        to: o.email,
        subject: "Сэтгүүлээ дахин хүргүүлэх төлбөр",
        text: `Сайн байна уу. UBCab таны сэтгүүлийг хүргэж чадсангүй (${orderLabel(o)}). Дахин хүргүүлэх бол ${fmtMnt(amount)} төлбөрийг энэ холбоосоор төлнө үү: ${url}`,
        html: `<p>Сайн байна уу.</p><p>UBCab таны сэтгүүлийг хүргэж чадсангүй (${orderLabel(o)}).</p><p>Дахин хүргүүлэх бол <b>${fmtMnt(amount)}</b> төлбөрийг доорх холбоосоор QPay-ээр төлнө үү. Төлбөр ормогц сэтгүүлийг тань дахин хүргэлтэд гаргана.</p><p><a href="${url}">${url}</a></p><p>Science Spark</p>`,
      });
      emailed = o.email;
      await sql`UPDATE magazine_redeliveries SET emailed_to = ${emailed} WHERE id = ${r.id}`;
    } catch (e) {
      console.error("Redelivery mail", e.message);
    }
  }
  return { code, emailed };
}

export async function getRedelivery(code) {
  if (!/^RD-[A-Z0-9]{8}$/.test(String(code))) return null;
  const [r] = await sql`
    SELECT r.*, o.user_id, o.issue_id, o.issue_ids, o.qty, o.name, o.last_name, o.city, o.phone, o.phone2, o.status AS order_status,
           o.courier_ref, o.ship_status, o.ship_desc, i.number, i.title
    FROM magazine_redeliveries r JOIN magazine_orders o ON o.id = r.order_id JOIN magazine_issues i ON i.id = o.issue_id
    WHERE r.code = ${code}`;
  return r || null;
}

// QPay-ээс шалгаж, төлөгдсөн бол нэг л удаа: данс бичиж, захиалгыг шинэ дугаартай UBCab руу дахин илгээж, мэдэгдэнэ.
const lastCheck = new Map();
export async function syncRedelivery(r, gap = 0) {
  if (!qpayOn() || !r.qpay_invoice || r.status === "paid") return r.status;
  const now = Date.now();
  if (gap && now - (lastCheck.get(r.id) || 0) < gap) return r.status;
  lastCheck.set(r.id, now);
  if (lastCheck.size > 5000) lastCheck.clear();
  let paid;
  try {
    paid = await checkInvoice(r.qpay_invoice);
  } catch (e) {
    console.error("QPay redelivery check", e.message);
    return r.status;
  }
  if (!paid.paymentId || paid.amount < r.amount) return r.status;
  const fee = Math.round(r.amount * QPAY_FEE);
  const period = currentPeriod();
  const note = `Дахин хүргэлт · захиалга №${r.order_id} · QPay ${r.code}`;
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8206, ${r.id})`,
    sql`
      WITH p AS (
        UPDATE magazine_redeliveries SET status = 'paid', paid_at = now(), qpay_payment = ${paid.paymentId}
        WHERE id = ${r.id} AND status IN ('pending', 'cancelled') RETURNING id, order_id
      ),
      o AS (
        UPDATE magazine_orders SET status = 'paid', ship_round = ship_round + 1, ship_status = NULL, ship_desc = NULL, driver = NULL,
          courier_status = NULL, delivery_fee = delivery_fee + ${r.amount}, total = total + ${r.amount}, updated_at = now()
        WHERE id = (SELECT order_id FROM p) AND status IN ('failed', 'paid', 'sent') RETURNING id
      ),
      l1 AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
             SELECT 'out', NULL, 'fee', ${fee}::int, ${period}, order_id, ${r.code} FROM p WHERE ${fee}::int <> 0 RETURNING 1),
      l2 AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
             SELECT 'platform', NULL, 'mag_redeliver', ${r.amount - fee}::int, ${period}, order_id, ${note} FROM p RETURNING 1)
      SELECT (SELECT id FROM p) AS paid, (SELECT id FROM o) AS order_id`,
  ]);
  const res = rows[0] || {};
  if (!res.paid) return "paid";
  const label = `Захиалга №${r.order_id} · ${r.issue_ids?.length > 1 ? `${r.issue_ids.length} дугаар багц` : `№${r.number}`}`;
  const sent = res.order_id ? await sendToCourier(res.order_id) : null;
  await notify({ userId: r.user_id, kind: "mag_redeliver_paid", note: label, magId: r.issue_id });
  await notifySupers({
    kind: "mag_redeliver_in",
    note: `${label} · ${fmtMnt(r.amount)}${!res.order_id ? " · захиалга цуцлагдсан тул мөнгийг буцаана уу" : sent && sent !== "sent" ? " · UBCab руу илгээж чадсангүй" : ""}`,
    magId: r.issue_id,
  });
  return "paid";
}

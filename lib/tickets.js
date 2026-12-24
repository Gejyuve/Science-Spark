import { sql } from "./db";
import { isSuperAdmin } from "./auth";
import { qpayOn, createInvoice, checkInvoice, cancelInvoice } from "./qpay";
import { QPAY_FEE, fmtMnt } from "./money";
import { notify } from "./notify";
import { currentPeriod } from "./spark";
import { nowLocal, validLocal, endLocal, fmtEventDate, toMin } from "./events";
import { mailReady, sendMail, siteUrl } from "./mail";
import { loadMerchant, canSell } from "./merchant";
import { ticketCode, ticketFee, TICKET_FEE_PCT, HOLD_MIN, CHECKOUT_RE, TICKET_RE, prettyCode } from "./tickets-shared";
import { SITE_NAME } from "@/lib/brand";

// Эвентийн тасалбар.
// - Төлбөртэй тасалбарыг зөвхөн гэрээтэй мерчант зарна (ticket_types.merchant_id). Үнэгүйг эвентийн зохион байгуулагч бүр нээнэ.
// - Худалдан авах: нэвтэрсэн гишүүн хэтэвчээрээ эсвэл QPay-ээр. Төлбөр ормогц тасалбар бүрт QR код үүснэ.
// - Мөнгө: 4% шимтгэл сайтад (QPay-ийн шимтгэлийг сайт хариуцна), үлдсэн нь мерчантын тооцоонд (money_ledger account 'merchant').
// - Эвент цуцлагдвал төлсөн мөнгийг худалдан авагчийн хэтэвчинд буцаана.

export const ticketUrl = (code) => `${siteUrl()}/t/${code}`;

// Эвент + зохион байгуулагч (нийтлэгч эсвэл клуб, байгууллагын удирдагч)
export async function loadEvent(postId) {
  const n = Number(postId);
  if (!Number.isInteger(n) || n <= 0) return null;
  const [p] = await sql`
    SELECT p.id, p.title, p.status, p.meta, p.author_id, p.club_id, p.image_id, c.leader_id, c.name AS club_name
    FROM posts p LEFT JOIN clubs c ON c.id = p.club_id
    WHERE p.id = ${n} AND p.kind = 'Эвент'`;
  return p || null;
}

export const canManage = (user, ev) =>
  !!user && !!ev && (ev.author_id === user.id || (!!ev.club_id && ev.leader_id === user.id) || isSuperAdmin(user.operator || user));

export const eventCancelled = (ev) => !!ev?.meta?.cancelled;
// Тасалбар авах эцсийн хугацаа: заагаагүй бол эвент дуусах хүртэл
export const saleEnd = (t, ev) => (validLocal(t.sale_until) ? t.sale_until : endLocal(ev.meta || {}) || null);
export function saleOpen(t, ev) {
  if (!ev || ev.status !== "published" || eventCancelled(ev) || t.status !== "on") return false;
  const end = saleEnd(t, ev);
  return !end || toMin(end) > toMin(nowLocal().iso);
}

// Төлөгдөөгүй төлбөрийн хуудсаар түр барьсан тоо (t = ticket_types-ийн мөр). Суудалтайд суудал бүрийн төрлөөр тоолно.
const heldSql = sql`
  (SELECT COALESCE(SUM(CASE WHEN c.seats IS NULL THEN CASE WHEN c.type_id = t.id THEN c.qty ELSE 0 END
                            ELSE (SELECT COUNT(*) FROM jsonb_array_elements(c.seats) e WHERE (e->>'type_id')::int = t.id) END), 0)
   FROM ticket_checkouts c JOIN ticket_types ct ON ct.id = c.type_id
   WHERE ct.post_id = t.post_id AND c.status = 'pending' AND c.created_at > now() - make_interval(mins => ${HOLD_MIN}))`;

// Төрлүүд зарагдсан, түр барьсан тоотойгоо
export async function listTypes(postId) {
  return sql`
    SELECT t.*,
      (SELECT COUNT(*) FROM tickets k WHERE k.type_id = t.id AND k.status IN ('valid', 'used'))::int AS sold,
      (SELECT COUNT(*) FROM tickets k WHERE k.type_id = t.id AND k.status = 'used')::int AS used,
      ${heldSql}::int AS held
    FROM ticket_types t WHERE t.post_id = ${postId} ORDER BY t.price, t.id`;
}
export const leftOf = (t) => Math.max(0, t.qty - t.sold - (t.held || 0));

// Эвентэд тасалбар үнэгүй эсвэл төлбөртэй нээх. Төлбөртэйд гэрээтэй мерчант хэрэгтэй.
export async function sellerFor(user) {
  const m = await loadMerchant({ userId: user.id });
  return canSell(m) ? m : null;
}

// Сул тоо: (нийт - зарагдсан - түр барьсан) SQL-ээр
const freeSql = (typeId) => sql`
  (SELECT t.qty
     - (SELECT COUNT(*) FROM tickets k WHERE k.type_id = t.id AND k.status IN ('valid', 'used'))
     - (SELECT COALESCE(SUM(c.qty), 0) FROM ticket_checkouts c WHERE c.type_id = t.id AND c.status = 'pending'
          AND c.created_at > now() - make_interval(mins => ${HOLD_MIN}))
   FROM ticket_types t WHERE t.id = ${typeId})`;

// Үнэгүй тасалбар: нэг хүнд нэг төрлөөс нэг л ширхэг. Код буцаана (аль хэдийн авсан бол тэрийг нь).
export async function claimFree(user, t) {
  const code = ticketCode();
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8207, ${t.id})`,
    sql`INSERT INTO tickets (code, type_id, post_id, user_id, price)
        SELECT ${code}, ${t.id}, ${t.post_id}, ${user.id}, 0
        WHERE ${freeSql(t.id)} > 0
          AND NOT EXISTS (SELECT 1 FROM tickets WHERE type_id = ${t.id} AND user_id = ${user.id} AND status IN ('valid', 'used'))
        RETURNING code`,
  ]);
  if (rows[0]) return { code: rows[0].code, fresh: true };
  const [had] = await sql`SELECT code FROM tickets WHERE type_id = ${t.id} AND user_id = ${user.id} AND status IN ('valid', 'used') LIMIT 1`;
  return had ? { code: had.code, fresh: false } : null;
}

// Төлбөрийн хуудас үүсгэнэ (сул тоог түр барина). QPay холбогдсон бол нэхэмжлэх үүсгэнэ, алдаа гарвал хэтэвчээр л төлнө.
export async function createCheckout(user, t, qty, title) {
  const amount = qty * t.price;
  const code = ticketCode("TK-", 8);
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8207, ${t.id})`,
    sql`INSERT INTO ticket_checkouts (code, user_id, type_id, qty, amount, fee)
        SELECT ${code}, ${user.id}, ${t.id}, ${qty}, ${amount}, ${qty * ticketFee(t.price)}
        WHERE ${freeSql(t.id)} >= ${qty}
        RETURNING id`,
  ]);
  const c = rows[0];
  if (!c) return null;
  if (qpayOn()) {
    try {
      const inv = await createInvoice({ code, userId: user.id, amount, description: `${SITE_NAME} тасалбар, ${title}, ${t.name} × ${qty}` });
      const data = { qr_image: inv.qr_image, short_url: inv.short_url, urls: inv.urls };
      await sql`UPDATE ticket_checkouts SET qpay_invoice = ${inv.invoice_id}, qpay = ${JSON.stringify(data)}::jsonb WHERE id = ${c.id}`;
    } catch (e) {
      console.error("QPay ticket invoice", e.message);
    }
  }
  return code;
}

export async function getCheckout(code) {
  if (!CHECKOUT_RE.test(String(code))) return null;
  const [c] = await sql`
    SELECT c.*, t.name AS type_name, t.price, t.post_id, t.merchant_id, m.user_id AS merchant_user,
           p.title, p.meta, p.status AS post_status, p.author_id, p.club_id, cl.leader_id
    FROM ticket_checkouts c JOIN ticket_types t ON t.id = c.type_id JOIN posts p ON p.id = t.post_id
    LEFT JOIN merchants m ON m.id = t.merchant_id LEFT JOIN clubs cl ON cl.id = p.club_id
    WHERE c.code = ${code}`;
  return c || null;
}

// Төлөгдсөн төлбөрөөс нэг л удаа (issued_at) тасалбар үүсгэж, дансны мөрүүдийг бичнэ. Суудал давхацвал тэр суудалд тасалбар үүсэхгүй (дараа нь буцаана).
// rows: [account, user_id, kind, delta, note]
function issueSql(c, rows) {
  const codes = Array.from({ length: c.qty }, () => ticketCode());
  const period = currentPeriod();
  const ledger = rows.filter((r) => r[3] !== 0);
  return sql`
    WITH ck AS (UPDATE ticket_checkouts SET issued_at = now() WHERE id = ${c.id} AND status = 'paid' AND issued_at IS NULL RETURNING id),
    ins AS (
      INSERT INTO tickets (code, type_id, post_id, user_id, checkout_id, price, seat)
      ${c.seats
        ? sql`SELECT x.code, (e.v->>'type_id')::int, ${c.post_id}, ${c.user_id}, ${c.id}, (e.v->>'price')::int, e.v->>'seat'
              FROM ck, jsonb_array_elements(${JSON.stringify(c.seats)}::jsonb) WITH ORDINALITY e(v, i)
              JOIN unnest(${codes}::text[]) WITH ORDINALITY x(code, j) ON x.j = e.i
              ON CONFLICT (post_id, seat) WHERE seat IS NOT NULL AND status IN ('valid', 'used') DO NOTHING`
        : sql`SELECT x, ${c.type_id}, ${c.post_id}, ${c.user_id}, ${c.id}, ${c.price}, NULL FROM ck, unnest(${codes}::text[]) x`}
      RETURNING id
    ),
    led AS (
      INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
      SELECT r.account, r.user_id, r.kind, r.delta, ${period}, ${c.id}, r.note
      FROM jsonb_to_recordset(${JSON.stringify(ledger.map(([account, user_id, kind, delta, note]) => ({ account, user_id, kind, delta, note })))}::jsonb)
           AS r(account TEXT, user_id INTEGER, kind TEXT, delta BIGINT, note TEXT)
      WHERE EXISTS (SELECT 1 FROM ck)
      RETURNING 1
    )
    SELECT (SELECT COUNT(*) FROM ins)::int AS n, (SELECT COUNT(*) FROM ck)::int AS ok`;
}

const noteOf = (c, via) => `Тасалбар, ${c.title}, ${c.type_name} × ${c.qty}, ${via} ${c.code}`;

// QPay-ээс төлөгдсөн эсэхийг шалгана (callback-д итгэхгүй). gap: ойр ойрхон асуухгүй (мс)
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
    console.error("QPay ticket check", e.message);
    return c.status;
  }
  if (!paid.paymentId || paid.amount < c.amount) return c.status;
  const qfee = Math.round(c.amount * QPAY_FEE);
  const note = noteOf(c, "QPay");
  const [, , rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8208, ${c.id})`,
    sql`UPDATE ticket_checkouts SET status = 'paid', paid_at = now(), paid_via = 'qpay', qpay_payment = ${paid.paymentId}
        WHERE id = ${c.id} AND status IN ('pending', 'cancelled')`,
    issueSql(c, [
      ["out", null, "fee", qfee, c.code],
      ["merchant", c.merchant_user, "ticket", c.amount - c.fee, note],
      ["platform", null, "ticket_fee", c.fee - qfee, note],
    ]),
  ]);
  if (rows[0]?.ok) await afterPaid(c);
  return "paid";
}

// Хэтэвчээр төлнө. Үлдэгдэл хүрэхгүй бол false.
export async function payCheckoutWallet(c, userId) {
  if (c.user_id !== userId || c.status !== "pending") return false;
  const note = noteOf(c, "хэтэвч");
  const [, , rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8203, ${userId})`,
    sql`UPDATE ticket_checkouts SET status = 'paid', paid_at = now(), paid_via = 'wallet'
        WHERE id = ${c.id} AND user_id = ${userId} AND status = 'pending'
          AND (SELECT COALESCE(SUM(delta), 0) FROM money_ledger WHERE account = 'wallet' AND user_id = ${userId}) >= ${c.amount}`,
    issueSql(c, [
      ["wallet", userId, "ticket", -c.amount, note],
      ["merchant", c.merchant_user, "ticket", c.amount - c.fee, note],
      ["platform", null, "ticket_fee", c.fee, note],
    ]),
  ]);
  if (!rows[0]?.ok) return false;
  if (c.qpay_invoice) await cancelInvoice(c.qpay_invoice);
  await afterPaid(c);
  return true;
}

// Төлбөр орсны дараа: худалдан авагч, зохион байгуулагчид мэдэгдэнэ, имэйл илгээнэ, дууссан бол мэдэгдэнэ.
// Төлөх үед эвент цуцлагдсан байвал тэр дор нь буцаана.
async function afterPaid(c) {
  const ev = await loadEvent(c.post_id);
  if (c.seats) await refundMissedSeats(c, ev);
  if (eventCancelled(ev)) {
    await refundEvent(ev, null, c.id);
    return;
  }
  const what = c.seats ? `${c.seats.length} суудал: ${c.seats.map((x) => x.seat).join(", ")}`.slice(0, 200) : `${c.type_name} × ${c.qty}`;
  await notifyBought(c.user_id, ev, what);
  await notifyOrganizer(ev, "ticket_sold", c.user_id, `${what}${c.amount ? `, ${fmtMnt(c.amount)}` : ""}`);
  for (const id of new Set(c.seats ? c.seats.map((x) => x.type_id) : [c.type_id])) await soldOutCheck(ev, id);
  await mailTickets(c.user_id, ev, { checkoutId: c.id });
}

// Суудлыг барьсан хугацаа дууссаны дараа төлсөн ба тэр хооронд өөр хүн авсан бол тэр суудлын мөнгийг хэтэвчинд буцаана
async function refundMissedSeats(c, ev) {
  const got = new Set((await sql`SELECT seat FROM tickets WHERE checkout_id = ${c.id}`).map((r) => r.seat));
  const missed = c.seats.filter((x) => !got.has(x.seat));
  if (!missed.length) return;
  const total = missed.reduce((a, x) => a + x.price, 0);
  if (total > 0) {
    const fee = missed.reduce((a, x) => a + ticketFee(x.price), 0);
    const period = currentPeriod();
    const note = `Суудал давхацсан тул буцаасан, ${ev.title}, ${missed.map((x) => x.seat).join(", ")}`.slice(0, 250);
    await sql.transaction([
      sql`INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note) VALUES ('wallet', ${c.user_id}, 'ticket_refund', ${total}, ${period}, ${c.id}, ${note})`,
      sql`INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note) VALUES ('merchant', ${c.merchant_user}, 'ticket_refund', ${-(total - fee)}, ${period}, ${c.id}, ${note})`,
      sql`INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note) VALUES ('platform', NULL, 'ticket_refund', ${-fee}, ${period}, ${c.id}, ${note})`,
    ]);
  }
  await notify({ userId: c.user_id, kind: "ticket_cancel", postId: ev.id, note: `${missed.map((x) => x.seat).join(", ")} суудлыг өөр хүн авсан${total ? `, ${fmtMnt(total)} хэтэвчинд буцлаа` : ""}` });
}

export async function notifyBought(userId, ev, note) {
  await notify({ userId, kind: "ticket_ok", postId: ev.id, note });
}

// Зохион байгуулагч: нийтлэгч, клубийн нийтлэл бол удирдагч ч
export async function notifyOrganizer(ev, kind, actorId, note) {
  const to = new Set([ev.author_id, ev.club_id ? ev.leader_id : null].filter(Boolean));
  for (const u of to) await notify({ userId: u, kind, actorId, postId: ev.id, note });
}

async function soldOutCheck(ev, typeId) {
  const t = (await listTypes(ev.id)).find((x) => x.id === typeId);
  if (t && t.qty > 0 && t.qty - t.sold <= 0) await notifyOrganizer(ev, "ticket_soldout", null, t.name);
}

// Худалдан авагчид тасалбарын холбоосыг имэйлээр (Resend тохируулсан бол)
export async function mailTickets(userId, ev, { checkoutId = null, code = null } = {}) {
  if (!mailReady()) return;
  try {
    const [u] = await sql`SELECT email, is_bot FROM users WHERE id = ${userId}`;
    if (!u?.email || u.is_bot) return;
    const list = checkoutId
      ? await sql`SELECT code FROM tickets WHERE checkout_id = ${checkoutId} ORDER BY id`
      : await sql`SELECT code FROM tickets WHERE code = ${code}`;
    if (!list.length) return;
    const when = fmtEventDate(ev.meta?.starts_at);
    const esc = (s) => String(s || "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
    const links = list.map((t) => `<li><a href="${ticketUrl(t.code)}">${prettyCode(t.code)}</a></li>`).join("");
    await sendMail({
      to: u.email,
      subject: `Таны тасалбар: ${ev.title}`,
      html: `<p>Сайн байна уу,</p><p><b>${esc(ev.title)}</b>${when ? ` (${esc(when)})` : ""} эвентийн тасалбар тань баталгаажлаа.</p>
             <p>Орохдоо доорх холбоосыг нээж QR кодоо үзүүлнэ үү. Тасалбар бүр нэг хүн нэг удаа орно.</p><ul>${links}</ul>
             <p>Бүх тасалбараа <a href="${siteUrl()}/tickets">Миний тасалбар</a> хэсгээс харна.</p><p>${SITE_NAME}</p>`,
      text: `${ev.title} эвентийн тасалбар тань баталгаажлаа.\n${list.map((t) => ticketUrl(t.code)).join("\n")}\n\nМиний тасалбар: ${siteUrl()}/tickets`,
    });
  } catch (e) {
    console.error("ticket mail", e.message);
  }
}

// Эвент цуцлах (эсвэл цуцлагдсан эвентэд оройтож төлсөн нэг төлбөр, onlyCheckout):
// төлбөртэй тасалбарын мөнгийг хэтэвчинд буцааж, мерчантын тооцоо, сайтын шимтгэлээс хасна. Үнэгүйг цуцална.
export async function refundEvent(ev, actorId, onlyCheckout = null) {
  const period = currentPeriod();
  const note = `Тасалбар буцаалт, ${ev.title}`;
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8209, ${ev.id})`,
    sql`
      WITH r AS (
        UPDATE tickets SET status = CASE WHEN price > 0 THEN 'refunded' ELSE 'cancelled' END
        WHERE post_id = ${ev.id} AND status IN ('valid', 'used') AND (${onlyCheckout}::int IS NULL OR checkout_id = ${onlyCheckout}::int)
        RETURNING id, user_id, price, type_id
      ),
      paid AS (
        SELECT r.*, m.user_id AS merchant_user, ROUND(r.price * ${TICKET_FEE_PCT} / 100.0)::int AS fee
        FROM r JOIN ticket_types t ON t.id = r.type_id LEFT JOIN merchants m ON m.id = t.merchant_id
        WHERE r.price > 0
      ),
      w AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
            SELECT 'wallet', user_id, 'ticket_refund', price, ${period}, id, ${note} FROM paid WHERE user_id IS NOT NULL RETURNING 1),
      mm AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
             SELECT 'merchant', merchant_user, 'ticket_refund', -(price - fee), ${period}, id, ${note} FROM paid WHERE user_id IS NOT NULL RETURNING 1),
      pl AS (INSERT INTO money_ledger (account, user_id, kind, delta, period, ref_id, note)
             SELECT 'platform', NULL, 'ticket_refund', -fee, ${period}, id, ${note} FROM paid WHERE user_id IS NOT NULL AND fee <> 0 RETURNING 1)
      SELECT user_id, COUNT(*)::int AS n, COALESCE(SUM(price), 0)::int AS total FROM r WHERE user_id IS NOT NULL GROUP BY user_id`,
  ]);
  for (const r of rows) {
    await notify({ userId: r.user_id, kind: "ticket_cancel", actorId, postId: ev.id, note: r.total > 0 ? `${r.n} тасалбар, ${fmtMnt(r.total)} хэтэвчинд буцлаа` : `${r.n} тасалбар` });
  }
  return rows.reduce((s, r) => ({ n: s.n + r.n, total: s.total + r.total }), { n: 0, total: 0 });
}

// Хаалган дээр: тасалбарыг ашигласан болгоно. Буцаах: { ok, t, reason }
export async function checkIn(code, ev, actorId) {
  if (!TICKET_RE.test(code)) return { ok: false, reason: "bad" };
  const [done] = await sql`
    UPDATE tickets SET status = 'used', used_at = now(), used_by = ${actorId}
    WHERE code = ${code} AND post_id = ${ev.id} AND status = 'valid' RETURNING id`;
  const t = await getTicket(code);
  if (done) return { ok: true, t };
  if (!t) return { ok: false, reason: "missing" };
  if (t.post_id !== ev.id) return { ok: false, reason: "other", t };
  return { ok: false, reason: t.status, t };
}

export async function getTicket(code) {
  if (!TICKET_RE.test(String(code))) return null;
  const [t] = await sql`
    SELECT k.*, ty.name AS type_name, p.title, p.meta, p.image_id, p.author_id, p.club_id, c.leader_id,
           u.initial, u.first_name, u.surname
    FROM tickets k JOIN ticket_types ty ON ty.id = k.type_id JOIN posts p ON p.id = k.post_id
    LEFT JOIN clubs c ON c.id = p.club_id LEFT JOIN users u ON u.id = k.user_id
    WHERE k.code = ${code}`;
  return t || null;
}

export async function myTickets(userId) {
  return sql`
    SELECT k.code, k.status, k.price, k.used_at, k.created_at, k.post_id, k.seat, ty.name AS type_name, p.title, p.meta, p.image_id
    FROM tickets k JOIN ticket_types ty ON ty.id = k.type_id JOIN posts p ON p.id = k.post_id
    WHERE k.user_id = ${userId}
    ORDER BY (k.status = 'valid') DESC, p.meta->>'starts_at' DESC NULLS LAST, k.id DESC
    LIMIT 200`;
}

// Зохион байгуулагчид: тасалбар авсан хүмүүс
export async function eventTickets(postId) {
  return sql`
    SELECT k.code, k.status, k.price, k.used_at, k.created_at, k.seat, ty.name AS type_name, k.user_id, u.initial, u.first_name, u.surname
    FROM tickets k JOIN ticket_types ty ON ty.id = k.type_id LEFT JOIN users u ON u.id = k.user_id
    WHERE k.post_id = ${postId} ORDER BY k.id DESC LIMIT 2000`;
}

// Маргааш болох эвентийн тасалбартай хүмүүст сануулга (өдөрт нэг удаа cron-оор). Хүн бүрт эвент тутамд нэг л удаа.
export async function remindTomorrow() {
  const { y, m, d } = nowLocal();
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  const day = t.toISOString().slice(0, 10);
  const rows = await sql`
    WITH due AS (
      UPDATE tickets k SET reminded_at = now()
      FROM posts p
      WHERE p.id = k.post_id AND k.status = 'valid' AND k.reminded_at IS NULL AND k.user_id IS NOT NULL
        AND p.status = 'published' AND NOT COALESCE((p.meta->>'cancelled')::boolean, false)
        AND left(p.meta->>'starts_at', 10) = ${day}
      RETURNING k.user_id, k.post_id
    )
    SELECT DISTINCT user_id, post_id FROM due`;
  for (const r of rows) await notify({ userId: r.user_id, kind: "ticket_soon", postId: r.post_id, once: true });
  return rows.length;
}

// --- Ширээ, суудал ---

export async function loadSeatMap(postId) {
  const [m] = await sql`SELECT data FROM seat_maps WHERE post_id = ${postId}`;
  return m?.data || null;
}

// Зарагдсан, түр барьсан суудлууд. mine: энэ хүний тасалбартай суудал
export async function seatState(postId, userId = 0) {
  const [sold, held] = await Promise.all([
    sql`SELECT seat, user_id FROM tickets WHERE post_id = ${postId} AND seat IS NOT NULL AND status IN ('valid', 'used')`,
    sql`SELECT e->>'seat' AS seat FROM ticket_checkouts c JOIN ticket_types t ON t.id = c.type_id, jsonb_array_elements(c.seats) e
        WHERE t.post_id = ${postId} AND c.seats IS NOT NULL AND c.status = 'pending' AND c.created_at > now() - make_interval(mins => ${HOLD_MIN})`,
  ]);
  return {
    taken: sold.filter((r) => r.user_id !== userId).map((r) => r.seat),
    mine: sold.filter((r) => userId && r.user_id === userId).map((r) => r.seat),
    held: held.map((r) => r.seat),
  };
}

// Сонгосон суудлуудаар төлбөрийн хуудас үүсгэнэ (суудлыг 20 минут барина). picks: [{ seat, type_id, price }]
// Суудал аль хэдийн зарагдсан/баригдсан бол null.
export async function reserveSeats(user, ev, picks, title) {
  const amount = picks.reduce((a, x) => a + x.price, 0);
  const fee = picks.reduce((a, x) => a + ticketFee(x.price), 0);
  const seats = picks.map((x) => x.seat);
  const code = ticketCode("TK-", 8);
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(8210, ${ev.id})`,
    sql`INSERT INTO ticket_checkouts (code, user_id, type_id, qty, amount, fee, seats)
        SELECT ${code}, ${user.id}, ${picks[0].type_id}, ${picks.length}, ${amount}, ${fee}, ${JSON.stringify(picks)}::jsonb
        WHERE NOT EXISTS (SELECT 1 FROM tickets WHERE post_id = ${ev.id} AND seat = ANY(${seats}::text[]) AND status IN ('valid', 'used'))
          AND NOT EXISTS (
            SELECT 1 FROM ticket_checkouts c JOIN ticket_types t ON t.id = c.type_id, jsonb_array_elements(c.seats) e
            WHERE t.post_id = ${ev.id} AND c.seats IS NOT NULL AND c.status = 'pending'
              AND c.created_at > now() - make_interval(mins => ${HOLD_MIN}) AND e->>'seat' = ANY(${seats}::text[]))
        RETURNING id`,
  ]);
  if (!rows[0]) return null;
  if (amount > 0 && qpayOn()) {
    try {
      const inv = await createInvoice({ code, userId: user.id, amount, description: `${SITE_NAME} тасалбар, ${title}, ${seats.length} суудал` });
      const data = { qr_image: inv.qr_image, short_url: inv.short_url, urls: inv.urls };
      await sql`UPDATE ticket_checkouts SET qpay_invoice = ${inv.invoice_id}, qpay = ${JSON.stringify(data)}::jsonb WHERE id = ${rows[0].id}`;
    } catch (e) {
      console.error("QPay seat invoice", e.message);
    }
  }
  return code;
}

// Үнэгүй суудал: төлбөргүйгээр шууд баталгаажуулна
export async function confirmFree(c) {
  if (c.amount !== 0 || c.status !== "pending") return false;
  const [, rows] = await sql.transaction([
    sql`UPDATE ticket_checkouts SET status = 'paid', paid_at = now(), paid_via = 'free' WHERE id = ${c.id} AND status = 'pending'`,
    issueSql(c, []),
  ]);
  if (!rows[0]?.ok) return false;
  await afterPaid(c);
  return true;
}

export { cancelInvoice };

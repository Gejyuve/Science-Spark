import { sql } from "./db";
import { MAG_WEIGHT } from "./magazine-shared";

// UBCab Express хүргэлт (хот дотор, орон нутаг). Сэтгүүлийн биет хувиуд UBCab-ийн агуулахад хадгалагдана.
//
// Vercel env:
//   UBCAB_CLIENT_ID, UBCAB_CLIENT_SECRET  – захиалга үүсгэх API-ийн нэвтрэх нэр, нууц үг (Basic Auth). Кодонд хэзээ ч бичихгүй.
//   UBCAB_API_URL                          – заавал биш. Анхдагч нь UBCab-ийн туршилтын сервер; production хаягийг UBCab өгөхөөр солино.
//   UBCAB_WEBHOOK_SECRET                   – UBCab төлөв мэдээлэхдээ X-Webhook-Token толгойд илгээх нууц үг (UBCab-д имэйлээр өгнө).
//   UBCAB_ADDRESS_URL, UBCAB_ADDRESS_KEY   – заавал биш. Хаягийн API (X-Api-Key), газрын зураг дээрх цэгээс хороо, хаягийг таниулна.

export const UBCAB_DEV_URL = "https://partner-api.dev.ubcabexpress.mn/v1";
export const apiUrl = () => (process.env.UBCAB_API_URL || UBCAB_DEV_URL).replace(/\/+$/, "");
export const ubcabOn = () => !!(process.env.UBCAB_CLIENT_ID && process.env.UBCAB_CLIENT_SECRET);
export const ubcabTest = () => apiUrl() === UBCAB_DEV_URL;
export const webhookOn = () => !!process.env.UBCAB_WEBHOOK_SECRET;
export const addressOn = () => !!(process.env.UBCAB_ADDRESS_URL && process.env.UBCAB_ADDRESS_KEY);
export const WEBHOOK_HEADER = "X-Webhook-Token";

// Сэтгүүлийн нэг хувийн илгээмж (кг, см). Хувь нэмэгдэх тусам зузаан, жин нь нэмэгдэнэ.
export const MAG_PARCEL = { weight: MAG_WEIGHT, length: 30, width: 22, thick: 1 };

// Дахин хүргэлт бүрт шинэ дугаар: SS-MAG-12, дараа нь SS-MAG-12-R1, SS-MAG-12-R2 ...
export const trackingOf = (orderId, round = 0) => `SS-MAG-${orderId}${round > 0 ? `-R${round}` : ""}`;
export const parseTracking = (tracking) => {
  const m = String(tracking || "").trim().match(/^SS-MAG-(\d+)(?:-R(\d+))?$/i);
  return m ? { id: Number(m[1]), round: Number(m[2] || 0) } : null;
};
export const orderIdOf = (tracking) => parseTracking(tracking)?.id ?? null;

// UBCab-ийн төлөв -> хэрэглэгчид харагдах нэр
export const SHIP_STATUS = {
  ARRIVED: "UBCab-ийн агуулахад байна",
  OUT_FOR_DELIVERY: "Хүргэгч авч гарсан",
  DELIVERED: "Хүргэгдсэн",
  PICKED_UP: "Хүлээн авсан",
  DELIVERY_FAILED: "Хүргэж чадсангүй",
  DELIVERY_FAILED_RETURN: "Хүргэж чадаагүй, буцааж байна",
};
export const FAIL_REASON = {
  InvalidAddress: "хаяг буруу",
  NotHome: "хаягт хүн байгаагүй",
  UnableToContact: "утсаар холбогдож чадаагүй",
  Rejected: "хүлээн авахаас татгалзсан",
  ConsumerPickedUp: "агуулахаас өөрөө авсан",
};
export const shipLabel = (status, desc) => {
  if (status === "ARRIVED" && desc === "Returned") return "Буцаж UBCab-ийн агуулахад ирсэн";
  const s = SHIP_STATUS[status] || status || "";
  const r = FAIL_REASON[desc] || desc;
  return r && /FAILED/.test(status || "") ? `${s}: ${r}` : s;
};

// UBCab-аас ирэх төлөвийн бичлэгийг нэг хэлбэрт оруулна (жижиг үсэг, зай, зураас, өөр талбарын нэр)
export const normStatus = (v) => String(v || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
export function readEvent(body = {}) {
  const b = body && typeof body === "object" ? (body.data && typeof body.data === "object" && !body.status ? body.data : body) : {};
  return {
    trackingNumber: String(b.trackingNumber ?? b.tracking_number ?? b.trackingNo ?? "").trim(),
    status: normStatus(b.status ?? b.Status ?? b.shipmentStatus ?? b.state),
    description: b.description ?? b.reason ?? b.statusDescription ?? null,
    user: b.user ?? b.driver ?? null,
  };
}

// Захиалгыг UBCab руу илгээж хүргэлт үүсгэнэ. "sent" эсвэл "failed: ..." буцаана.
export async function createShipment(o) {
  const ub = o.city === "Улаанбаатар";
  // Багц бол нэг илгээмжид хэд хэдэн дугаар (хувь бүрт)
  const qty = Math.max(1, Number(o.qty) || 1) * Math.max(1, o.issue_ids?.length || 1);
  const ship = {
    trackingNumber: trackingOf(o.id, o.ship_round || 0),
    weight: Math.round(MAG_PARCEL.weight * qty * 100) / 100,
    length: MAG_PARCEL.length,
    width: MAG_PARCEL.width,
    height: Math.max(2, MAG_PARCEL.thick * qty),
    deliveryType: 1,
    platform: "sciencespark",
    consignee: { firstname: o.name, lastname: o.last_name || "-", phone: o.phone },
    address: {
      country: "Mongolia",
      countryCode: "MN",
      city: o.city,
      state: o.city,
      district: o.district || (ub ? "" : o.city),
      khoroo: o.khoroo || "",
      postalCode: o.postal_code || "",
      addressLine1: o.address,
      addressLine2: [o.gift_to && `Бэлэг: ${o.gift_to}`, o.addr_label, o.phone2 && `Нэмэлт утас: ${o.phone2}`, o.note].filter(Boolean).join(" · ") || "-",
      coordinate: { latitude: Number(o.lat) || 0, longitude: Number(o.lng) || 0 },
    },
  };
  const auth = Buffer.from(`${process.env.UBCAB_CLIENT_ID}:${process.env.UBCAB_CLIENT_SECRET}`).toString("base64");
  try {
    const r = await fetch(`${apiUrl()}/api/shipments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
      body: JSON.stringify({ name: `Science Spark сэтгүүл ${o.issue_ids?.length > 1 ? `${o.issue_ids.length} дугаар багц` : `№${o.number}`} · захиалга ${o.id}`, shipments: [ship] }),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.success !== false) return "sent";
    console.error("UBCab shipment", r.status, JSON.stringify(j).slice(0, 300));
    return `failed: ${r.status}${j.message ? ` ${String(j.message).slice(0, 80)}` : ""}`;
  } catch (e) {
    return `failed: ${e.name === "TimeoutError" || e.name === "AbortError" ? "timeout" : "network"}`;
  }
}

// --- Хаягийн API (заавал биш) ---

async function addr(path, params) {
  const u = new URL(process.env.UBCAB_ADDRESS_URL.replace(/\/+$/, "") + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  const r = await fetch(u, { headers: { "X-Api-Key": process.env.UBCAB_ADDRESS_KEY }, signal: AbortSignal.timeout(5000), cache: "no-store" });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.success === false) return null;
  return j.data ?? j.result ?? j;
}

// Хариуны бүтэц баримтад бүрэн бичигдээгүй тул нэр, кодыг уян хатан уншина
const first = (d) => (Array.isArray(d) ? d[0] : Array.isArray(d?.items) ? d.items[0] : d) || null;
const nameOf = (x) => {
  if (!x) return "";
  if (typeof x === "string") return x;
  const n = x.name ?? x.nameMn ?? x.name_mn ?? x.mn ?? x.fullName ?? x.label ?? x.displayName;
  if (n && typeof n === "object") return String(n.mn ?? n.MN ?? n.en ?? "");
  return n ? String(n) : "";
};
const pick = (o, keys) => { for (const k of keys) if (o?.[k]) return o[k]; return null; };

// Цэгээс аймаг/сум/баг, хаягийн нэрийг гаргана. Алдаа гарвал null (хэрэглэгч гараар бөглөнө).
export async function reverseAddress(lat, lng) {
  if (!addressOn()) return null;
  try {
    const [unit, place] = await Promise.all([addr("/adminunit/reverse", { lat, lon: lng }), addr("/search/reverse", { lat, lon: lng })]);
    const u = first(unit) || {};
    const p = first(place) || {};
    const khoroo = nameOf(pick(u, ["bagKhoroo", "bag_khoroo", "bag", "khoroo"]));
    const zip = pick(u, ["zipCode", "zip", "postalCode"]) || pick(p, ["zipCode", "zip", "postalCode"]);
    return {
      id: String(p.id ?? p.addressId ?? "").slice(0, 60) || null,
      label: (nameOf(p) || [p.detail, p.address].filter(Boolean).join(" ")).slice(0, 200) || null,
      khoroo: khoroo.slice(0, 60) || null,
      zip: zip ? String(typeof zip === "object" ? zip.code ?? zip.id ?? "" : zip).slice(0, 12) || null : null,
    };
  } catch (e) {
    return null;
  }
}

// --- Төлөв мэдээлэх (webhook) ---

// UBCab-ийн мэдээгээр захиалгын төлөвийг шинэчилнэ. Хэрэглэгч, супер админд хэрэгтэй мэдэгдлийг буцаана.
// Захиалгын төлөв: хүргэгч гарсан -> sent, хүргэгдсэн -> delivered, хүргэж чадаагүй (буцаалттай ч) -> failed.
// Хүргэж чадаагүйн дараа дахин хүргэлтэд гарвал sent болно. Цуцалсан, хүргэгдсэн захиалгыг өөрчлөхгүй.
export async function applyStatus(ev) {
  const { trackingNumber, status, user } = ev;
  const t = parseTracking(trackingNumber);
  const id = t?.id;
  if (!id || !SHIP_STATUS[status]) return { ok: false, code: 400 };
  const real = (v) => { const t = String(v || "").trim(); return t && !/^[-–—]$/.test(t) ? t : ""; };
  const driver = user && typeof user === "object" && (real(user.name) || real(user.phone))
    ? { name: real(user.name).slice(0, 80), phone: real(user.phone).slice(0, 20) }
    : null;
  const desc = ev.description ? String(ev.description).trim().slice(0, 120) || null : null;
  const done = status === "DELIVERED" || status === "PICKED_UP";
  const failed = status === "DELIVERY_FAILED" || status === "DELIVERY_FAILED_RETURN";
  const next = done ? "delivered" : status === "OUT_FOR_DELIVERY" ? "sent" : failed ? "failed" : null;
  const [o] = await sql`
    WITH prev AS (SELECT id, status, ship_status, ship_desc FROM magazine_orders WHERE id = ${id} FOR UPDATE)
    UPDATE magazine_orders o SET
      ship_status = ${status},
      -- Буцаалттай хүргэлтийн дараа агуулахад ирсэн бол «буцаж ирсэн» гэж тэмдэглэнэ
      ship_desc = x.d,
      ship_at = now(),
      ship_log = COALESCE(o.ship_log, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('s', ${status}::text, 'd', x.d, 'at', now())),
      driver = COALESCE(${driver ? JSON.stringify(driver) : null}::jsonb, o.driver),
      courier_status = 'sent',
      status = CASE WHEN ${next}::text IS NOT NULL AND o.status IN ('paid', 'sent', 'failed') THEN ${next}::text ELSE o.status END,
      updated_at = now()
    FROM prev, LATERAL (SELECT CASE WHEN ${status} = 'ARRIVED' AND (prev.ship_status = 'DELIVERY_FAILED_RETURN' OR prev.status = 'failed')
                                    THEN 'Returned' ELSE ${desc}::text END AS d) x
    WHERE o.id = prev.id AND COALESCE(o.ship_round, 0) = ${t.round}
    RETURNING o.id, o.user_id, o.issue_id, o.status, o.ship_desc, o.gift_to, o.wish_id, o.issue_ids, prev.ship_status AS old, prev.ship_desc AS old_desc,
      (SELECT number FROM magazine_issues WHERE id = o.issue_id) AS number`;
  if (!o) {
    // Өмнөх (дахин хүргэхээс өмнөх) илгээмжийн хоцорсон мэдээ: хүлээж аваад үл тооно
    const [x] = await sql`SELECT id FROM magazine_orders WHERE id = ${id}`;
    return x ? { ok: true, order: null, changed: false } : { ok: false, code: 404 };
  }
  return { ok: true, order: o, changed: o.old !== status || (o.old_desc || null) !== (o.ship_desc || null), driver };
}

import { timingSafeEqual } from "node:crypto";
import { ensureSchema } from "@/lib/db";
import { notifySupers, awardOrderSpark, notifyWishDone, tellBuyer } from "@/lib/magazine";
import { applyStatus, readEvent, shipLabel, WEBHOOK_HEADER } from "@/lib/ubcab";

export const dynamic = "force-dynamic";

const json = (body, status = 200) => Response.json(body, { status });

// UBCab Express хүргэлтийн төлөв өөрчлөгдөх бүрт энэ хаяг руу POST илгээнэ:
// { trackingNumber, status, description?, user?: { name, email, phone } }
// Нууц үгийг X-Webhook-Token толгойд (UBCAB_WEBHOOK_SECRET) шалгана.
export async function POST(req) {
  const secret = process.env.UBCAB_WEBHOOK_SECRET;
  if (!secret) return json({ success: false, message: "Webhook not configured" }, 503);
  const got = Buffer.from(req.headers.get(WEBHOOK_HEADER) || "");
  const want = Buffer.from(secret);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return json({ success: false, message: "Unauthorized" }, 401);

  let body;
  try { body = await req.json(); } catch (e) { return json({ success: false, message: "Bad JSON" }, 400); }
  await ensureSchema();
  const ev = readEvent(body);
  const r = await applyStatus(ev);
  // Хүлээж аваагүй мэдээг Vercel-ийн лог дээр харагдуулна (UBCab өөр хэлбэрээр илгээвэл засахад хэрэгтэй)
  if (!r.ok) {
    console.error("UBCab webhook rejected", r.code, JSON.stringify(body).slice(0, 500));
    return json({ success: false, message: r.code === 404 ? "Unknown trackingNumber" : "Bad Request" }, r.code);
  }

  const { order: o, changed, driver } = r;
  if (changed) {
    const label = `Захиалга №${o.id}, ${o.issue_ids?.length > 1 ? `${o.issue_ids.length} дугаар багц` : `№${o.number}`}`;
    const st = ev.status;
    const who = driver ? [driver.name, driver.phone].filter(Boolean).join(", ") : "";
    if (st === "OUT_FOR_DELIVERY") {
      await tellBuyer({ orderId: o.id, userId: o.user_id, kind: "mag_order_sent", note: who ? `${label}, хүргэгч ${who}` : label, magId: o.issue_id });
    } else if (st === "DELIVERED" || st === "PICKED_UP") {
      await tellBuyer({ orderId: o.id, userId: o.user_id, kind: o.gift_to ? "mag_gift_done" : "mag_order_done", note: o.gift_to ? `${label}, ${o.gift_to}` : label, magId: o.issue_id });
      await awardOrderSpark(o.id);
      await notifyWishDone(o);
    } else if (st === "DELIVERY_FAILED" || st === "DELIVERY_FAILED_RETURN") {
      const why = shipLabel(st, ev.description);
      await tellBuyer({ orderId: o.id, userId: o.user_id, kind: "mag_order_fail", note: `${label}, ${why}`, magId: o.issue_id });
      await notifySupers({ kind: "mag_ship_fail", note: `${label}, ${why}`, magId: o.issue_id });
    }
  }
  return json({ success: true });
}

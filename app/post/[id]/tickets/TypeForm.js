"use client";

import { useState } from "react";
import Link from "next/link";
import { TICKET_FEE_PCT, ticketFee, MAX_PER_ORDER } from "@/lib/tickets-shared";

const fmt = (n) => `${Math.round(Number(n) || 0).toLocaleString("en-US")}₮`;

// Тасалбарын төрөл нэмэх, засах маягт. Төлбөртэйг зөвхөн мерчант сонгоно.
export default function TypeForm({ action, postId, t = null, canPaid, sold = 0, seated = false }) {
  const [paid, setPaid] = useState(t ? t.price > 0 : canPaid);
  const [price, setPrice] = useState(t?.price || "");
  const locked = !!t && sold > 0; // зарагдаж эхэлсэн бол үнэ, төрөл өөрчлөхгүй
  return (
    <form action={action} className="tk-tform">
      <input type="hidden" name="post" value={postId} />
      {t && <input type="hidden" name="type" value={t.id} />}
      <input type="hidden" name="paid" value={paid ? "1" : "0"} />
      {!locked && (
        <div className="tk-seg" role="radiogroup" aria-label="Тасалбарын төрөл">
          <button type="button" className={!paid ? "on" : ""} onClick={() => setPaid(false)}>Үнэгүй бүртгэл</button>
          <button type="button" className={paid ? "on" : ""} onClick={() => canPaid && setPaid(true)} disabled={!canPaid}>Төлбөртэй</button>
        </div>
      )}
      {!canPaid && !t && (
        <p className="tk-fine">Төлбөртэй тасалбарыг зөвхөн гэрээтэй мерчант зарна. <Link href="/merchant">Мерчантаар бүртгүүлэх →</Link></p>
      )}
      <div className="tk-grid">
        <label><span>Нэр</span><input name="name" required maxLength={60} defaultValue={t?.name || ""} placeholder={paid ? "Энгийн, Оюутан, VIP…" : "Бүртгэл"} /></label>
        {!seated && <label><span>Нийт тоо</span><input name="qty" required inputMode="numeric" defaultValue={t?.qty || ""} placeholder="100" /></label>}
        {paid && (
          <>
            <label><span>Үнэ (₮)</span><input name="price" required inputMode="numeric" value={price} readOnly={locked} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} placeholder="20000" /></label>
            {!seated && <label><span>Нэг хүн нэг удаад</span><input name="per_order" required inputMode="numeric" defaultValue={t?.per_order || 5} placeholder={`1-${MAX_PER_ORDER}`} /></label>}
          </>
        )}
        <label className="wide"><span>Тайлбар (заавал биш)</span><input name="note" maxLength={160} defaultValue={t?.note || ""} placeholder="Оюутны үнэмлэхээ авчирна уу г.м." /></label>
        <label className="wide"><span>Борлуулалт хаагдах (заавал биш, эс бөгөөс эвент дуустал)</span><input type="datetime-local" name="sale_until" defaultValue={t?.sale_until || ""} /></label>
      </div>
      {paid && Number(price) > 0 && (
        <p className="tk-calc">Нэг тасалбараас: {fmt(price)} − шимтгэл {TICKET_FEE_PCT}% {fmt(ticketFee(price))} = <b>{fmt(Number(price) - ticketFee(price))}</b> танд</p>
      )}
      <button className="evd-btn">{t ? "Хадгалах" : "Тасалбар нээх"}</button>
    </form>
  );
}

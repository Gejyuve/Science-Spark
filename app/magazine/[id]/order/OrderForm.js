"use client";

import { useState } from "react";
import Link from "next/link";
import { orderPrint } from "../../actions";
import Spark from "../../../components/Spark";
import { useFormStatus } from "react-dom";
import PinMap from "./PinMap";
import { CITY_CENTER } from "@/lib/geo";
import { magDeliveryFee, AIMAG_CENTERS } from "@/lib/magazine-shared";

const mnt = (n) => `${Math.round(n).toLocaleString("en-US")}₮`;

function Submit({ total, label }) {
  const { pending } = useFormStatus();
  return <button className="mz-btn" disabled={pending}>{pending ? <Spark mono size={16} /> : null}{label || `${mnt(total)} төлж захиалах`}</button>;
}

export default function OrderForm({ issueId, back, price, member, qpay, tariff, oldFee, wallet, maxQty, cities, districts, init }) {
  const [qty, setQty] = useState(1);
  const [city, setCity] = useState(init.city || "Улаанбаатар");
  const fee = magDeliveryFee(tariff, city, qty, oldFee);
  const ub = city === "Улаанбаатар";
  const days = ub ? tariff.ubDays : tariff.aimagDays;
  const total = qty * price + fee;
  const same = init.city === city;
  const pin = same && init.lat != null ? { lat: init.lat, lng: init.lng } : null;
  const enough = member && wallet >= total;
  // Гишүүн: хэтэвчинд хүрэлцэхүйц бол хэтэвчээр, үгүй бол QPay. Зочин: зөвхөн QPay.
  const [pay, setPay] = useState(enough || !qpay ? "wallet" : "qpay");
  const way = !member ? "qpay" : pay === "wallet" && !enough && qpay ? "qpay" : pay;
  return (
    <form action={orderPrint} className="ss-card mz-form">
      <input type="hidden" name="iid" value={issueId} />
      {back && <input type="hidden" name="back" value={back} />}
      <input type="hidden" name="expect" value={total} />
      <input type="hidden" name="pay" value={way} />
      <div className="vd-opts">
        <label><span>Тоо ширхэг</span>
          <input name="qty" type="number" min={1} max={maxQty} value={qty} onChange={(e) => setQty(Math.min(maxQty, Math.max(1, Number(e.target.value) || 1)))} required />
        </label>
        <label><span>Овог</span><input name="last_name" defaultValue={init.last_name || ""} maxLength={60} required autoComplete="family-name" /></label>
        <label><span>Нэр</span><input name="name" defaultValue={init.name || ""} maxLength={60} minLength={2} required autoComplete="given-name" /></label>
        <label><span>Утас</span><input name="phone" defaultValue={init.phone || ""} inputMode="tel" placeholder="99112233" maxLength={14} required autoComplete="tel" /></label>
      </div>
      <div className="vd-opts">
        <label><span>Хот, аймаг</span>
          <select name="city" value={city} onChange={(e) => setCity(e.target.value)}>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        {city === "Улаанбаатар" ? (
          <label><span>Дүүрэг</span>
            <select name="district" defaultValue={init.district || ""} required>
              <option value="" disabled>Сонгох</option>
              {districts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        ) : (
          <label><span>Аймгийн төв</span><input key={city} value={AIMAG_CENTERS[city] || ""} readOnly className="mz-ro" /></label>
        )}
        <label><span>{ub ? "Хороо" : "Баг"}</span><input key={"k" + city} name="khoroo" defaultValue={same ? init.khoroo || "" : ""} maxLength={60} required placeholder={ub ? "Жишээ: 1-р хороо" : "Жишээ: 3-р баг"} /></label>
      </div>
      {!ub && <p className="mz-fine">Орон нутагт сэтгүүлийг зөвхөн аймгийн төв ({AIMAG_CENTERS[city]}) дотор хүргэнэ. Сум руу хүргэхгүй.</p>}
      <PinMap key={city} center={CITY_CENTER[city] || CITY_CENTER["Улаанбаатар"]} init={pin} />
      <label className="vd-f"><span>{ub ? "Дэлгэрэнгүй хаяг" : `${AIMAG_CENTERS[city] || "Аймгийн төв"} доторх дэлгэрэнгүй хаяг`}</span>
        <textarea name="address" className="vd-in" rows={3} maxLength={400} required defaultValue={same ? init.address || "" : ""} placeholder={ub ? "Хороолол, байр, орц, давхар, тоот. Хүргэгч олоход хялбар байхаар бичнэ үү" : "Гудамж, хороолол, байр, орц, давхар, тоот, ойролцоох тодорхой газар (дэлгүүр, сургууль гэх мэт)"} />
      </label>
      <label className="vd-f"><span>Нэмэлт тайлбар</span>
        <input name="note" className="vd-in" maxLength={300} placeholder="Жишээ: оройн 18 цагаас хойш хүргэнэ үү (заавал биш)" />
      </label>
      <div className="mz-total">
        <span>{qty} × {mnt(price)}{fee > 0 ? ` + UBCab хүргэлт ${mnt(fee)}` : " · хүргэлт үнэгүй"}{days ? ` · ${days} өдөрт` : ""}</span>
        <b>{mnt(total)}</b>
        {member && <small>Хэтэвчинд: {mnt(wallet)}</small>}
      </div>
      {member && qpay && (
        <div className="mz-pay-way" role="radiogroup" aria-label="Төлөх арга">
          <label className={way === "wallet" ? "on" : ""}>
            <input type="radio" checked={way === "wallet"} disabled={!enough} onChange={() => setPay("wallet")} />
            Хэтэвчнээс{!enough ? ` (${mnt(total - wallet)} дутуу)` : ""}
          </label>
          <label className={way === "qpay" ? "on" : ""}>
            <input type="radio" checked={way === "qpay"} onChange={() => setPay("qpay")} />
            QPay-ээр шууд
          </label>
        </div>
      )}
      {!member && !qpay ? (
        <p className="mz-fine">QPay-ээр шууд төлөх боломж түр алга байна. Нэвтэрч хэтэвчээрээ төлнө үү.</p>
      ) : way === "wallet" && !enough ? (
        <Link href="/wallet?topup=1" className="mz-btn">💳 Хэтэвч цэнэглэх (QPay) · {mnt(total - wallet)} дутуу</Link>
      ) : (
        <Submit total={total} label={way === "qpay" ? `${mnt(total)} QPay-ээр төлөх` : null} />
      )}
      <p className="mz-fine">
        Сэтгүүлийг UBCab Улаанбаатар хот болон аймгийн төвүүдэд хүргэнэ. Төлбөр төлөгдмөгц захиалга UBCab-д бүртгэгдэж, хүргэгч тантай утсаар холбогдоно.
        {member
          ? " Хүргэгч гарах, хүргэгдэх үед танд мэдэгдэл очно. Хүргэлт эхлээгүй бол редакц цуцалж, мөнгийг хэтэвчинд тань буцаана."
          : " Төлбөрийн хуудасны холбоосыг хадгалаарай: захиалгын явцыг тэндээс харна. Цуцлагдвал редакц тантай утсаар холбогдож мөнгийг буцаана."}
      </p>
    </form>
  );
}

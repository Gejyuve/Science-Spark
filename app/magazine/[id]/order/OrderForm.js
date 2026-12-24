"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { orderPrint } from "../../actions";
import Spark from "../../../components/Spark";
import PinMap from "./PinMap";
import { CITY_CENTER } from "@/lib/geo";
import { magDeliveryFee, AIMAG_CENTERS } from "@/lib/magazine-shared";
import Pickup from "../../../market/Pickup";
import Join from "../../Join";
import { readDraft, saveDraft, fillForm } from "../../../components/formDraft";

function Submit({ label, pending }) {
  return <button className="mz-btn" disabled={pending}>{pending ? <Spark mono size={16} /> : null}{label}</button>;
}

// Захиалгын маягт. Гишүүнд овог, нэр асуухгүй (профайлаас авна). «Захиалах» дармагц төлбөрийн хуудас (нийт дүн, QPay, хэтэвч) нээгдэнэ.
// gift: бэлэглэх горим (хүлээн авах газрын нэр, хүлээн авагчийн нэр, утас; гишүүнд ч нэр асууна)
// bundle: багцын id (units = багц дахь дугаарын тоо, хүргэлтийн жинд); wish: бэлгэнд авах хүсэлт (хаяг, утсыг хүсэлтээс авна)
export default function OrderForm({ pre = false, issueId, back, readHref, points, perks, price, member, qpay, tariff, oldFee, wallet, maxQty, cities, districts, init, gift = false, bundle = null, units = 1, wish = null, join = null }) {
  const [qty, setQty] = useState(1);
  const [city, setCity] = useState(wish ? wish.city : init.city || "Улаанбаатар");
  const fee = magDeliveryFee(tariff, city, qty * units, oldFee);
  const ub = city === "Улаанбаатар";
  const total = qty * price + fee;
  const same = init.city === city;
  // Бөглөсөн зүйлийг ноорогт хадгалж, алдаа гарч хуудас дахин ачаалагдахад (React маягтыг цэвэрлэдэг) буцааж нөхнө
  const ref = useRef(null);
  const pending = useRef(null);
  const [ver, setVer] = useState(0);
  const [dpin, setDpin] = useState(null);
  const dkey = `mz-draft:${gift ? "gift" : "order"}:${wish ? wish.id : issueId}`;
  useEffect(() => {
    const restore = () => {
      const d = readDraft(dkey);
      if (!d) return;
      if (d.qty) setQty(Math.min(maxQty, Math.max(1, Number(d.qty) || 1)));
      if (!wish && cities.includes(d.city)) setCity(d.city);
      pending.current = d;
      setVer((v) => v + 1);
    };
    restore();
  }, [dkey]);
  useEffect(() => {
    // ver 0 = эхний рендер: хот солигдож талбарууд дахин үүссэний дараа л нөхнө
    const d = pending.current;
    if (!d || ver === 0) return;
    pending.current = null;
    fillForm(ref.current, d, ["qty", "city"]);
    if (Number(d.lat) && Number(d.lng)) setDpin({ city: d.city, lat: Number(d.lat), lng: Number(d.lng) });
  }, [ver]);
  const save = (e) => saveDraft(e.currentTarget, dkey);
  // action={...} хэрэглэвэл React илгээсний дараа маягтыг цэвэрлэдэг тул серверийн үйлдлийг шууд дуудна
  const [busy, startSend] = useTransition();
  const send = (e) => {
    e.preventDefault();
    save(e);
    const fd = new FormData(e.currentTarget);
    startSend(() => orderPrint(fd));
  };
  const pin = dpin && dpin.city === city ? { lat: dpin.lat, lng: dpin.lng } : same && init.lat != null ? { lat: init.lat, lng: init.lng } : null;
  const qtyField = (
    <label className="mz-qty"><span>Тоо ширхэг</span>
      <input name="qty" type="number" className="mz-qty-in" min={1} max={maxQty} value={qty} onChange={(e) => setQty(Math.min(maxQty, Math.max(1, Number(e.target.value) || 1)))} required />
    </label>
  );
  const phoneField = (
    <>
      <label><span>{gift ? "Хүлээн авагчийн утас" : "Утас"}</span><input name="phone" defaultValue={init.phone || ""} inputMode="tel" placeholder="99112233" maxLength={14} required autoComplete="tel" /></label>
      <label><span>Нэмэлт утас</span><input name="phone2" defaultValue={init.phone2 || ""} inputMode="tel" placeholder="88112233" maxLength={14} required /></label>
    </>
  );
  return (
    <form ref={ref} className="mz-form" onChange={save} onSubmit={send}>
      <input type="hidden" name="iid" value={issueId} />
      {back && <input type="hidden" name="back" value={back} />}
      <input type="hidden" name="expect" value={total} />
      {gift && <input type="hidden" name="gift" value="1" />}
      {bundle && <input type="hidden" name="bundle" value={bundle} />}
      {wish && <input type="hidden" name="wish" value={wish.id} />}
      {wish ? (
        <>
          <div className="mg-wish-to">
            <span className="mg-wish-k">Хүлээн авах газар</span>
            <b>{wish.place}</b>
            <small>{[wish.district, wish.city].filter(Boolean).join(", ")}, {wish.who}-ийн хүсэлт</small>
            <small className="mz-fine">Хүлээн авагчийн хаяг, утсыг хүсэлтээс нь авна.</small>
          </div>
          <div className="vd-opts mz-who">{qtyField}</div>
        </>
      ) : <>
      {gift && (
        <div className="vd-opts mz-gift-to">
          <label className="mz-fn"><span>Бэлэглэх газрын нэр</span><input name="gift_to" defaultValue={init.gift_to || ""} maxLength={120} minLength={2} required placeholder="Жишээ: 5-р сургуулийн номын сан" /></label>
        </div>
      )}
      {member && !gift ? (
        <div className="vd-opts mz-who">{qtyField}{phoneField}</div>
      ) : (
        <div className="vd-opts mz-who guest">
          {qtyField}
          <label className="mz-fn"><span>{gift ? "Хүлээн авах хүн (овог, нэр)" : "Овог, нэр"}</span><input name="fullname" defaultValue={gift ? "" : [init.last_name, init.name].filter(Boolean).join(" ")} maxLength={120} minLength={4} required autoComplete="name" placeholder="Батын Болд" /></label>
          {phoneField}
        </div>
      )}
      <div className="vd-opts">
        <label><span>Хот, аймаг</span>
          <select name="city" value={city} onChange={(e) => setCity(e.target.value)}>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        {ub ? (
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
      <PinMap key={`${city}:${pin ? pin.lat : ""}`} center={CITY_CENTER[city] || CITY_CENTER["Улаанбаатар"]} init={pin} />
      <label className="vd-f"><span>{ub ? "Дэлгэрэнгүй хаяг" : `${AIMAG_CENTERS[city] || "Аймгийн төв"} доторх дэлгэрэнгүй хаяг`}</span>
        <textarea name="address" className="vd-in" rows={3} minLength={8} maxLength={400} required defaultValue={same ? init.address || "" : ""} placeholder={ub ? "Хороолол, байр, орц, давхар, тоот. Хүргэгч олоход хялбар байхаар бичнэ үү" : "Гудамж, хороолол, байр, орц, давхар, тоот, ойролцоох тодорхой газар (дэлгүүр, сургууль гэх мэт)"} />
      </label>
      <label className="vd-f"><span>Нэмэлт тайлбар</span>
        <input name="note" className="vd-in" maxLength={300} placeholder="Жишээ: оройн 18 цагаас хойш хүргэнэ үү (заавал биш)" />
      </label>
      </>}
      {!member && (
        // Бүртгэлгүй захиалагчийн өөрийн холбоо барих мэдээлэл: захиалгын явцыг имэйлээр мэдэгдэнэ
        <div className="vd-opts mz-buyer">
          <p className="mz-fine">{gift ? "Таны холбоо барих мэдээлэл. Бэлэг хүргэлтэд гарах, хүргэгдэхэд танд мэдэгдэнэ (утас эсвэл имэйлийн ядаж нэгийг бичнэ)." : "Захиалгын явцыг имэйлээр мэдэгдэнэ (заавал биш)."}</p>
          {gift && <label><span>Таны утас</span><input name="buyer_phone" inputMode="tel" placeholder="95112233" maxLength={14} autoComplete="tel" /></label>}
          <label className={gift ? "" : "mz-fn"}><span>Таны имэйл</span><input name="buyer_email" type="email" inputMode="email" maxLength={120} autoComplete="email" placeholder="ner@gmail.com" /></label>
        </div>
      )}
      {gift && (
        <label className="vd-f"><span>Бэлгийн мэндчилгээ</span>
          <input name="gift_note" className="vd-in" maxLength={300} placeholder="Жишээ: Сонирхлын оч хэзээ ч бүү унтраасай! (заавал биш)" />
        </label>
      )}

      <div className="mz-acts">
        <Submit label={gift ? "Бэлэглэх" : pre ? "Урьдчилан захиалах" : "Захиалах"} pending={busy} />
        {readHref && <Link href={readHref} className="mz-btn ghost">Онлайнаар унших</Link>}
        {points && <Pickup points={points} className="mz-btn ghost" />}
        {join && <Join {...join} />}
      </div>
      {perks && (
        <p className="mz-perk-line">
          Бүртгүүлж захиалбал {perks.pct}% хямдрал +{perks.spark} оч авах боломжтой.
        </p>
      )}
    </form>
  );
}

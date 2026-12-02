"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import PinMap from "../../../magazine/[id]/order/PinMap";
import Spark from "../../../components/Spark";
import { CITY_CENTER } from "@/lib/geo";
import { AIMAG_CENTERS } from "@/lib/magazine-shared";
import { addWish } from "../actions";

function Submit() {
  const { pending } = useFormStatus();
  return <button className="mz-btn" disabled={pending}>{pending ? <Spark mono size={16} /> : null}Хүсэлт бүртгүүлэх</button>;
}

// Хүсэлтийн маягт: нийтэд харагдах хэсэг (газрын нэр, тайлбар), хүргэлтэд очих хэсэг (хүлээн авагч, утас, хаяг, цэг)
export default function WishForm({ cities, districts }) {
  const [city, setCity] = useState("Улаанбаатар");
  const ub = city === "Улаанбаатар";
  return (
    <form action={addWish} className="mz-form">
      <div className="vd-opts mz-gift-to">
        <label className="mz-fn"><span>Газрын нэр</span><input name="place" maxLength={120} minLength={2} required placeholder="Жишээ: 5-р сургуулийн номын сан" /></label>
      </div>
      <label className="vd-f"><span>Яагаад хэрэгтэй байна вэ?</span>
        <textarea name="about" className="vd-in" rows={3} minLength={10} maxLength={400} required placeholder="Жишээ: Манай сургуулийн 300 сурагч шинжлэх ухааны ном, сэтгүүл унших сонирхолтой ч номын санд маань алга" />
      </label>
      <div className="vd-opts mz-who guest mg-wish-rcv">
        <label className="mz-fn"><span>Хүлээн авах хүн (овог, нэр)</span><input name="fullname" maxLength={120} minLength={4} required autoComplete="name" placeholder="Батын Болд" /></label>
        <label><span>Утас</span><input name="phone" inputMode="tel" placeholder="99112233" maxLength={14} required autoComplete="tel" /></label>
        <label><span>Нэмэлт утас</span><input name="phone2" inputMode="tel" placeholder="88112233" maxLength={14} required /></label>
      </div>
      <div className="vd-opts">
        <label><span>Хот, аймаг</span>
          <select name="city" value={city} onChange={(e) => setCity(e.target.value)}>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        {ub ? (
          <label><span>Дүүрэг</span>
            <select name="district" defaultValue="" required>
              <option value="" disabled>Сонгох</option>
              {districts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        ) : (
          <label><span>Аймгийн төв</span><input key={city} value={AIMAG_CENTERS[city] || ""} readOnly className="mz-ro" /></label>
        )}
        <label><span>{ub ? "Хороо" : "Баг"}</span><input key={"k" + city} name="khoroo" maxLength={60} required placeholder={ub ? "Жишээ: 1-р хороо" : "Жишээ: 3-р баг"} /></label>
      </div>
      {!ub && <p className="mz-fine">Орон нутагт сэтгүүлийг зөвхөн аймгийн төв ({AIMAG_CENTERS[city]}) дотор хүргэнэ. Сум руу хүргэхгүй.</p>}
      <PinMap key={city} center={CITY_CENTER[city] || CITY_CENTER["Улаанбаатар"]} init={null} />
      <label className="vd-f"><span>{ub ? "Дэлгэрэнгүй хаяг" : `${AIMAG_CENTERS[city] || "Аймгийн төв"} доторх дэлгэрэнгүй хаяг`}</span>
        <textarea name="address" className="vd-in" rows={3} minLength={8} maxLength={400} required placeholder="Хороолол, байр, орц, давхар, тоот. Хүргэгч олоход хялбар байхаар бичнэ үү" />
      </label>
      <div className="mz-acts"><Submit /></div>
    </form>
  );
}

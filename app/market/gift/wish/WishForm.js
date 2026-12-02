"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import PinMap from "../../../magazine/[id]/order/PinMap";
import Spark from "../../../components/Spark";
import { CITY_CENTER } from "@/lib/geo";
import { AIMAG_CENTERS } from "@/lib/magazine-shared";
import { addWish } from "../actions";
import { readDraft, saveDraft, fillForm } from "../../../components/formDraft";

function Submit({ pending }) {
  return <button className="mz-btn" disabled={pending}>{pending ? <Spark mono size={16} /> : null}Хүсэлт бүртгүүлэх</button>;
}

// Хүсэлтийн маягт: нийтэд харагдах хэсэг (газрын нэр, тайлбар), хүргэлтэд очих хэсэг (хүлээн авагч, утас, хаяг, цэг)
export default function WishForm({ cities, districts }) {
  const [city, setCity] = useState("Улаанбаатар");
  const ub = city === "Улаанбаатар";
  // Алдаа гарахад бөглөсөн зүйл алга болохгүй (ноорог)
  const ref = useRef(null);
  const pending = useRef(null);
  const [ver, setVer] = useState(0);
  const [dpin, setDpin] = useState(null);
  const dkey = "mz-draft:wish";
  useEffect(() => {
    const restore = () => {
      const d = readDraft(dkey);
      if (!d) return;
      if (cities.includes(d.city)) setCity(d.city);
      pending.current = d;
      setVer((v) => v + 1);
    };
    restore();
  }, []);
  useEffect(() => {
    // ver 0 = эхний рендер: хот солигдож талбарууд дахин үүссэний дараа л нөхнө
    const d = pending.current;
    if (!d || ver === 0) return;
    pending.current = null;
    fillForm(ref.current, d, ["city"]);
    if (Number(d.lat) && Number(d.lng)) setDpin({ city: d.city, lat: Number(d.lat), lng: Number(d.lng) });
  }, [ver]);
  const save = (e) => saveDraft(e.currentTarget, dkey);
  // action={...} хэрэглэвэл React илгээсний дараа маягтыг цэвэрлэдэг тул серверийн үйлдлийг шууд дуудна
  const [busy, startSend] = useTransition();
  const send = (e) => {
    e.preventDefault();
    save(e);
    const fd = new FormData(e.currentTarget);
    startSend(() => addWish(fd));
  };
  const pin = dpin && dpin.city === city ? { lat: dpin.lat, lng: dpin.lng } : null;
  return (
    <form ref={ref} className="mz-form" onChange={save} onSubmit={send}>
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
      <PinMap key={`${city}:${pin ? pin.lat : ""}`} center={CITY_CENTER[city] || CITY_CENTER["Улаанбаатар"]} init={pin} />
      <label className="vd-f"><span>{ub ? "Дэлгэрэнгүй хаяг" : `${AIMAG_CENTERS[city] || "Аймгийн төв"} доторх дэлгэрэнгүй хаяг`}</span>
        <textarea name="address" className="vd-in" rows={3} minLength={8} maxLength={400} required placeholder="Хороолол, байр, орц, давхар, тоот. Хүргэгч олоход хялбар байхаар бичнэ үү" />
      </label>
      <div className="mz-acts"><Submit pending={busy} /></div>
    </form>
  );
}

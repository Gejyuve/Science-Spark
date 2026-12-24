"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { JOIN_SECTIONS, JOIN_SECTION, JOIN_RULES } from "@/lib/magazine-join";
import { sendJoin } from "./actions";
import Spark from "../components/Spark";
import { SITE_NAME } from "@/lib/brand";

const EMPTY = { rubric: "", title: "", message: "", link: "", job: "", org: "", phone: "", email: "", agree: false };

// «Оролцох»: дараагийн дугаарт хувь нэмэр оруулах цонх.
// 1) талархал, үнэ цэнэ + булан сонгох, 2) булангийн зөвлөмж + маягт, 3) баярлалаа.
// theme: дараагийн («удахгүй») дугаар { number, title } эсвэл null. me: нэвтэрсэн хэрэглэгчийн мэдээлэл эсвэл null.
export default function Join({ theme = null, me = null, className = "mz-btn ghost", label = "Оролцох" }) {
  const [open, setOpen] = useState(false);
  const [sec, setSec] = useState(null);
  const [v, setV] = useState(EMPTY);
  const [state, action, pending] = useActionState(sendJoin, null);
  const [mounted, setMounted] = useState(false);
  const [done, setDone] = useState(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [open]);
  useEffect(() => {
    if (state?.ok) { setDone(state); setV(EMPTY); setSec(null); }
  }, [state]);
  useEffect(() => {
    if (state?.error) document.querySelector(".mj-modal .tm-err")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [state]);

  const show = () => {
    setDone(null);
    setV((x) => ({ ...x, phone: x.phone || me?.phone || "", email: x.email || me?.email || "" }));
    setOpen(true);
  };
  const pick = (key) => {
    setSec(key);
    setV((x) => ({ ...x, rubric: JOIN_SECTION[key].rubrics[0][0] }));
    requestAnimationFrame(() => document.querySelector(".mj-modal")?.scrollTo({ top: 0 }));
  };
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const s = sec && JOIN_SECTION[sec];

  const intro = (
    <>
      <div className="mj-hero">
        <h2 id="mj-h">Дараагийн дугаарыг хамтдаа бүтээе</h2>
        <p>Сэтгүүлд оролцохыг хүсэж буйд тань чин сэтгэлээсээ баярлалаа! «Гэж Юу Вэ?» сэтгүүл хагас жил тутам гардаг бөгөөд дугаар бүрийг эрдэмтэн, судлаач, сэтгүүлч, зураачдын хамтын хүчээр бүтээдэг.</p>
        <p>Таны мэдлэг, туршлага, бүтээл сурагчаас эрдэмтэн хүртэлх олон уншигчийн сонирхлын очыг асааж, монгол хэл дээрх шинжлэх ухааны бүтээлийг баяжуулна.</p>
      </div>
      <ul className="mj-why">
        <li><b>Таны нэрээр хэвлэгдэнэ</b><span>Бүтээл тань зохиогчийн нэртэйгээ хэвлэгдэж, нэр тань дугаарын «Хувь нэмэр оруулсан» жагсаалтад орно.</span></li>
        <li><b>Редакц хамтран ажиллана</b><span>Ерөнхий редактор, дизайнерууд эхийг тань засварлаж, хэвлэлийн түвшинд хүргэнэ.</span></li>
        <li><b>Цаасан болон онлайнаар</b><span>Сэтгүүл хэвлэмэл хувиар болон {SITE_NAME} дээр онлайнаар уншигдана.</span></li>
      </ul>
      {theme && <p className="mj-theme">Дараагийн дугаар: <b>№{theme.number}{theme.title ? ` «${theme.title}»` : ""}</b></p>}
      <h3 className="mj-h3">Аль буланд оролцох вэ?</h3>
      <div className="mj-secs">
        {JOIN_SECTIONS.map((x) => (
          <button key={x.key} type="button" className="mj-sec" style={{ "--mj": x.color, "--mji": x.ink || x.color }} onClick={() => pick(x.key)}>
            <b>{x.name}</b>
            <span>{x.lead}</span>
            <small>{x.rubrics.map((r) => r[0]).join(", ")}</small>
          </button>
        ))}
      </div>
      <p className="mj-fine">Байгууллагаа сурталчлах бол <Link href="/magazine/request?kind=banner">баннер зар байршуулах хүсэлт</Link> илгээнэ үү.</p>
    </>
  );

  const detail = s && (
    <>
      <button type="button" className="mj-back" onClick={() => setSec(null)}>← Бүх булан</button>
      <div className="mj-tab" style={{ "--mj": s.color, "--mji": s.ink || s.color }}>
        <h2 id="mj-h">{s.name}</h2>
        <p>{s.lead}</p>
      </div>
      {sec === "theme" && (
        <p className="mj-theme">{theme?.title ? <>Дараагийн дугаарын сэдэв: <b>«{theme.title}»</b>. Санаагаа энэ сэдэвтэй уялдуулаарай.</> : "Дараагийн дугаарын сэдвийг редакц удахгүй зарлана. Санаагаа илгээвэл бид сэдэвтэй уялдуулах боломжийг тантай ярилцана."}</p>
      )}

      <form action={action} className="mj-form" onSubmit={(e) => e.stopPropagation()}>
        <input type="hidden" name="section" value={s.key} />
        <fieldset className="mj-rubs">
          <legend>Дэд булан</legend>
          {[...s.rubrics, ["Бусад", "Өөр санаа байвал товч агуулгадаа тайлбарлаарай", null]].map(([name, desc, ex]) => (
            <label key={name} className={"mj-rub" + (v.rubric === name ? " on" : "")} style={{ "--mj": s.color, "--mji": s.ink || s.color }}>
              <input type="radio" name="rubric" value={name} checked={v.rubric === name} onChange={set("rubric")} />
              <b>{name}</b>
              <span>{desc}</span>
              {ex && <small>№4 дугаараас: {ex}</small>}
            </label>
          ))}
        </fieldset>

        <div className="mj-guide">
          <div><b>Хэмжээ</b><p>{s.size}</p></div>
          <div>
            <b>Юунд анхаарах вэ?</b>
            <ul>{s.tips.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <details>
            <summary>Сэтгүүлийн бичих дүрэм (бүх буланд)</summary>
            <ul>{JOIN_RULES.map((t) => <li key={t}>{t}</li>)}</ul>
          </details>
        </div>

        {!me ? (
          <div className="mj-login">
            <p>Санал илгээхийн тулд нэвтэрнэ үү. Редакцын хариу танд мэдэгдлээр очно.</p>
            <Link href="/login" className="mz-btn">Нэвтрэх</Link>
          </div>
        ) : (
          <>
            <h3 className="mj-h3">Таны санал</h3>
            {state?.error && <p className="tm-err">{state.error}</p>}
            <label className="vd-f"><span>Сэдэв, ажлын гарчиг</span>
              <input name="title" className="vd-in" value={v.title} onChange={set("title")} required minLength={4} maxLength={160} placeholder={s.key === "visual" ? "Жишээ: Говийн шөнийн тэнгэр, гэрэл зургийн цуврал" : "Жишээ: Монголын хөрсөнд амьдардаг нүдэнд үл үзэгдэх ертөнц"} />
            </label>
            <label className="vd-f"><span>Товч агуулга</span>
              <textarea name="message" className="vd-in" rows={5} value={v.message} onChange={set("message")} required minLength={40} maxLength={3000}
                placeholder={s.key === "visual" ? "Ямар бүтээл, хэдэн зураг, хаана хэзээ авсан, ямар техникээр хийсэн зэргийг бичнэ үү" : "Юуны тухай, гол санаа юу вэ, хэдэн үг орчим, ямар эх сурвалжид тулгуурлах зэргийг бичнэ үү"} />
              <small className="mj-count">{v.message.length} / 3000</small>
            </label>
            <label className="vd-f"><span>Google Doc холбоос</span>
              <input name="link" type="url" className="vd-in" value={v.link} onChange={set("link")} required maxLength={400} placeholder="https://docs.google.com/document/d/..." />
              <small className="mj-hint">Та бичвэрийнхээ засах (edit) эрхтэй Google Doc холбоосыг тавина уу. Doc-доо бичвэрийн гарчиг, бичээчийн мэдээлэл (нэр, мэргэжил, хөрөг зураг), тохирох зургуудыг давхар хавсаргаарай.</small>
            </label>
            <div className="vd-opts">
              <label><span>Нэр</span><input value={me.name} readOnly className="vd-in mz-ro" /><input type="hidden" name="name" value={me.name} /></label>
              <label><span>Мэргэжил, ажил</span><input className="vd-in" name="job" value={v.job} onChange={set("job")} required minLength={2} maxLength={120} placeholder="Жишээ: Ph.D, физикч / 11-р ангийн сурагч" /></label>
            </div>
            <div className="vd-opts">
              <label><span>Байгууллага, сургууль <em>заавал биш</em></span><input className="vd-in" name="org" value={v.org} onChange={set("org")} maxLength={120} placeholder="Жишээ: ШУА-ийн Физик, технологийн хүрээлэн" /></label>
            </div>
            <div className="vd-opts">
              <label><span>Утас</span><input className="vd-in" name="phone" value={v.phone} onChange={set("phone")} inputMode="tel" required maxLength={14} placeholder="99112233" /></label>
              <label><span>Имэйл <em>заавал биш</em></span><input className="vd-in" name="email" type="email" value={v.email} onChange={set("email")} maxLength={120} placeholder="name@example.com" /></label>
            </div>
            <label className="mj-agree">
              <input type="checkbox" name="agree" checked={v.agree} onChange={set("agree")} required />
              <span>Бүтээл миний өөрийнх бөгөөд сэтгүүлийн бичих дүрмийг уншиж, редакц засварлахыг зөвшөөрч байна.</span>
            </label>
            <div className="mj-foot">
              <button type="button" className="mz-btn ghost" onClick={() => setOpen(false)}>Болих</button>
              <button type="submit" className="mz-btn" disabled={pending}>{pending ? <span className="spk-btn"><Spark mono size={16} />Илгээж байна…</span> : "Санал илгээх"}</button>
            </div>
            <p className="mj-fine">Редакц саналыг тань үзээд утас эсвэл имэйлээр холбогдоно. Хариуг мэдэгдлээр болон <Link href="/magazine/request#mine">«Миний хүсэлтүүд»</Link> хэсгээс харна.</p>
          </>
        )}
      </form>
    </>
  );

  const thanks = done && (
    <div className="mj-done">
      <Spark size={56} />
      <h2 id="mj-h">Баярлалаа!</h2>
      <p>«{done.section}» буланд оролцох саналыг тань редакц хүлээн авлаа. Удахгүй тантай холбогдоно.</p>
      <p className="mj-fine">Таны оруулах хувь нэмэр шинжлэх ухааныг илүү олон хүнд хүргэх нэг алхам болно.</p>
      <div className="mj-foot">
        <Link href="/magazine/request#mine" className="mz-btn ghost">Миний хүсэлтүүд</Link>
        <button type="button" className="mz-btn" onClick={() => setOpen(false)}>Хаах</button>
      </div>
    </div>
  );

  const modal = open && (
    <div className="tm-overlay" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="tm-modal mj-modal" role="dialog" aria-modal="true" aria-labelledby="mj-h">
        <button type="button" className="mj-x" onClick={() => setOpen(false)} aria-label="Хаах">×</button>
        {thanks || detail || intro}
      </div>
    </div>
  );

  return (
    <>
      <button type="button" className={className} onClick={show}>{label}</button>
      {mounted && modal && createPortal(modal, document.body)}
    </>
  );
}

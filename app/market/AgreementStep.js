import Link from "next/link";
import { loadSettings } from "@/lib/settings";
import { companyReady, companyMissing } from "@/lib/company";
import { ensureAgreement, getAgreement } from "@/lib/merchant-agreement";
import OrgStart from "../merchant/OrgStart";
import MerchantForm from "../merchant/MerchantForm";
import AgreementDoc from "../merchant/agreement/AgreementDoc";
import SignPanel from "../merchant/agreement/SignPanel";
import { SITE_WITH } from "@/lib/brand";

// «Редакц руу илгээх»-ийн өмнөх сүүлийн алхам: мерчантын мэдээлэл, гэрээ баталгаажуулалт
export default async function AgreementStep({ m, stage, next, sup = false, org = null }) {
  let body = null;
  if (stage === "none") {
    body = (
      <section className="pf-card">
        <h2>Мерчантын гэрээ</h2>
        <p className="mc-note">Маркетад борлуулахын тулд {SITE_WITH} зуучлалын гэрээ байгуулна. Шимтгэл 4%. <Link href="/merchant/agreement/draft" className="mc-link">Гэрээний төслийг унших</Link></p>
        <OrgStart org={org} next={next} />
      </section>
    );
  } else if (stage === "form" && m.type !== "business") {
    body = (
      <section className="pf-card">
        <h2>Мерчантын гэрээ</h2>
        <p className="mc-note">Одоогоор мерчантаар зөвхөн байгууллага бүртгүүлнэ. Хувь хүний бүртгэлээ байгууллагаар дахин эхлүүлнэ үү.</p>
        <OrgStart org={org} next={next} />
      </section>
    );
  } else if (stage === "form") {
    body = (
      <>
        <section className="pf-card mk-stephead">
          <h2>Мерчантын гэрээ, талуудын мэдээлэл</h2>
          <p className="mc-note">Гэрээнд таны мэдээлэл ингэж орно. <Link href="/merchant/agreement/draft" className="mc-link">Гэрээний төслийг унших</Link> {m.review_note ? <b>Засвар: {m.review_note}</b> : null}</p>
        </section>
        <MerchantForm m={m} next={next} />
      </>
    );
  } else if (stage === "sign") {
    const s = await loadSettings();
    const a = companyReady(s.company) ? await ensureAgreement(m, s.company) : null;
    const full = a ? await getAgreement(a.id) : null;
    body = full && full.status === "pending_merchant" ? (
      <>
        <section className="pf-card mk-stephead">
          <h2>Мерчантын гэрээ</h2>
          <p className="mc-note">Гэрээг уншаад баталгаажуулна уу. <Link href="/merchant/agreement" className="mc-link" target="_blank">Тусдаа нээх, хэвлэх</Link></p>
        </section>
        <div className="mk-docbox"><AgreementDoc a={full} /></div>
        <SignPanel aid={full.id} hash={full.content_hash} next={next} title={null} />
      </>
    ) : (
      <section className="pf-card"><h2>Мерчантын гэрээ</h2><p className="mc-note"><Waiting m={m} company={s.company} sup={sup} /> <Link href="/merchant/agreement/draft" className="mc-link">Гэрээний төслийг унших</Link></p></section>
    );
  } else if (stage === "ready") {
    const done = m.agreement || m.agreementOpen;
    body = (
      <section className="pf-card mk-ready">
        <span className="mk-check" aria-hidden="true">✓</span>
        <div><b>Мерчантын гэрээ баталгаажсан</b><small>{done?.number}{m.agreement ? ", хүчинтэй" : ", платформ баталгаажуулж байна"}</small></div>
        <span className="pf-grow" />
        <button className="mc-btn" form="product-form" name="intent" value="submit">Редакц руу илгээх</button>
      </section>
    );
  } else {
    body = <section className="pf-card"><h2>Мерчантын гэрээ</h2><p className="mc-note">Таны борлуулах эрх түдгэлзсэн байна. <Link href="/merchant" className="mc-link">Дэлгэрэнгүй</Link></p></section>;
  }
  return <div id="agreement" className="mc-col mk-agreement">{body}</div>;
}

// Гэрээ яагаад хараахан бэлэн биш байгааг тодорхой хэлнэ (өмнө нь үргэлж «бэлтгэгдэж байна» гэдэг байсан)
export function Waiting({ m, company, sup }) {
  if (!["approved", "pending_review"].includes(m.status)) return <>Мерчантын бүртгэлээ илгээсний дараа гэрээ байгуулна. <Link href="/merchant" className="mc-link">Мерчантын бүртгэл</Link></>;
  if (!(m.bank || m.pendingBank)) return <>Гэрээнд банкны данс шаардлагатай. <Link href="/merchant#bank" className="mc-link">Данс нэмэх</Link></>;
  if (!companyReady(company)) {
    return sup
      ? <>Гэрээ үүсгэхэд платформын компанийн мэдээлэл дутуу: {companyMissing(company).join(", ")}. <Link href="/admin/products?st=merchants#company" className="mc-link">Бөглөх</Link></>
      : <>Платформын талын мэдээллийг бүрдүүлж байна. Гэрээ бэлэн болмогц мэдэгдэнэ.</>;
  }
  return <>Гэрээ бэлтгэгдэж байна. Бэлэн болмогц мэдэгдэнэ.</>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { getCheckout, syncCheckout } from "@/lib/magazine";
import { ORDER_STATUS, MEMBER_DISCOUNT, ORDER_SPARK, PREORDER_NOTE } from "@/lib/magazine-shared";
import { fmtMnt, walletBalance } from "@/lib/money";
import { payWithWallet } from "../../actions";
import { shipLabel } from "@/lib/ubcab";
import QpayBox from "../../../components/QpayBox";
import Shell from "../../../components/Shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сэтгүүлийн төлбөр | Science Spark", robots: { index: false } };

// Сэтгүүлийн шууд (QPay) төлбөр. Төлөгдсөний дараа энэ хуудас захиалгын явцыг харуулна:
// бүртгэлгүй зочин энэ холбоосоор л захиалгаа хянана.
export default async function MagazinePay({ params, searchParams }) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  await ensureSchema();
  let c = await getCheckout(String(code));
  if (!c) notFound();
  // Callback хоцорсон бол хуудас нээхэд шалгана
  if (c.status === "pending" && (await syncCheckout(c, 3000)) === "paid") c = await getCheckout(c.code);
  const d = c.data || {};
  const paid = c.status === "paid";
  const guest = !c.user_id;
  const os = c.order_status ? ORDER_STATUS[c.order_status] : null;
  const pct = Math.round(MEMBER_DISCOUNT * 100);
  const mine = user && c.user_id === user.id;
  const wallet = mine && c.status === "pending" ? Number(await walletBalance(user.id)) : 0;

  return (
    <Shell user={user} active="/magazine" header="nav">
      <div className="ss-card och san">
        <h1>{paid ? "Баярлалаа! 💚" : c.status === "cancelled" ? "Нэхэмжлэх хүчингүй" : "Төлбөрөө төлнө үү"}</h1>
        {sp.error && <p className="adm-flash bad">{sp.error}</p>}
        <p className="och-sub">
          {paid
            ? d.pre
              ? `Төлбөр орж, урьдчилсан захиалга тань бүртгэгдлээ. ${PREORDER_NOTE}`
              : "Төлбөр орж, захиалга тань хүргэлтэд бүртгэгдлээ. Шинжлэх ухааны сэтгүүлийг дэмжсэнд баярлалаа."
            : c.status === "cancelled"
              ? "Энэ нэхэмжлэх үүсээгүй эсвэл цуцлагдсан байна. Дахин захиална уу."
              : d.pre
                ? `Энэ дугаар одоогоор дууссан тул урьдчилсан захиалга болно. ${PREORDER_NOTE}`
                : "Төлбөр ормогц захиалга тэр дор нь баталгаажиж UBCab Express-ийн хүргэлтэд бүртгэгдэнэ."}
        </p>
        {c.status === "pending" && (
          <p className="mz-total"><span>{d.qty} × {fmtMnt(d.unit)}{d.fee > 0 ? ` + UBCab Express хүргэлт ${fmtMnt(d.fee)}` : ""}</span><b>{fmtMnt(c.amount)}</b></p>
        )}
        {c.status === "pending" && c.qpay && <QpayBox code={c.code} qpay={c.qpay} statusUrl="/api/magazine/checkout" />}
        {c.status === "pending" && mine && (
          wallet >= c.amount ? (
            <form action={payWithWallet} className="san-cta">
              <input type="hidden" name="code" value={c.code} />
              <button className="mz-btn">{fmtMnt(c.amount)} хэтэвчнээс төлөх</button>
              <small className="mz-fine">Хэтэвчинд: {fmtMnt(wallet)}</small>
            </form>
          ) : !c.qpay && <Link href="/wallet?topup=1" className="mz-btn">Хэтэвч цэнэглэх, {fmtMnt(c.amount - wallet)} дутуу</Link>
        )}
        <div className="san-pay">
          <div><small>Захиалга</small><b>{d.issueIds?.length > 1 ? `${d.issueIds.length} дугаар багц` : `№${c.number} ${c.title}`}, {d.qty} хувь</b></div>
          <div><small>Дүн</small><b>{fmtMnt(c.amount)}</b></div>
          {d.giftTo && <div><small>Бэлэг</small><b>🎁 {d.giftTo}</b></div>}
          <div><small>Хүлээн авагч</small><b>{d.wishId ? `Хүсэлтэд бүртгэсэн хаягаар, ${d.city}` : `${[d.lastName, d.name].filter(Boolean).join(" ")}, ${d.city}`}</b></div>
          <div className="san-code"><small>Захиалгын код</small><b>{c.code}</b></div>
          {paid && <div><small>Төлөв</small><b>{os ? os[0] : "Төлсөн"}{(c.order_status === "sent" || c.order_status === "failed") && c.ship_status ? `, ${shipLabel(c.ship_status, c.ship_desc)}` : ""}</b></div>}
          {paid && c.order_status === "sent" && (c.driver?.name || c.driver?.phone) && (
            <div><small>Хүргэгч</small><b>{c.driver.name}{c.driver.phone ? <>, <a href={`tel:${c.driver.phone}`}>{c.driver.phone}</a></> : null}</b></div>
          )}
          {paid && c.staff_note && <div><small>Редакц</small><b>{c.staff_note}</b></div>}
        </div>
        {guest && (
          <p className="och-note info">
            Энэ хуудасны холбоосыг хадгалаарай: захиалгынхаа явцыг эндээс харна. UBCab Express-ийн хүргэгч {d.phone}{d.phone2 ? ` эсвэл ${d.phone2}` : ""} дугаар руу залгаж хүргэнэ.{d.buyerEmail ? ` Захиалгын явцыг ${d.buyerEmail} хаяг руу имэйлээр мэдэгдэнэ.` : ""}
          </p>
        )}
        {guest && !user && (
          <p className="och-note">
            Дараагийн удаа бүртгүүлээд захиалбал {pct}% хөнгөлөлттэй, хүргэгдмэгц +{ORDER_SPARK} оч авч, буцаалт хэтэвчинд тань шууд орно. <Link href="/login">Бүртгүүлэх</Link>
          </p>
        )}
        <div className="san-cta">
          {paid && !guest ? <Link href="/magazine/mine#orders" className="ss-pill">Миний захиалгууд</Link> : <Link href="/" className="ss-pill">Нүүр хуудас</Link>}
          {c.status === "pending" && <Link href={d.giftTo ? `/market/gift?i=${d.issueIds?.length > 1 ? "b" : c.issue_id}${d.wishId ? `&w=${d.wishId}` : ""}#order` : `/magazine/${c.issue_id}/order`} className="ss-pill ghost">{d.giftTo ? "Бэлгээ засах" : "Захиалгаа засах"}</Link>}
        </div>
      </div>
    </Shell>
  );
}

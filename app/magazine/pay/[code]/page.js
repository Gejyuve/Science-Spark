import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { getCheckout, syncCheckout } from "@/lib/magazine";
import { ORDER_STATUS, MEMBER_DISCOUNT, ORDER_SPARK } from "@/lib/magazine-shared";
import { fmtMnt } from "@/lib/money";
import { shipLabel } from "@/lib/ubcab";
import QpayBox from "../../../components/QpayBox";
import Shell from "../../../components/Shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сэтгүүлийн төлбөр · Science Spark", robots: { index: false } };

// Сэтгүүлийн шууд (QPay) төлбөр. Төлөгдсөний дараа энэ хуудас захиалгын явцыг харуулна:
// бүртгэлгүй зочин энэ холбоосоор л захиалгаа хянана.
export default async function MagazinePay({ params }) {
  const { code } = await params;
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

  return (
    <Shell user={user} active="/magazine" header="nav">
      <div className="ss-card och san">
        <h1>{paid ? "Баярлалаа! 💚" : c.status === "cancelled" ? "Нэхэмжлэх хүчингүй" : "QPay-ээр төлнө үү"}</h1>
        <p className="och-sub">
          {paid
            ? "Төлбөр орж, захиалга тань хүргэлтэд бүртгэгдлээ. Шинжлэх ухааны сэтгүүлийг дэмжсэнд баярлалаа."
            : c.status === "cancelled"
              ? "Энэ нэхэмжлэх үүсээгүй эсвэл цуцлагдсан байна. Дахин захиална уу."
              : "Төлбөр ормогц захиалга тэр дор нь баталгаажиж UBCab-ийн хүргэлтэд бүртгэгдэнэ."}
        </p>
        {c.status === "pending" && c.qpay && <QpayBox code={c.code} qpay={c.qpay} statusUrl="/api/magazine/checkout" />}
        <div className="san-pay">
          <div><small>Захиалга</small><b>№{c.number} {c.title} · {d.qty} хувь</b></div>
          <div><small>Дүн</small><b>{fmtMnt(c.amount)}</b></div>
          <div><small>Хүлээн авагч</small><b>{[d.lastName, d.name].filter(Boolean).join(" ")} · {d.city}</b></div>
          <div className="san-code"><small>Захиалгын код</small><b>{c.code}</b></div>
          {paid && <div><small>Төлөв</small><b>{os ? os[0] : "Төлсөн"}{c.order_status === "sent" && c.ship_status ? ` · ${shipLabel(c.ship_status, c.ship_desc)}` : ""}</b></div>}
          {paid && c.order_status === "sent" && (c.driver?.name || c.driver?.phone) && (
            <div><small>Хүргэгч</small><b>{c.driver.name}{c.driver.phone ? <> · <a href={`tel:${c.driver.phone}`}>{c.driver.phone}</a></> : null}</b></div>
          )}
          {paid && c.staff_note && <div><small>Редакц</small><b>{c.staff_note}</b></div>}
        </div>
        {guest && (
          <p className="och-note info">
            Энэ хуудасны холбоосыг хадгалаарай: захиалгынхаа явцыг эндээс харна. UBCab-ийн хүргэгч {d.phone} дугаар руу залгаж хүргэнэ.
          </p>
        )}
        {guest && !user && (
          <p className="och-note">
            Дараагийн удаа бүртгүүлээд захиалбал {pct}% хөнгөлөлттэй, хүргэгдмэгц +{ORDER_SPARK} оч авч, буцаалт хэтэвчинд тань шууд орно. <Link href="/login">Бүртгүүлэх</Link>
          </p>
        )}
        <div className="san-cta">
          {paid && !guest ? <Link href="/magazine/mine#orders" className="ss-pill">Миний захиалгууд</Link> : <Link href="/" className="ss-pill">Нүүр хуудас</Link>}
          {c.status === "pending" && <Link href={`/magazine/${c.issue_id}/order`} className="ss-pill ghost">Захиалгаа засах</Link>}
        </div>
      </div>
    </Shell>
  );
}

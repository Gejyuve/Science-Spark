import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { getRedelivery, syncRedelivery } from "@/lib/redeliver";
import { ORDER_STATUS } from "@/lib/magazine-shared";
import { fmtMnt } from "@/lib/money";
import { shipLabel } from "@/lib/ubcab";
import QpayBox from "../../../components/QpayBox";
import Shell from "../../../components/Shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Дахин хүргэлтийн төлбөр · Science Spark", robots: { index: false } };

// Хүргэж чадаагүй сэтгүүлийг дахин хүргүүлэх төлбөр. Холбоосыг и-мэйл, SMS-ээр явуулна; нэвтрэхгүйгээр төлнө.
export default async function Redeliver({ params }) {
  const { code } = await params;
  const user = await getUser();
  await ensureSchema();
  let r = await getRedelivery(String(code));
  if (!r) notFound();
  if (r.status === "pending" && (await syncRedelivery(r, 3000)) === "paid") r = await getRedelivery(r.code);
  const paid = r.status === "paid";
  const os = ORDER_STATUS[r.order_status];
  const item = r.issue_ids?.length > 1 ? `${r.issue_ids.length} дугаар багц` : `№${r.number} ${r.title}`;

  return (
    <Shell user={user} active="/magazine" header="nav">
      <div className="ss-card och san">
        <h1>{paid ? "Баярлалаа! 🚚" : r.status === "cancelled" ? "Холбоос хүчингүй" : "Дахин хүргүүлэх төлбөр"}</h1>
        <p className="och-sub">
          {paid
            ? "Төлбөр орлоо. Сэтгүүлийг тань UBCab-ийн хүргэлтэд дахин бүртгэлээ. Хүргэгч тантай утсаар холбогдоно."
            : r.status === "cancelled"
              ? "Энэ холбоос хүчингүй болсон байна. Редакцаас ирсэн хамгийн сүүлийн холбоосыг ашиглана уу."
              : "UBCab сэтгүүлийг тань хүргэж чадсангүй. Дахин хүргүүлэх бол хүргэлтийн төлбөрийг төлнө үү. Төлбөр ормогц дахин хүргэлтэд гаргана."}
        </p>
        {r.status === "pending" && <p className="mz-total"><span>UBCab дахин хүргэлт</span><b>{fmtMnt(r.amount)}</b></p>}
        {r.status === "pending" && r.qpay && <QpayBox code={r.code} qpay={r.qpay} statusUrl="/api/magazine/redeliver" />}
        <div className="san-pay">
          <div><small>Захиалга</small><b>№{r.order_id} · {item} · {r.qty} хувь</b></div>
          <div><small>Хүлээн авагч</small><b>{[r.last_name, r.name].filter(Boolean).join(" ")} · {r.city}</b></div>
          <div><small>Дүн</small><b>{fmtMnt(r.amount)}</b></div>
          <div className="san-code"><small>Төлбөрийн код</small><b>{r.code}</b></div>
          {paid && <div><small>Төлөв</small><b>{os ? os[0] : "Төлсөн"}{r.ship_status ? ` · ${shipLabel(r.ship_status, r.ship_desc)}` : ""}{r.courier_ref ? ` · ${r.courier_ref}` : ""}</b></div>}
        </div>
        <p className="och-note info">Хаяг, утсаа өөрчлөх шаардлагатай бол төлөхөөсөө өмнө редакцтай холбогдоно уу.</p>
        <div className="san-cta">
          {user && user.id === r.user_id ? <Link href="/magazine/mine#orders" className="ss-pill">Миний захиалгууд</Link> : <Link href="/" className="ss-pill">Нүүр хуудас</Link>}
          <Link href="/help" className="ss-pill ghost">Редакцтай холбогдох</Link>
        </div>
      </div>
    </Shell>
  );
}

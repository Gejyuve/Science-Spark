import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { fmtMnt, walletBalance } from "@/lib/money";
import { fmtEventRange } from "@/lib/events";
import { getCheckout, syncCheckout } from "@/lib/tickets";
import { HOLD_MIN, prettyCode } from "@/lib/tickets-shared";
import { seatLabel } from "@/lib/seatmap-shared";
import { payTicketWallet } from "../../actions";
import QpayBox from "../../../components/QpayBox";
import Shell from "../../../components/Shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Тасалбарын төлбөр · Science Spark", robots: { index: false } };

// Тасалбарын төлбөр: QPay QR эсвэл хэтэвч. Төлөгдмөгц энэ хуудас тасалбаруудыг харуулна.
export default async function TicketPay({ params, searchParams }) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  let c = await getCheckout(String(code));
  if (!c || c.user_id !== user.id) notFound();
  if (c.status === "pending" && (await syncCheckout(c, 3000)) === "paid") c = await getCheckout(c.code);
  const paid = c.status === "paid";
  const wallet = c.status === "pending" ? Number(await walletBalance(user.id)) : 0;
  const tickets = paid ? await sql`SELECT code, status, seat FROM tickets WHERE checkout_id = ${c.id} ORDER BY id` : [];
  const expired = c.status === "pending" && Date.now() - new Date(c.created_at).getTime() > HOLD_MIN * 60000;

  return (
    <Shell user={user} active="/events" header="nav">
      <div className="ss-card och san tk-pay">
        <h1>{paid ? "Баярлалаа! 🎟️" : c.status === "cancelled" ? "Төлбөр хүчингүй" : "Төлбөрөө төлнө үү"}</h1>
        {sp.error && <p className="adm-flash bad">{sp.error}</p>}
        <p className="och-sub">
          {paid
            ? "Төлбөр орж, тасалбар тань баталгаажлаа. Орохдоо тасалбарын QR кодыг үзүүлнэ."
            : c.status === "cancelled"
              ? "Энэ төлбөр цуцлагдсан байна. Эвентийн хуудаснаас дахин авна уу."
              : expired
                ? "Тасалбарыг түр барьсан хугацаа дууссан ч төлбөр орвол тасалбар тань үүснэ."
                : `Тасалбарыг ${HOLD_MIN} минут танд барьж байна. Төлбөр ормогц тасалбар тань үүснэ.`}
        </p>
        {c.status === "pending" && (
          <p className="mz-total"><span>{c.seats ? `${c.qty} суудал` : `${c.type_name} · ${c.qty} × ${fmtMnt(c.price)}`}</span><b>{fmtMnt(c.amount)}</b></p>
        )}
        {c.status === "pending" && c.qpay && <QpayBox code={c.code} qpay={c.qpay} statusUrl="/api/tickets/checkout" />}
        {c.status === "pending" && (
          wallet >= c.amount ? (
            <form action={payTicketWallet} className="san-cta">
              <input type="hidden" name="code" value={c.code} />
              <button className="mz-btn">{fmtMnt(c.amount)} хэтэвчнээс төлөх</button>
              <small className="mz-fine">Хэтэвчинд: {fmtMnt(wallet)}</small>
            </form>
          ) : !c.qpay && <Link href="/wallet?topup=1" className="mz-btn">Хэтэвч цэнэглэх · {fmtMnt(c.amount - wallet)} дутуу</Link>
        )}
        <div className="san-pay">
          <div><small>Эвент</small><b><Link href={`/post/${c.post_id}`}>{c.title}</Link></b></div>
          <div><small>Огноо</small><b>{fmtEventRange(c.meta || {})}</b></div>
          <div><small>Тасалбар</small><b>{c.seats ? `${c.qty} суудал` : `${c.type_name} · ${c.qty} ширхэг`}</b></div>
          {c.seats && <div><small>Суудал</small><b>{c.seats.map((x) => x.seat.replace("-", "·")).join(", ")}</b></div>}
          <div><small>Дүн</small><b>{fmtMnt(c.amount)}</b></div>
          <div className="san-code"><small>Төлбөрийн код</small><b>{c.code}</b></div>
        </div>
        {tickets.length > 0 && (
          <div className="tk-paid">
            {tickets.map((t) => <Link key={t.code} href={`/t/${t.code}`} className="tk-chip">🎟️ {t.seat ? `${seatLabel(t.seat)} · ` : ""}{prettyCode(t.code)}</Link>)}
          </div>
        )}
        <div className="san-cta">
          {paid ? <Link href="/tickets" className="ss-pill">Миний тасалбар</Link> : <Link href={c.seats ? `/post/${c.post_id}/seats` : `/post/${c.post_id}#tickets`} className="ss-pill ghost">{c.seats ? "Суудлаа солих" : "Эвент рүү буцах"}</Link>}
        </div>
      </div>
    </Shell>
  );
}

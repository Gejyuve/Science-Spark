import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser, displayName } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { canSeeMagazine, getIssue, directPayOn } from "@/lib/magazine";
import { MAX_ORDER_QTY, UB_DISTRICTS, MEMBER_DISCOUNT, ORDER_SPARK, unitPrice } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import { walletBalance, fmtMnt } from "@/lib/money";
import { loadSettings } from "@/lib/settings";
import Shell from "../../../components/Shell";
import { IssueMock } from "../../Bits";
import OrderForm from "./OrderForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Биет хувь захиалах · Сэтгүүл · Science Spark" };

// Биет хувь захиалах: тоо ширхэг, хүлээн авагч, хаяг. Гишүүн хэтэвчнээс эсвэл QPay-ээр, зочин зөвхөн QPay-ээр төлнө.
export default async function OrderPage({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  if (!canSeeMagazine(user)) notFound();
  await ensureSchema();
  const issue = await getIssue(id, user);
  if (!issue || issue.status !== "published" || !issue.print_price) notFound();
  // Өмнөх захиалгын хаягийг дахин бөглөнө
  const [[prev], wallet, s] = await Promise.all([
    user ? sql`SELECT name, last_name, phone, city, district, khoroo, address, lat, lng FROM magazine_orders WHERE user_id = ${user.id} ORDER BY id DESC LIMIT 1` : [null],
    user ? walletBalance(user.id) : 0,
    loadSettings(),
  ]);
  const unit = unitPrice(issue, !!user);
  const pct = Math.round(MEMBER_DISCOUNT * 100);
  return (
    <Shell user={user} active="/magazine" header={false}>
      <div className="mz-page">
        <section className="ss-card mz-head small">
          <IssueMock issue={issue} />
          <div className="mz-info">
            <Link href={`/magazine/${issue.id}`} className="mz-crumb">№{issue.number} дугаар</Link>
            <h1>Биет хувь захиалах</h1>
            <p className="mz-meta">{issue.title} · нэг хувь {user ? <><s>{fmtMnt(issue.print_price)}</s> {fmtMnt(unit)}</> : fmtMnt(issue.print_price)} · UBCab хүргэлт</p>
          </div>
        </section>
        {sp.error && <p className="adm-flash bad">{sp.error}</p>}
        {!user && (
          <section className="ss-card mz-perks">
            <b>Бүртгүүлээд захиалбал</b>
            <ul>
              <li>Энэ дугаарыг {pct}% хөнгөлөлттэй: {fmtMnt(unitPrice(issue, true))}</li>
              <li>Дараагийн дугааруудыг ч {pct}% хөнгөлөлттэй</li>
              <li>Сэтгүүл хүргэгдмэгц +{ORDER_SPARK} оч</li>
              <li>Цуцлагдвал мөнгө тань хэтэвчинд шууд буцна</li>
            </ul>
            <Link href="/login" className="mz-btn ghost">Нэвтрэх, бүртгүүлэх</Link>
          </section>
        )}
        <OrderForm
          issueId={issue.id}
          price={unit}
          member={!!user}
          qpay={directPayOn()}
          tariff={s.ubcab || {}}
          oldFee={issue.delivery_fee}
          wallet={wallet}
          maxQty={MAX_ORDER_QTY}
          cities={MN_CITIES}
          districts={UB_DISTRICTS}
          init={prev || (user ? { name: user.first_name || displayName(user), last_name: user.surname || "", city: "Улаанбаатар" } : { city: "Улаанбаатар" })}
        />
      </div>
    </Shell>
  );
}

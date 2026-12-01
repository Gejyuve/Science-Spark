import Link from "next/link";
import { displayName } from "@/lib/auth";
import { sql } from "@/lib/db";
import { directPayOn } from "@/lib/magazine";
import { MAX_ORDER_QTY, UB_DISTRICTS, MEMBER_DISCOUNT, ORDER_SPARK, unitPrice } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import { walletBalance, fmtMnt } from "@/lib/money";
import { loadSettings } from "@/lib/settings";
import OrderForm from "./[id]/order/OrderForm";

// Сэтгүүлийн биет хувь захиалах хэсэг (маркетын бүтээгдэхүүний хуудсанд): зочинд гишүүний давуу тал, хаяг, төлбөр.
// back: алдаа гарвал буцах хуудас
export default async function OrderSection({ user, issue, back, error }) {
  const [[prev], wallet, s] = await Promise.all([
    user ? sql`SELECT name, last_name, phone, city, district, khoroo, address, lat, lng FROM magazine_orders WHERE user_id = ${user.id} ORDER BY id DESC LIMIT 1` : [null],
    user ? walletBalance(user.id) : 0,
    loadSettings(),
  ]);
  const pct = Math.round(MEMBER_DISCOUNT * 100);
  return (
    <section className="mz-order-sec" id="order">
      {error && <p className="adm-flash bad">{error}</p>}
      {!user && (
        <div className="mz-perks">
          <b>Бүртгүүлээд захиалбал</b>
          <ul>
            <li>Энэ дугаарыг {pct}% хөнгөлөлттэй: {fmtMnt(unitPrice(issue, true))}</li>
            <li>Дараагийн дугааруудыг ч {pct}% хөнгөлөлттэй</li>
            <li>Сэтгүүл хүргэгдмэгц +{ORDER_SPARK} оч</li>
            <li>Цуцлагдвал мөнгө тань хэтэвчинд шууд буцна</li>
          </ul>
          <Link href="/login" className="mz-btn">Бүртгүүлэх</Link>
        </div>
      )}
      <OrderForm
        issueId={issue.id}
        back={back}
        readHref={issue.pages > 0 ? `/magazine/${issue.id}#read` : null}
        price={unitPrice(issue, !!user)}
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
    </section>
  );
}

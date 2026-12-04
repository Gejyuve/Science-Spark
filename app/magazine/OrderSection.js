import { displayName } from "@/lib/auth";
import { withCoords } from "@/lib/pickup";
import { sql } from "@/lib/db";
import { directPayOn } from "@/lib/magazine";
import { MAX_ORDER_QTY, UB_DISTRICTS, MEMBER_DISCOUNT, ORDER_SPARK, unitPrice, memberPrice } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import { walletBalance, fmtMnt } from "@/lib/money";
import { loadSettings } from "@/lib/settings";
import OrderForm from "./[id]/order/OrderForm";
import { joinTheme } from "@/lib/magazine";

// Сэтгүүлийн биет хувь захиалах хэсэг (маркетын бүтээгдэхүүний хуудсанд): зочинд гишүүний давуу тал, хаяг, төлбөр.
// back: алдаа гарвал буцах хуудас. bundle: { id, price, issueIds } бол багцаар (issue = эхний дугаар)
export default async function OrderSection({ user, issue, back, error, pre = false, bundle = null }) {
  const [[prev], wallet, s, theme] = await Promise.all([
    user ? sql`SELECT name, last_name, phone, phone2, city, district, khoroo, address, lat, lng FROM magazine_orders WHERE user_id = ${user.id} ORDER BY id DESC LIMIT 1` : [null],
    user ? walletBalance(user.id) : 0,
    loadSettings(),
    joinTheme(),
  ]);
  const pct = Math.round(MEMBER_DISCOUNT * 100);
  return (
    <section className="mz-order-sec" id="order">
      {error && <p className="adm-flash bad">{error}</p>}
      <OrderForm
        issueId={issue.id}
        pre={pre}
        bundle={bundle?.id || null}
        units={bundle ? bundle.issueIds.length : 1}
        back={back}
        readHref={!bundle && issue.pages > 0 ? `/magazine/${issue.id}#read` : null}
        points={withCoords(s.pickupPoints || [])}
        join={{ theme, me: user ? { name: displayName(user), email: user.email || "", phone: prev?.phone || "" } : null }}
        perks={user ? null : { pct, member: bundle ? memberPrice(bundle.price, true) : unitPrice(issue, true), spark: ORDER_SPARK }}
        price={bundle ? memberPrice(bundle.price, !!user) : unitPrice(issue, !!user)}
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

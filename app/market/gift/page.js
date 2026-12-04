import Link from "next/link";
import { getUser } from "@/lib/auth";
import { ensureSchema, sql } from "@/lib/db";
import { listIssues, directPayOn, giftBundle } from "@/lib/magazine";
import { MAX_ORDER_QTY, UB_DISTRICTS, MEMBER_DISCOUNT, unitPrice } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import { loadSettings } from "@/lib/settings";
import Shell from "../../components/Shell";
import { Avatar } from "../../components/Bits";
import { closeWish } from "./actions";
import GiftForm from "./GiftForm";
import GiftMap from "./GiftMap";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сэтгүүл бэлэглэх · Science Spark" };

// Хүргэгдсэн газрууд: бэлэг бол газрын нэр (~100 м), энгийн захиалга бол зөвхөн дүүрэг/аймаг (~1 км, хувийн хаяг ил гаргахгүй)
async function deliveredPoints() {
  const rows = await sql`
    SELECT o.issue_id, o.issue_ids, o.gift_to, o.city, o.district,
      CASE WHEN o.gift_to IS NOT NULL THEN round(o.lat::numeric, 3) ELSE round(o.lat::numeric, 2) END::float AS lat,
      CASE WHEN o.gift_to IS NOT NULL THEN round(o.lng::numeric, 3) ELSE round(o.lng::numeric, 2) END::float AS lng
    FROM magazine_orders o
    WHERE o.status = 'delivered' AND o.lat IS NOT NULL AND o.lng IS NOT NULL
    ORDER BY o.id DESC LIMIT 2000`;
  return rows.map((r) => ({ issue: r.issue_id, bundle: r.issue_ids?.length > 1 ? r.issue_ids.length : 0, lat: r.lat, lng: r.lng, gift: r.gift_to || null, place: r.gift_to ? null : [r.district, r.city].filter(Boolean).join(", ") }));
}

// Сэтгүүл бэлгэнд авахыг хүсэж буй газрууд (нээлттэй нь эхэнд, сүүлийн бэлэглэгдсэн нь араас). Хаяг, утас нийтэд гарахгүй.
async function wishList() {
  return sql`
    SELECT w.id, w.user_id, w.place, w.about, w.city, w.district, w.status, w.created_at,
      u.initial, u.first_name, u.avatar_id AS avatar
    FROM magazine_wishes w JOIN users u ON u.id = w.user_id
    WHERE w.status = 'open' OR (w.status = 'gifted' AND w.updated_at > now() - interval '90 days')
    ORDER BY (w.status = 'open') DESC, w.created_at DESC LIMIT 60`;
}

const whoOf = (w) => (w.first_name ? `${w.initial}.${w.first_name}` : "Гишүүн");

// Сэтгүүл бэлэглэх: дугаар сонгоод сургууль, номын сан зэрэг газарт бэлэглэнэ. Доор нь хүргэгдсэн бүх газрын газрын зураг.
const mapIssues0 = (all, id) => { const i = all.find((x) => x.id === id); return i ? { id: i.id, number: i.number, title: i.title, pages: i.pages, updated_at: i.updated_at } : null; };

export default async function GiftPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  await ensureSchema();
  const [all, points, s, b, wishes] = await Promise.all([listIssues(user), deliveredPoints(), loadSettings(), giftBundle(), wishList()]);
  const issues = all
    .filter((i) => i.status === "published" && i.print_price > 0)
    .sort((a, c) => a.number - c.number)
    .map((i) => ({ id: i.id, number: i.number, title: i.title, pages: i.pages, updated_at: i.updated_at, price: unitPrice(i, !!user), full: Number(i.print_price), fee: i.delivery_fee }));
  // 5 дахь сонголт: бүх дугаарын багц
  const bundle = b && {
    id: b.id, title: b.title, issueIds: b.issueIds, full: b.price,
    price: user ? Math.round(b.price * (1 - MEMBER_DISCOUNT)) : b.price,
    fee: all.find((i) => i.id === b.issueIds[0])?.delivery_fee || 0,
    covers: b.issueIds.map((id) => mapIssues0(all, id)),
  };
  const sel = wishes.find((w) => w.id === Number(sp.w) && w.status === "open");
  const wish = sel && sel.user_id !== user?.id ? { id: sel.id, place: sel.place, city: sel.city, district: sel.district, who: whoOf(sel) } : null;
  const staff = user && ["admin", "superadmin"].includes(user.role);
  const mapIssues = Object.fromEntries(all.map((i) => [i.id, { id: i.id, number: i.number, title: i.title, pages: i.pages, updated_at: i.updated_at }]));
  const gifts = points.filter((p) => p.gift).length;

  return (
    <Shell user={user} header="nav">
      <div className="mk-page mg-gift">
        {sp.ok && <p className="mc-flash ok">{sp.ok}</p>}
        <section className="pf-card mg-gift-map" id="map">
          <div className="mg-gift-map-head">
            <b>Сэтгүүл хүрсэн газрууд</b>
            <small>{points.length ? `${points.length} хүргэлт · ${gifts} бэлэг` : "Анхны бэлгийг та илгээгээрэй"}</small>
          </div>
          <GiftMap points={points} issues={mapIssues} />
        </section>

        <section className="pf-card mg-gift-head">
          <p>Сургууль, номын сан, клуб эсвэл дотны хүндээ «Гэж Юу Вэ?» сэтгүүл бэлэглээрэй. Дугаараа сонгоод хүлээн авах газрын мэдээллийг бөглөхөд UBCab Express хүргэж өгнө.</p>
          <p className="mg-gift-ok">✓ Хүргэгдсэн даруйд танд мэдэгдэнэ{user ? "" : " (бүртгэлгүй бол төлбөрийн хуудасны холбоосоор явцыг харна)"}.</p>
        </section>

        {issues.length === 0 ? (
          <section className="pf-card"><p className="mc-note">Бэлэглэх боломжтой дугаар одоохондоо алга. <Link href="/market" className="mc-link">Маркет руу буцах</Link></p></section>
        ) : (
          <section className="mz-order-sec" id="order">
            {sp.error && <p className="adm-flash bad">{sp.error}</p>}
            {wish && <p className="mg-wish-sel">🎁 «{wish.place}»-ийн хүсэлтэд бэлэглэж байна · <Link href="/market/gift#order" className="mc-link">Өөр газарт бэлэглэх</Link></p>}
            <GiftForm
              issues={issues}
              bundle={bundle}
              start={sp.i === "b" && bundle ? "b" : Number(sp.i) || issues[0].id}
              member={!!user}
              qpay={directPayOn()}
              tariff={s.ubcab || {}}
              maxQty={MAX_ORDER_QTY}
              cities={MN_CITIES}
              districts={UB_DISTRICTS}
              wish={wish}
            />
          </section>
        )}

        <section className="pf-card mg-wishes" id="wishes">
          <div className="mg-wishes-head">
            <b>Сэтгүүл бэлгэнд авахыг хүсэж буй газрууд</b>
            <Link href={user ? "/market/gift/wish" : "/login?next=/market/gift/wish"} className="mz-btn">Бэлгэнд авах хүсэлт бүртгүүлэх</Link>
          </div>
          {wishes.length === 0 ? (
            <p className="mc-note">Одоохондоо хүсэлт алга. Танай сургууль, номын санд сэтгүүл хэрэгтэй бол хүсэлтээ бүртгүүлээрэй.</p>
          ) : (
            <ul className="mg-wish-list">
              {wishes.map((w) => (
                <li key={w.id} id={`wish-${w.id}`} className={"mg-wish" + (w.status === "gifted" ? " done" : "")}>
                  <Link href={`/u/${w.user_id}`} className="mg-wish-who">
                    <Avatar user={{ id: w.user_id, first_name: w.first_name, avatar: w.avatar }} size={40} />
                    <span><b>{whoOf(w)}</b><small>{[w.district, w.city].filter(Boolean).join(", ")}</small></span>
                  </Link>
                  <div className="mg-wish-body">
                    <b>{w.place}</b>
                    {w.about && <p>{w.about}</p>}
                  </div>
                  <div className="mg-wish-act">
                    {w.status === "gifted" ? <em className="mc-pill ok">🎁 Бэлэглэгдсэн</em>
                      : w.user_id === user?.id ? <em className="mc-pill">Таны хүсэлт</em>
                      : <Link href={`/market/gift?w=${w.id}#order`} className="mz-btn ghost">Бэлэглэх</Link>}
                    {w.status === "open" && (w.user_id === user?.id || staff) && (
                      <form action={closeWish}><input type="hidden" name="wid" value={w.id} /><button className="mg-wish-x">{w.user_id === user?.id ? "Хүсэлтээ хаах" : "Нуух"}</button></form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Shell>
  );
}

import Link from "next/link";
import { getUser } from "@/lib/auth";
import { ensureSchema, sql } from "@/lib/db";
import { listIssues, directPayOn } from "@/lib/magazine";
import { MAX_ORDER_QTY, UB_DISTRICTS, unitPrice } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import { loadSettings } from "@/lib/settings";
import Shell from "../../components/Shell";
import GiftForm from "./GiftForm";
import GiftMap from "./GiftMap";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сэтгүүл бэлэглэх · Science Spark" };

// Хүргэгдсэн газрууд: бэлэг бол газрын нэр (~100 м), энгийн захиалга бол зөвхөн дүүрэг/аймаг (~1 км, хувийн хаяг ил гаргахгүй)
async function deliveredPoints() {
  const rows = await sql`
    SELECT o.issue_id, o.gift_to, o.city, o.district,
      CASE WHEN o.gift_to IS NOT NULL THEN round(o.lat::numeric, 3) ELSE round(o.lat::numeric, 2) END::float AS lat,
      CASE WHEN o.gift_to IS NOT NULL THEN round(o.lng::numeric, 3) ELSE round(o.lng::numeric, 2) END::float AS lng
    FROM magazine_orders o
    WHERE o.status = 'delivered' AND o.lat IS NOT NULL AND o.lng IS NOT NULL
    ORDER BY o.id DESC LIMIT 2000`;
  return rows.map((r) => ({ issue: r.issue_id, lat: r.lat, lng: r.lng, gift: r.gift_to || null, place: r.gift_to ? null : [r.district, r.city].filter(Boolean).join(", ") }));
}

// Сэтгүүл бэлэглэх: дугаар сонгоод сургууль, номын сан зэрэг газарт бэлэглэнэ. Доор нь хүргэгдсэн бүх газрын газрын зураг.
export default async function GiftPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  await ensureSchema();
  const [all, points, s] = await Promise.all([listIssues(user), deliveredPoints(), loadSettings()]);
  const issues = all
    .filter((i) => i.status === "published" && i.print_price > 0)
    .map((i) => ({ id: i.id, number: i.number, title: i.title, pages: i.pages, price: unitPrice(i, !!user), full: Number(i.print_price), fee: i.delivery_fee }));
  const mapIssues = Object.fromEntries(all.map((i) => [i.id, { id: i.id, number: i.number, title: i.title, pages: i.pages }]));
  const gifts = points.filter((p) => p.gift).length;

  return (
    <Shell user={user} header="nav">
      <div className="mk-page mg-gift">
        <section className="pf-card mg-gift-head">
          <h1>Сэтгүүл бэлэглэх 🎁</h1>
          <p>Сургууль, номын сан, клуб эсвэл дотны хүндээ «Гэж Юу Вэ?» сэтгүүл бэлэглээрэй. Дугаараа сонгоод хүлээн авах газрын мэдээллийг бөглөхөд UBCab хүргэж өгнө.</p>
          <p className="mg-gift-ok">✓ Хүргэгдсэн даруйд танд мэдэгдэнэ{user ? "" : " (бүртгэлгүй бол төлбөрийн хуудасны холбоосоор явцыг харна)"}.</p>
        </section>

        <section className="pf-card mg-gift-map" id="map">
          <div className="mg-gift-map-head">
            <b>Сэтгүүл хүрсэн газрууд</b>
            <small>{points.length ? `${points.length} хүргэлт · ${gifts} бэлэг` : "Анхны бэлгийг та илгээгээрэй"}</small>
          </div>
          <GiftMap points={points} issues={mapIssues} />
        </section>

        {issues.length === 0 ? (
          <section className="pf-card"><p className="mc-note">Бэлэглэх боломжтой дугаар одоохондоо алга. <Link href="/market" className="mc-link">Маркет руу буцах</Link></p></section>
        ) : (
          <section className="mz-order-sec" id="order">
            {sp.error && <p className="adm-flash bad">{sp.error}</p>}
            <GiftForm
              issues={issues}
              start={Number(sp.i) || issues[0].id}
              member={!!user}
              qpay={directPayOn()}
              tariff={s.ubcab || {}}
              maxQty={MAX_ORDER_QTY}
              cities={MN_CITIES}
              districts={UB_DISTRICTS}
            />
          </section>
        )}
      </div>
    </Shell>
  );
}

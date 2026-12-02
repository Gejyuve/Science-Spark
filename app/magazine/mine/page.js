import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { canSeeMagazine } from "@/lib/magazine";
import { ORDER_STATUS } from "@/lib/magazine-shared";
import { deliveryHours } from "@/lib/market-shared";
import { loadSettings } from "@/lib/settings";
import { fmtMnt } from "@/lib/money";
import Shell from "../../components/Shell";
import PageHero from "../../components/PageHero";
import { shipLabel } from "@/lib/ubcab";
import { IssueMock, phoneFmt } from "../Bits";

export const dynamic = "force-dynamic";
export const metadata = { title: "Миний захиалгууд · Science Spark" };

const when = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".");

// Миний захиалгууд: биет хувийн захиалга, бэлэг (нүүр зураг, хүргэлтийн дугаар, хугацаа); онлайнаар худалдаж авсан дугаар байвал л харагдана
export default async function MyMagazine({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login");
  if (!canSeeMagazine(user)) notFound();
  await ensureSchema();
  const [issues, orders, st] = await Promise.all([
    sql`SELECT i.*, u.last_page FROM magazine_unlocks u JOIN magazine_issues i ON i.id = u.issue_id
        WHERE u.user_id = ${user.id} AND i.status = 'published' ORDER BY u.created_at DESC`,
    sql`SELECT o.*, i.number, i.title,
          (SELECT r.code FROM magazine_redeliveries r WHERE r.order_id = o.id AND r.status = 'pending' ORDER BY r.id DESC LIMIT 1) AS rd_code,
          (SELECT r.amount FROM magazine_redeliveries r WHERE r.order_id = o.id AND r.status = 'pending' ORDER BY r.id DESC LIMIT 1) AS rd_amount
        FROM magazine_orders o JOIN magazine_issues i ON i.id = o.issue_id
        WHERE o.user_id = ${user.id} ORDER BY o.id DESC LIMIT 50`,
    loadSettings(),
  ]);
  // Захиалгын нүүр зураг: дугаар (багц бол бүх дугаар)
  const ids = [...new Set(orders.flatMap((o) => (o.issue_ids?.length ? o.issue_ids : [o.issue_id])))];
  const iss = ids.length ? await sql`SELECT id, number, title, pages FROM magazine_issues WHERE id = ANY(${ids})` : [];
  const byId = Object.fromEntries(iss.map((i) => [i.id, i]));
  const tariff = st.ubcab || {};
  return (
    <Shell user={user} active="/magazine" header={false}>
      <div className="mz-page">
        <PageHero tone="magazine" title="Миний захиалгууд">
          <Link href="/market" className="ph-btn">Маркет</Link>
        </PageHero>
        {sp.ok && <p className="adm-flash ok">{sp.ok}</p>}

        <section className="vd-sec" id="orders">
          {orders.length === 0 ? (
            <p className="ss-card vd-empty">Захиалга алга. <Link href="/market">Маркет</Link></p>
          ) : (
            <div className="mz-list">
              {orders.map((o) => {
                const covers = (o.issue_ids?.length ? o.issue_ids : [o.issue_id]).map((id) => byId[id]).filter(Boolean);
                const ub = o.city === "Улаанбаатар";
                const hrs = deliveryHours(tariff, ub);
                return (
                  <div key={o.id} className="ss-card mz-ord">
                    <span className={"mz-ord-cov" + (covers.length > 1 ? " fan" : "")}>
                      {covers.slice(0, 4).map((c) => (c.pages > 0 ? <img key={c.id} src={`/api/magazine/page?i=${c.id}&p=1&w=160`} alt="" loading="lazy" /> : <i key={c.id}>№{c.number}</i>))}
                    </span>
                    <span className="mz-ord-body">
                      <span className={"adm-pill " + (ORDER_STATUS[o.status]?.[1] || "")}>{ORDER_STATUS[o.status]?.[0] || o.status}</span>
                      <b>{o.issue_ids?.length > 1 ? `${o.issue_ids.length} дугаар багц` : `#${o.number} ${o.title}`} · {o.qty} хувь · {fmtMnt(o.total)}</b>
                      {o.gift_to && <small className="mz-ord-gift">🎁 Бэлэг · {o.gift_to}</small>}
                      <small>Захиалга №{o.id} · {when(o.created_at)}</small>
                      <small>{[o.last_name, o.name].filter(Boolean).join(" ")}, {phoneFmt(o.phone)}{o.phone2 ? `, ${phoneFmt(o.phone2)}` : ""} · {[o.city, o.district, o.khoroo, o.address].filter(Boolean).join(", ")}</small>
                      {(o.status === "paid" || o.status === "sent") && <small className="mz-ord-eta">🚚 {ub ? "Улаанбаатарт" : "Орон нутагт"} {hrs} цагийн дотор хүргэгдэнэ</small>}
                      {o.courier_ref ? <small className="mz-ord-track">Хүргэлтийн дугаар: <b>{o.courier_ref}</b>{o.ship_status ? ` · ${shipLabel(o.ship_status, o.ship_desc)}` : ""}</small>
                        : o.status === "paid" && <small className="mz-ord-track">Хүргэлтийн дугаар удахгүй гарна</small>}
                      {o.status === "sent" && (o.driver?.name || o.driver?.phone) && <small>Хүргэгч: {o.driver.name}{o.driver.phone ? <> · <a href={`tel:${o.driver.phone}`}>{o.driver.phone}</a></> : null}</small>}
                      {o.staff_note && <small className="mz-reply">Редакц: {o.staff_note}</small>}
                      {o.status === "failed" && o.rd_code && <Link href={`/magazine/redeliver/${o.rd_code}`} className="mz-btn sm">Дахин хүргүүлэх · {fmtMnt(o.rd_amount)} төлөх</Link>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {issues.length > 0 && (
          <section className="vd-sec">
            <h2 className="vd-h">Онлайн сэтгүүл</h2>
            <div className="mz-grid">
              {issues.map((i) => (
                <Link key={i.id} href={`/magazine/${i.id}#read`} className="mz-tile">
                  <IssueMock issue={i} />
                  <b>№{i.number} · {i.title}</b>
                  <small>{i.last_page > 1 ? `${i.last_page}/${i.pages} хуудас уншсан` : "Уншиж эхлээгүй"}</small>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </Shell>
  );
}

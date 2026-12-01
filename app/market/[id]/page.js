import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { loadSettings } from "@/lib/settings";
import { marketOpenFor } from "@/lib/merchant";
import { loadProduct } from "@/lib/market";
import { PRODUCT_STATUS, needsPost, typesOf, fmtMnt } from "@/lib/market-shared";
import Shell from "../../components/Shell";
import Delivery from "../Delivery";
import Gallery from "../Gallery";
import MagMock from "../MagMock";
import { getIssue } from "@/lib/magazine";
import { unitPrice } from "@/lib/magazine-shared";
import OrderSection from "../../magazine/OrderSection";
import { ClubAv } from "../../components/ClubBits";
import Pickup from "../Pickup";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  try {
    const p = await loadProduct(Number(id) || 0);
    if (p?.status === "published") return { title: `${p.title} · Маркет · Science Spark` };
  } catch (e) {}
  return { title: "Маркет · Science Spark" };
}

// Бүтээгдэхүүний хуудас: зураг, үнэ, борлуулагчийн мэдээлэл, UBCab хүргэлт
export default async function ProductPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await getUser();
  await ensureSchema();
  const p = await loadProduct(Number(id) || 0);
  // Сэтгүүлийн дугаарын хуудас маркет хаалттай үед ч нээлттэй (захиалга энд хийгдэнэ)
  const magItem = p?.platform && p.kind === "item" && p.issue_id;
  if (!magItem && !(await marketOpenFor(user))) redirect("/");
  if (!p) notFound();
  const owner = user && (p.platform ? user.role === "superadmin" : p.user_id === user.id);
  const staff = user && ["admin", "superadmin"].includes(user.role);
  if (p.status !== "published" && !owner && !staff) notFound();
  const s = await loadSettings();
  const d = p.delivery || {};
  const post = needsPost(p.type, typesOf(s));
  const soldOut = p.stockLeft !== null && p.stockLeft !== undefined && p.stockLeft < 1;
  // Сэтгүүлийн нэг дугаар: захиалгын маягт, онлайнаар унших товч, админы оруулсан тайлбар
  const issue = magItem ? await getIssue(p.issue_id, user) : null;
  const canOrder = issue?.status === "published" && issue.print_price > 0 && p.status === "published" && !soldOut;
  const desc = issue?.body || p.description;

  const price = canOrder ? unitPrice(issue, !!user) : p.price;

  return (
    <Shell user={user} header="nav">
      <div className="mk-page mk-view">
        {sp.ok && <p className="mc-flash ok">{sp.ok}</p>}
        {p.status !== "published" && (
          <p className="mc-flash warn">Урьдчилж харах · {PRODUCT_STATUS[p.status]?.[0]}{owner ? <> · <Link href={`/market/${p.id}/edit`}>Засах</Link></> : null}</p>
        )}
        <div className="mk-top">
          {p.issues?.length ? <div className="mk-gal mock"><MagMock issues={p.issues} big /></div> : <Gallery srcs={p.images} title={p.title} label={p.kind === "membership" ? `${p.months || 12} сар` : null} />}
          <section className="pf-card mk-buy">
            <small className="mk-type">{p.type}</small>
            <h1>{p.title}</h1>
            <b className="mk-price">{price ? fmtMnt(price) : "—"}</b>
            <p className={"mk-stock" + (soldOut ? " out" : "")}>{soldOut ? "Дууссан" : p.stockLeft === null ? "Үлдэгдэл хязгааргүй" : `${p.stockLeft} ${p.kind === "bundle" ? "багц" : "ширхэг"} үлдсэн`}</p>
            {canOrder ? <a href="#order" className="mc-btn mk-cta">Захиалах</a> : !issue && <button className="mc-btn mk-cta" disabled>Захиалга удахгүй нээгдэнэ</button>}
            {issue && issue.pages > 0 && <Link href={`/magazine/${issue.id}#read`} className="mc-btn ghost mk-cta">Онлайнаар унших</Link>}
            {issue && <Pickup points={s.pickupPoints || []} />}
            <Seller p={p} />
          </section>
        </div>

        {(desc || (p.kind === "bundle" && p.items.length > 0)) && (
          <section className="pf-card">
            {desc && <p className="mk-desc">{desc}</p>}
            {p.kind === "bundle" && p.items.length > 0 && (
              <ul className="mk-bitems">
                {p.items.map((c) => <li key={c.id}><Link href={`/market/${c.id}`}>{c.title}</Link><small>{c.status === "published" ? `${c.stock ?? 0} ш үлдсэн` : ""}</small></li>)}
              </ul>
            )}
          </section>
        )}

        {post ? <Delivery tariff={s.ubcab || {}} weight={d.weight} /> : <div className="mk-digital"><b>Хүргэлт шаардлагагүй</b><span>Сайтаас болон и-мэйлээр хүлээн авна.</span></div>}
        {canOrder && <OrderSection user={user} issue={issue} back={`/market/${p.id}`} error={sp.error} />}
      </div>
    </Shell>
  );
}

// Борлуулагчийн профайл: платформын борлуулагч бол байгууллагын хуудас руу холбоно
function Seller({ p }) {
  const o = p.sellerOrg;
  if (!o) return <div className="mk-sel"><span className="mk-sel-k">Борлуулагч</span><b>{p.seller || "Мерчант бүртгэлгүй"}{p.shop_name ? ` · ${p.shop_name}` : ""}</b></div>;
  return (
    <Link href={`/org/${o.id}`} className="mk-sel">
      <ClubAv c={{ id: o.id, name: o.name, logo: o.logo_id }} size={44} />
      <span>
        <span className="mk-sel-k">Борлуулагч</span>
        <b>{o.name}</b>
        {o.about && <small>{o.about}</small>}
      </span>
    </Link>
  );
}

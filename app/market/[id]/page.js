import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { loadSettings } from "@/lib/settings";
import { marketOpenFor } from "@/lib/merchant";
import { loadProduct, canEditProduct } from "@/lib/market";
import { PRODUCT_STATUS, needsPost, typesOf, fmtMnt } from "@/lib/market-shared";
import Shell from "../../components/Shell";
import Delivery from "../Delivery";
import Gallery from "../Gallery";
import MagMock from "../MagMock";
import { getIssue, giftBundle } from "@/lib/magazine";
import { unitPrice, memberPrice, MEMBER_DISCOUNT, PREORDER_NOTE } from "@/lib/magazine-shared";
import OrderSection from "../../magazine/OrderSection";
import { ClubPerson } from "../../components/ClubBits";
import { clubFollowSet } from "@/lib/clubs";
import { sql } from "@/lib/db";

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
  const magItem = p?.magazine && p.kind === "item" && p.issue_id;
  if (!magItem && !(await marketOpenFor(user))) redirect("/");
  if (!p) notFound();
  const owner = canEditProduct(user, p);
  const staff = user && ["admin", "superadmin"].includes(user.role);
  if (p.status !== "published" && !owner && !staff) notFound();
  const s = await loadSettings();
  const o = p.sellerOrg;
  const [org] = o ? await sql`SELECT ${o.id}::int AS id, 'org' AS kind, ${o.name}::text AS name, ${o.logo_id}::int AS logo,
      (SELECT COUNT(*) FROM club_follows f WHERE f.club_id = ${o.id})::int AS followers` : [null];
  const follows = org ? await clubFollowSet(user) : null;
  const d = p.delivery || {};
  const post = needsPost(p.type, typesOf(s));
  const soldOut = p.stockLeft !== null && p.stockLeft !== undefined && p.stockLeft < 1;
  // Сэтгүүлийн нэг дугаар: захиалгын маягт, онлайнаар унших товч. Тайлбар, үнийг Маркетаас засна.
  const issue = magItem ? await getIssue(p.issue_id, user) : null;
  // Дууссан дугаарыг урьдчилан захиална (хэвлэгдмэгц хүргэнэ)
  const canOrder = issue?.status === "published" && issue.print_price > 0 && p.status === "published";
  // Сэтгүүлийн бүх дугаарын багц: захиалгын маягттай; аль нэг дугаар дууссан бол урьдчилсан захиалга
  const gb = p.magazine && p.kind === "bundle" && p.status === "published" ? await giftBundle() : null;
  const bundleOrder = gb && gb.id === p.id ? gb : null;
  const bundleIssue = bundleOrder ? await getIssue(bundleOrder.issueIds[0], user) : null;
  const pre = (canOrder || !!bundleIssue) && soldOut;
  const desc = p.description || issue?.body;

  // Сэтгүүлийн багцад ч гишүүнд 10% хөнгөлөлт (төлбөрт ч мөн адил тооцогддог)
  const magBundle = p.magazine && p.kind === "bundle" && p.price > 0;
  const price = canOrder ? unitPrice(issue, !!user) : magBundle ? memberPrice(p.price, !!user) : p.price;
  // Нэвтэрсэн гишүүнд хөнгөлөлттэй үнэ: анхны үнийг зураастай, хувийг ногооноор харуулна
  const full = canOrder ? Number(issue.print_price) : magBundle ? Number(p.price) : 0;
  const off = (canOrder || magBundle) && user && price < full ? Math.round(MEMBER_DISCOUNT * 100) : 0;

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
            <small className="mk-kind">{p.type}</small>
            <h1>{p.title}</h1>
            <div className="mk-pricerow">
              <b className="mk-price">{price ? fmtMnt(price) : "-"}</b>
              {off > 0 && <><s className="mk-was">{fmtMnt(full)}</s><span className="mk-off">−{off}% гишүүний хөнгөлөлт</span></>}
            </div>
            <p className={"mk-stock" + (soldOut ? " out" : "")}>{pre ? "Дууссан · урьдчилсан захиалга авч байна" : soldOut ? "Дууссан" : p.stockLeft === null ? "Үлдэгдэл хязгааргүй" : `${p.stockLeft} ${p.kind === "bundle" ? "багц" : "ширхэг"} үлдсэн`}</p>
            {pre && <p className="mk-pre">📦 {PREORDER_NOTE}</p>}
            {!canOrder && issue?.pages > 0 && <Link href={`/magazine/${issue.id}#read`} className="mc-btn mk-cta ghost mk-read">Онлайнаар унших</Link>}
            {!issue && !bundleIssue && <button className="mc-btn mk-cta" disabled>Захиалга удахгүй нээгдэнэ</button>}
            <Seller p={p} user={user} org={org} follows={follows} />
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

        {canOrder && <OrderSection user={user} issue={issue} back={`/market/${p.id}`} error={sp.error} pre={pre} />}
        {bundleIssue && <OrderSection user={user} issue={bundleIssue} bundle={bundleOrder} back={`/market/${p.id}`} error={sp.error} pre={pre} />}
        {post ? <Delivery tariff={s.ubcab || {}} weight={d.weight} /> : <div className="mk-digital"><b>Хүргэлт шаардлагагүй</b><span>Сайтаас болон и-мэйлээр хүлээн авна.</span></div>}
      </div>
    </Shell>
  );
}

// Мерчант: сайтын бусад хэсгийн адил профайлын мөр (лого, нэр, оч · дагагч, дагах товч)
function Seller({ p, user, org, follows }) {
  if (!org) return <div className="mk-sel"><b>{p.seller || "Мерчант бүртгэлгүй"}</b></div>;
  return <div className="mk-sel"><ClubPerson c={org} viewer={user} follows={follows} size={44} noPoints /></div>;
}

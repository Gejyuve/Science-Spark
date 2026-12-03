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
import { getIssue } from "@/lib/magazine";
import { unitPrice, MEMBER_DISCOUNT, PREORDER_NOTE } from "@/lib/magazine-shared";
import OrderSection from "../../magazine/OrderSection";
import { ClubAv } from "../../components/ClubBits";
import { fmtK } from "../../components/Bits";
import { toggleClubFollow } from "../../clubs/actions";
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
  const oid = p.sellerOrg?.id || 0;
  const [fol] = oid ? await sql`SELECT COUNT(*)::int AS count, COALESCE(bool_or(user_id = ${user?.id || 0}), false) AS mine FROM club_follows WHERE club_id = ${oid}` : [{ count: 0, mine: false }];
  const d = p.delivery || {};
  const post = needsPost(p.type, typesOf(s));
  const soldOut = p.stockLeft !== null && p.stockLeft !== undefined && p.stockLeft < 1;
  // Сэтгүүлийн нэг дугаар: захиалгын маягт, онлайнаар унших товч, админы оруулсан тайлбар
  const issue = magItem ? await getIssue(p.issue_id, user) : null;
  // Дууссан дугаарыг урьдчилан захиална (хэвлэгдмэгц хүргэнэ)
  const canOrder = issue?.status === "published" && issue.print_price > 0 && p.status === "published";
  const pre = canOrder && soldOut;
  const desc = issue?.body || p.description;

  const price = canOrder ? unitPrice(issue, !!user) : p.price;
  // Нэвтэрсэн гишүүнд хөнгөлөлттэй үнэ: анхны үнийг зураастай, хувийг ногооноор харуулна
  const full = canOrder ? Number(issue.print_price) : 0;
  const off = canOrder && user && price < full ? Math.round(MEMBER_DISCOUNT * 100) : 0;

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
              <b className="mk-price">{price ? fmtMnt(price) : "—"}</b>
              {off > 0 && <><s className="mk-was">{fmtMnt(full)}</s><span className="mk-off">−{off}% гишүүний хөнгөлөлт</span></>}
            </div>
            <p className={"mk-stock" + (soldOut ? " out" : "")}>{pre ? "Дууссан · урьдчилсан захиалга авч байна" : soldOut ? "Дууссан" : p.stockLeft === null ? "Үлдэгдэл хязгааргүй" : `${p.stockLeft} ${p.kind === "bundle" ? "багц" : "ширхэг"} үлдсэн`}</p>
            {pre && <p className="mk-pre">📦 {PREORDER_NOTE}</p>}
            {!canOrder && issue?.pages > 0 && <Link href={`/magazine/${issue.id}#read`} className="mc-btn mk-cta ghost mk-read">Онлайнаар унших</Link>}
            {!issue && <button className="mc-btn mk-cta" disabled>Захиалга удахгүй нээгдэнэ</button>}
            <Seller p={p} user={user} fol={fol} />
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
        {post ? <Delivery tariff={s.ubcab || {}} weight={d.weight} /> : <div className="mk-digital"><b>Хүргэлт шаардлагагүй</b><span>Сайтаас болон и-мэйлээр хүлээн авна.</span></div>}
      </div>
    </Shell>
  );
}

// Мерчант: лого, нэр, дагагчийн тоо, дагах товч (байгууллагын хуудас руу холбоно)
function Seller({ p, user, fol }) {
  const o = p.sellerOrg;
  if (!o) return <div className="mk-sel"><b>{p.seller || "Мерчант бүртгэлгүй"}</b></div>;
  const href = `/org/${o.id}`;
  return (
    <div className="mk-sel">
      <Link href={href} className="mk-sel-av"><ClubAv c={{ id: o.id, name: o.name, logo: o.logo_id }} size={40} /></Link>
      <span className="mk-sel-txt">
        <Link href={href} className="mk-sel-name"><b>{o.name}</b></Link>
        <span className="mk-sel-fol"><img src="/icons/followers.svg" width={13} height={13} alt="" />{fmtK(fol.count)} дагагч</span>
      </span>
      {!user ? <Link href="/login" className="mk-sel-btn">Дагах</Link> : (
        <form action={toggleClubFollow}>
          <input type="hidden" name="club_id" value={o.id} />
          <button type="submit" className={"mk-sel-btn" + (fol.mine ? " on" : "")}>{fol.mine ? "Дагасан" : "Дагах"}</button>
        </form>
      )}
    </div>
  );
}

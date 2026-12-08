import Link from "next/link";
import { redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { marketOpenFor } from "@/lib/merchant";
import { listPublished, listMine, listPublishedTypes } from "@/lib/market";
import { loadSettings } from "@/lib/settings";
import { typesOf, PRODUCT_STATUS, fmtMnt } from "@/lib/market-shared";
import Shell from "../components/Shell";
import PageHero from "../components/PageHero";
import MagMock from "./MagMock";
import { memberPrice, MEMBER_DISCOUNT } from "@/lib/magazine-shared";

export const dynamic = "force-dynamic";
export const metadata = { title: "Маркет · Science Spark" };

// Маркет: нийтлэгдсэн бүтээгдэхүүн, «Миний бүтээгдэхүүн»
export default async function MarketPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!(await marketOpenFor(user))) redirect("/");
  await ensureSchema();
  const mine = sp.tab === "mine" && user;
  const [s, used] = await Promise.all([loadSettings(), listPublishedTypes()]);
  // Ангиллыг супер админ засна; бүтээгдэхүүнтэй ангилал л харагдана
  const chips = typesOf(s).map((t) => t.name).filter((n) => used.includes(n));
  const type = chips.includes(sp.t) ? sp.t : null;
  const rows = mine ? await listMine(user) : await listPublished({ type });
  const add = user ? "/market/new" : "/login?next=/market/new";
  // «Сэтгүүл бэлэглэх» карт: сэтгүүлийн дугаарууд байгаа үед Бүгд/Сэтгүүл ангилалд эхэнд нь
  const magItems = mine || (type && type !== "Сэтгүүл") ? [] : rows.filter((p) => p.kind === "item" && p.issues?.length === 1 && p.price > 0);
  const giftIssues = magItems.slice(0, 4).map((p) => p.issues[0]);
  const giftFrom = magItems.length ? memberPrice(Math.min(...magItems.map((p) => p.price)), !!user) : 0;

  return (
    <Shell user={user} header="nav">
      <div className="mk-page">
        {sp.ok && <p className="mc-flash ok">{sp.ok}</p>}
        <PageHero tone="market" title="Маркет">
          <Link href={add} className="ph-btn mk-sell">
            <span className="e" aria-hidden="true">🛍️</span>
            <b>Бүтээгдэхүүн байршуулах</b>
            <small>→</small>
          </Link>
        </PageHero>
        <nav className="mk-tabs" aria-label="Ангилал">
          <Link href="/market" className={!mine && !type ? "on" : ""}>Бүгд</Link>
          {chips.map((t) => <Link key={t} href={`/market?t=${encodeURIComponent(t)}`} className={type === t ? "on" : ""}>{t}</Link>)}
          {user && <Link href="/market?tab=mine" className={"mk-mine" + (mine ? " on" : "")}>Миний бүтээгдэхүүн</Link>}
        </nav>
        {rows.length === 0 && giftIssues.length === 0 ? (
          <section className="pf-card"><p className="mc-note">{mine ? "Та одоогоор бүтээгдэхүүн байршуулаагүй байна." : "Одоохондоо бүтээгдэхүүн алга."} <Link href={add} className="mc-link">Бүтээгдэхүүн байршуулах</Link></p></section>
        ) : (
          <div className="mk-grid">
            {giftIssues.length > 0 && (
              <Link href="/market/gift" className="mk-card gift">
                <span className="mk-card-img mk-gift-img"><img src="/magazine/gift-bundle.webp" alt="Улаан туузаар боосон «Гэж Юу Вэ?» сэтгүүлүүд" loading="lazy" /><em className="mk-tag">Бэлэг</em>{user && <em className="mk-disc">−{Math.round(MEMBER_DISCOUNT * 100)}%</em>}</span>
                <span className="mk-card-body">
                  <b>Сэтгүүл бэлэглэх</b>
                  <strong>{fmtMnt(giftFrom)}-өөс</strong>
                  <span className="mk-seller">Сургууль, номын санд бэлэглээрэй</span>
                  <small className="mk-left">Хүргэгдмэгц танд мэдэгдэнэ</small>
                </span>
              </Link>
            )}
            {/* «Сэтгүүл бэлгэнд авах»: сургууль, номын сан, клуб хүсэлтээ бүртгүүлнэ (/market/gift/wish) */}
            {giftIssues.length > 0 && (
              <Link href={user ? "/market/gift/wish" : "/login?next=/market/gift/wish"} className="mk-card gift wish">
                <span className="mk-card-img mk-gift-img"><img src="/magazine/gift-bundle.webp" alt="Улаан туузаар боосон «Гэж Юу Вэ?» сэтгүүлүүд" loading="lazy" /><em className="mk-tag">Хүсэлт</em></span>
                <span className="mk-card-body">
                  <b>Сэтгүүл бэлгэнд авах</b>
                  <strong>Үнэгүй</strong>
                  <span className="mk-seller">Сургууль, номын сан, клубт</span>
                  <small className="mk-left">Бэлэг ирэхэд танд мэдэгдэнэ</small>
                </span>
              </Link>
            )}
            {rows.map((p) => {
              // Сэтгүүлийн дугаар: картын доор «Захиалах» (дууссан бол урьдчилсан захиалга) ба «Унших» товч
              const mag = !mine && p.kind === "item" && p.issue_id && p.issues?.length === 1;
              // Нэвтэрсэн гишүүнд сэтгүүлийн дугаар, багцын картын баруун дээд буланд ногоон «−10%»
              const disc = !!(p.price && user && !mine && p.magazine && ["item", "bundle"].includes(p.kind));
              const badge = disc ? <em className="mk-disc">−{Math.round(MEMBER_DISCOUNT * 100)}%</em> : null;
              const inner = (<>
                {p.issues?.length ? <span className="mk-card-img mock"><MagMock issues={p.issues} /><em className="mk-tag">Сэтгүүл</em>{badge}</span> : (
                  <span className={"mk-card-img" + (p.kind === "bundle" && p.images.length > 1 ? " grid" : "") + (p.issue_id || p.kind === "bundle" ? " cover" : "")}>
                  {(p.kind === "bundle" ? p.images.slice(0, 4) : p.images.slice(0, 1)).map((src) => <img key={src} src={src} alt="" loading="lazy" />)}
                  {!p.images.length && p.kind === "membership" && <span className="mk-ph">{p.months || 12} сар</span>}
                  {p.kind === "bundle" && <em className="mk-tag">Багц</em>}
                  {badge}
                </span>)}
                <span className="mk-card-body">
                  <b>{p.title || "Нэргүй"}</b>
                  {/* Сэтгүүлийн дугаар, багц: нэвтэрсэн гишүүнд 10% хөнгөлөлттэй үнэ, анхны үнийг зураастай */}
                  {disc
                    ? <strong>{fmtMnt(memberPrice(p.price, true))} <s className="mk-was">{fmtMnt(p.price)}</s></strong>
                    : <strong>{p.price ? fmtMnt(p.price) : "—"}</strong>}
                  {mine ? <em className={"mc-pill " + (PRODUCT_STATUS[p.status]?.[1] || "gray")}>{PRODUCT_STATUS[p.status]?.[0]}</em> : (
                    <>
                      <span className="mk-seller">{p.sellerOrg?.name || p.shop_name || p.seller}</span>
                      <small className={"mk-left" + (p.stockLeft !== null && p.stockLeft < 1 ? " out" : "")}>{p.stockLeft === null ? "Үлдэгдэл хязгааргүй" : p.stockLeft < 1 ? "Дууссан" : `${p.stockLeft} ${p.kind === "bundle" ? "багц" : "ш"} үлдсэн`}</small>
                    </>
                  )}
                </span>
              </>);
              const href = mine ? `/market/${p.id}/edit` : `/market/${p.id}`;
              // Сэтгүүлийн багц: «Захиалах» (аль нэг дугаар дууссан бол «Урьдчилан захиалах»)
              const magBundle = !mine && p.magazine && p.kind === "bundle" && p.price > 0;
              const out = p.stockLeft !== null && p.stockLeft < 1;
              if (magBundle) return (
                <div key={p.id} className="mk-card has-acts">
                  <Link href={href} className="mk-card-main">{inner}</Link>
                  <span className="mk-card-acts"><Link href={`${href}#order`} className="mc-btn">{out ? "Урьдчилан захиалах" : "Захиалах"}</Link></span>
                </div>
              );
              if (!mag) return <Link key={p.id} href={href} className="mk-card">{inner}</Link>;
              return (
                <div key={p.id} className="mk-card has-acts">
                  <Link href={href} className="mk-card-main">{inner}</Link>
                  <span className="mk-card-acts">
                    <Link href={`${href}#order`} className="mc-btn">{out ? "Урьдчилан захиалах" : "Захиалах"}</Link>
                    <Link href={`/magazine/${p.issue_id}#read`} className="mc-btn ghost">Унших</Link>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Shell>
  );
}

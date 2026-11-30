import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser, realUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { canSeeMagazine, getIssue, hasIssueAccess, freePages } from "@/lib/magazine";
import { walletBalance, fmtMnt } from "@/lib/money";
import Shell from "../../components/Shell";
import Reader from "../Reader";
import { IssueMock } from "../Bits";
import { unlockIssue } from "../actions";
import Spark from "../../components/Spark";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const [i] = await sql`SELECT number, title FROM magazine_issues WHERE id = ${Number(id) || 0}`.catch(() => []);
  return { title: i ? `Сэтгүүл №${i.number}: ${i.title} · Science Spark` : "Сэтгүүл · Science Spark", robots: { index: false } };
}

const day = (d) => (d ? new Date(d).toLocaleDateString("sv-SE").replaceAll("-", ".") : null);

// Дугаарыг худалдаж авах сонголт (хэтэвчнээс, эсвэл QPay-ээр хэтэвчээ цэнэглээд)
function BuyBox({ issue, user, wallet }) {
  if (!user) return <Link href="/login" className="vg-opt main"><span>Нэвтрэх</span><small>Нэвтэрч ороод {fmtMnt(issue.price_mnt)}-өөр бүтнээр нь уншина</small></Link>;
  if (wallet >= issue.price_mnt)
    return (
      <form action={unlockIssue}>
        <input type="hidden" name="iid" value={issue.id} />
        <button className="vg-opt main"><span>📖 {fmtMnt(issue.price_mnt)} төлж бүтнээр нь унших</span><small>Хэтэвчнээс: танд {fmtMnt(wallet)} байна. Нэг удаа төлөөд үргэлж уншина</small></button>
      </form>
    );
  return (
    <Link href="/wallet?topup=1" className="vg-opt main">
      <span>💳 Хэтэвч цэнэглээд унших</span>
      <small>{fmtMnt(issue.price_mnt)} хэрэгтэй, хэтэвчинд {fmtMnt(wallet)} байна. QPay-ээр цэнэглэнэ</small>
    </Link>
  );
}

// Түгжээтэй хуудсан дээр гарах «үргэлжлүүлэн унших» хэсэг: цөөн үг, нэг гол товч
function Paywall({ issue, user, wallet, free, live }) {
  const pct = Math.round((free / Math.max(issue.pages, 1)) * 100);
  let action;
  if (!live) action = <p className="mz-pay-note">Энэ дугаар удахгүй гарна</p>;
  else if (!user) action = <Link href="/login" className="mz-pay-btn">Нэвтэрч үргэлжлүүлэх</Link>;
  else if (wallet >= issue.price_mnt)
    action = (
      <form action={unlockIssue}>
        <input type="hidden" name="iid" value={issue.id} />
        <button className="mz-pay-btn">{fmtMnt(issue.price_mnt)} · Дэмжиж унших</button>
      </form>
    );
  else action = <Link href="/wallet?topup=1" className="mz-pay-btn">Цэнэглээд унших · {fmtMnt(issue.price_mnt)}</Link>;
  return (
    <div className="mz-pay-card">
      <Spark size={46} />
      <b>Сонирхол чинь зогсох ёсгүй</b>
      <p>Таны дэмжлэг дараагийн дугаарыг бүтээнэ</p>
      <div className="mz-pay-prog" aria-label={`${issue.pages} хуудаснаас ${free}-г уншлаа`}><i style={{ width: `${pct}%` }} /></div>
      <small className="mz-pay-count">{free} / {issue.pages} хуудас</small>
      {action}
      {live && <small className="mz-pay-note">Нэг удаа төлөөд үргэлж уншина</small>}
    </div>
  );
}

export default async function IssuePage({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  if (!canSeeMagazine(user)) notFound();
  await ensureSchema();
  const issue = await getIssue(id, user);
  if (!issue) notFound();
  const access = hasIssueAccess(user, issue, issue.unlocked);
  const [[first], wallet] = await Promise.all([
    sql`SELECT width, height FROM magazine_pages WHERE issue_id = ${issue.id} AND page = 1`,
    user ? walletBalance(user.id) : 0,
  ]);
  const ratio = first?.width && first?.height ? first.width / first.height : 210 / 297;
  const free = Math.min(freePages(issue), issue.pages);
  const live = issue.status === "published";
  const buy = live && !access ? <BuyBox issue={issue} user={user} wallet={wallet} /> : null;
  const me = realUser(user);

  return (
    <Shell user={user} active="/magazine" header={false}>
      <div className="mz-page">
        <section className="ss-card mz-head">
          <IssueMock issue={issue} eager size="big" />
          <div className="mz-info">
            <Link href="/magazine" className="mz-crumb">Сэтгүүл</Link>
            <h1>Дугаар {issue.number} · {issue.title}</h1>
            <ul className="mz-meta">
              {issue.issued_on && <li><span>Хэвлэгдсэн огноо:</span> {day(issue.issued_on)}</li>}
              {issue.pages > 0 && <li><span>Хуудасны тоо:</span> {issue.pages}</li>}
              {issue.copyright && <li><span>Зохиогчийн эрх:</span> {issue.copyright}</li>}
            </ul>
            {issue.body && <p className="mz-body">{issue.body}</p>}
            {sp.error && <p className="adm-flash bad">{sp.error}</p>}
            {sp.ok && <p className="adm-flash ok">{sp.ok}</p>}
            {!live && <p className="vd-note">{issue.status === "soon" ? "Энэ дугаар удахгүй гарна. Нийтлэл, зар байршуулах хүсэлтээ одоо илгээгээрэй." : "Энэ дугаарыг бэлтгэж байна. Зөвхөн танд харагдаж байна."}</p>}
            <span className="mz-acts">
              {live && access && issue.pages > 0 && <a href="#read" className="mz-btn">{issue.unlocked && issue.last_page > 1 ? `${issue.last_page}-р хуудаснаас үргэлжлүүлэх` : "Унших"}</a>}
              {live && !access && <a href="#read" className="mz-btn ghost">Эхний {free} хуудсыг үнэгүй унших</a>}
              {live && issue.print_price > 0 && <Link href={`/magazine/${issue.id}/order`} className="mz-btn ghost">🚚 Биет хувь захиалах</Link>}
              <Link href="/magazine/request" className={"mz-btn" + (live ? " ghost" : "")}>Сэтгүүлд оролцох</Link>
            </span>
            {buy && <div className="mz-buy">{buy}</div>}
          </div>
        </section>

        <section id="read" className="mz-read">
          {issue.pages > 0 ? (
            <Reader
              issueId={issue.id}
              pages={issue.pages}
              free={free}
              access={access}
              start={access && issue.unlocked ? issue.last_page : 1}
              saveProgress={!!issue.unlocked}
              ratio={ratio}
              locked={<Paywall issue={issue} user={user} wallet={wallet} free={free} live={live} />}
            />
          ) : (
            <p className="ss-card vd-empty">Энэ дугаарын хуудсууд хараахан ороогүй байна.</p>
          )}
          {issue.pages > 0 && <p className="mz-fine">Сэтгүүлийг зөвхөн сайт дээр уншина. {me ? "Хуудас бүрт таны нэр усан тэмдгээр шингэсэн" : "Хуудас бүрт Science Spark-ийн усан тэмдэг шингэсэн"}, хуулж тараахыг хориглоно.</p>}
        </section>
      </div>
    </Shell>
  );
}

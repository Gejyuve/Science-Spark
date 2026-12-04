import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser, displayName } from "@/lib/auth";
import { ensureSchema, sql } from "@/lib/db";
import { canSeeMagazine, upcomingIssues } from "@/lib/magazine";
import { BANNER_SIZES, REQUEST_STATUS, REQUEST_KIND } from "@/lib/magazine-shared";
import Shell from "../../components/Shell";
import PageHero from "../../components/PageHero";
import RequestForm from "./RequestForm";
import { JOIN_SECTION } from "@/lib/magazine-join";

export const dynamic = "force-dynamic";
export const metadata = { title: "Нийтлэл, зар байршуулах · Сэтгүүл · Science Spark" };

const when = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".");

// Дараагийн дугаарт нийтлэл эсвэл баннер зар байршуулах хүсэлт
export default async function RequestPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login");
  if (!canSeeMagazine(user)) notFound();
  await ensureSchema();
  const [next, mine] = await Promise.all([
    upcomingIssues(),
    sql`SELECT r.*, i.number FROM magazine_requests r LEFT JOIN magazine_issues i ON i.id = r.issue_id
        WHERE r.user_id = ${user.id} ORDER BY r.id DESC LIMIT 50`,
  ]);
  return (
    <Shell user={user} active="/magazine" header={false}>
      <div className="mz-page">
        <PageHero tone="magazine" title="Нийтлэл, зар байршуулах" text="Дараагийн дугаарт нийтлэлээ хэвлүүлэх эсвэл байгууллагынхаа баннер зарыг байршуулах хүсэлтээ илгээгээрэй. Редакц танд хариу өгч, нөхцөлийг утсаар тохирно.">
          <Link href="/" className="ph-btn">Буцах</Link>
        </PageHero>
        {sp.ok && <p className="adm-flash ok">{sp.ok}</p>}
        {sp.error && <p className="adm-flash bad">{sp.error}</p>}
        <RequestForm issues={next} sizes={BANNER_SIZES} name={displayName(user)} email={user.email || ""} kind={sp.kind === "banner" ? "banner" : "article"} />
        {mine.length > 0 && (
          <section className="vd-sec" id="mine">
            <h2 className="vd-h">Миний хүсэлтүүд</h2>
            <div className="mz-list">
              {mine.map((r) => (
                <div key={r.id} className="ss-card mz-row">
                  <span className={"adm-pill " + (REQUEST_STATUS[r.status]?.[1] || "")}>{REQUEST_STATUS[r.status]?.[0] || r.status}</span>
                  <b>{r.kind === "join" ? `${JOIN_SECTION[r.section]?.name || REQUEST_KIND.join}${r.rubric ? ` · ${r.rubric}` : ""}` : REQUEST_KIND[r.kind]}{r.size ? ` · ${r.size}` : ""}{r.number ? ` · №${r.number} дугаар` : ""}</b>
                  <small>{when(r.created_at)}</small>
                  {r.title && <p><b>{r.title}</b></p>}
                  <p>{r.message}</p>
                  {r.reply && <small className="mz-reply">Редакц: {r.reply}</small>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </Shell>
  );
}

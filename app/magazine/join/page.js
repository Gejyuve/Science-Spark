import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser, isSuperAdmin, realUser } from "@/lib/auth";
import { ensureSchema, sql } from "@/lib/db";
import { canReviewJoin } from "@/lib/magazine";
import { REQUEST_STATUS } from "@/lib/magazine-shared";
import { JOIN_SECTIONS } from "@/lib/magazine-join";
import Shell from "../../components/Shell";
import PageHero from "../../components/PageHero";
import JoinCard from "./Card";
import { joinAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сэтгүүлд оролцох саналууд · Science Spark", robots: { index: false } };

const TABS = [["", "Шинэ"], ["accepted", "Хүлээн авсан"], ["done", "Нийтлэгдсэн"], ["declined", "Татгалзсан"]];

// «Оролцох» саналууд: супер админ болон сэтгүүл эрхлэгч байгууллагын (Unread Media) удирдагч үзэж, хариулна.
// mag_join мэдэгдэл энд нээгдэнэ.
export default async function JoinInbox({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  if (!(await canReviewJoin(user))) redirect("/magazine/request");
  const st = REQUEST_STATUS[sp.st] ? sp.st : "";
  const sec = JOIN_SECTIONS.some((s) => s.key === sp.sec) ? sp.sec : "";
  const [rows, counts] = await Promise.all([
    sql`SELECT r.*, i.number, u.first_name, u.initial
        FROM magazine_requests r LEFT JOIN magazine_issues i ON i.id = r.issue_id LEFT JOIN users u ON u.id = r.user_id
        WHERE r.kind = 'join' AND r.status = ${st || "new"} AND (${sec} = '' OR r.section = ${sec})
        ORDER BY r.id DESC LIMIT 200`,
    sql`SELECT status, COUNT(*)::int AS n FROM magazine_requests WHERE kind = 'join' GROUP BY status`,
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.status, c.n]));
  const q = (o) => { const p = new URLSearchParams(Object.entries({ st, sec, ...o }).filter(([, v]) => v)); return `/magazine/join${p.size ? `?${p}` : ""}`; };
  return (
    <Shell user={user} active="/magazine" header={false}>
      <div className="mz-page">
        <PageHero tone="magazine" title="Сэтгүүлд оролцох саналууд" text="Дараагийн дугаарт хувь нэмэр оруулах хүсэлтүүд. Хариу бичээд шийдвэрээ сонгоход зохиогчид мэдэгдэл очно.">
          {isSuperAdmin(realUser(user)) && <Link href="/admin/magazine?tab=requests" className="ph-btn">Админ &gt; Сэтгүүл</Link>}
        </PageHero>
        {sp.ok && <p className="adm-flash ok">{sp.ok}</p>}
        {sp.error && <p className="adm-flash bad">{sp.error}</p>}
        <nav className="vd-tabs" aria-label="Төлөв">
          {TABS.map(([k, l]) => <Link key={k} href={q({ st: k })} className={st === k ? "on" : ""}>{l}{count[k || "new"] ? <em className="mz-badge">{count[k || "new"]}</em> : null}</Link>)}
        </nav>
        <nav className="mj-filter" aria-label="Булан">
          <Link href={q({ sec: "" })} className={!sec ? "on" : ""}>Бүх булан</Link>
          {JOIN_SECTIONS.map((s) => <Link key={s.key} href={q({ sec: s.key })} className={sec === s.key ? "on" : ""} style={{ "--mj": s.color, "--mji": s.ink || s.color }}>{s.name}</Link>)}
        </nav>
        {rows.length === 0 ? <section className="ss-card"><p className="adm-empty">Санал алга.</p></section> : (
          <div className="mz-list">
            {rows.map((r) => <JoinCard key={r.id} r={r} action={joinAction} st={st} who={[r.initial, r.first_name].filter(Boolean).join(".") || r.name} />)}
          </div>
        )}
      </div>
    </Shell>
  );
}

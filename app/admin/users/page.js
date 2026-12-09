import { splitTags } from "@/lib/clubs-shared";
import Link from "next/link";
import { sql } from "@/lib/db";
import { requireSection, ago } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { levelFor } from "@/lib/levels";
import Head, { Tabs, Chip, Flash, who } from "../_c/Head";
import { adminSetRole } from "../actions";
import { Avatar } from "../../components/Bits";

const TABS = [["", "Бүгд"], ["admin", "Редакц"], ["restricted", "Хязгаарласан"], ["new", "Шинэ"], ["club", "Клуб"], ["org", "Байгууллага"]];
// Устгах дараалал зөвхөн супер админд
const DEL_TAB = ["delete", "Устгах дараалал"];
const ROLE_TONE = { superadmin: "dark", admin: "ok", user: "" };

export default async function Users({ searchParams }) {
  const user = await requireSection("users");
  const { tab = "", q = "", page = "1", ok, error } = await searchParams;
  const sup = user.role === "superadmin";
  const tabs = sup ? [...TABS, DEL_TAB] : TABS;
  const t = tabs.some(([k]) => k === tab) ? tab : "";
  const pg = Math.max(1, Number(page) || 1);
  const like = `%${String(q).trim().toLowerCase()}%`;
  const [k] = await sql`SELECT COUNT(*) FILTER (WHERE kind = 'club')::int AS club, COUNT(*) FILTER (WHERE kind = 'org')::int AS org
    FROM clubs WHERE status = 'active'`;
  // Клуб, байгууллага нь clubs хүснэгтэд тусдаа хадгалагддаг тул өөр жагсаалтаар харуулна
  if (t === "club" || t === "org") return <Entities user={user} t={t} q={q} like={like} pg={pg} tabs={tabs} k={k} ok={ok} error={error} />;
  const rows = await sql`
    SELECT u.id, u.email, u.initial, u.first_name, u.surname, u.role, u.account_type, u.restricted_at, u.delete_pending_at, u.created_at, u.is_bot,
      (SELECT string_agg(note, ', ' ORDER BY created_at) FROM user_warnings WHERE user_id = u.id) AS warnings,
      (SELECT COUNT(*) FROM user_warnings WHERE user_id = u.id)::int AS warns,
      COALESCE((SELECT SUM(delta) FROM points_ledger WHERE user_id = u.id), 0)::int AS points,
      (SELECT COUNT(*) FROM posts WHERE author_id = u.id)::int AS posts
    FROM users u
    WHERE (${t} = '' OR (${t} = 'admin' AND u.role IN ('admin','superadmin'))
           OR (${t} = 'restricted' AND u.restricted_at IS NOT NULL) OR (${t} = 'new' AND u.created_at > now() - interval '7 days')
           OR (${t} = 'delete' AND u.delete_pending_at IS NOT NULL))
      AND (${like} = '%%' OR lower(u.email) LIKE ${like} OR lower(u.first_name) LIKE ${like} OR lower(COALESCE(u.surname,'')) LIKE ${like})
    ORDER BY u.created_at DESC LIMIT 51 OFFSET ${(pg - 1) * 50}`;
  const [c] = await sql`SELECT COUNT(*)::int AS all,
      COUNT(*) FILTER (WHERE role IN ('admin','superadmin'))::int AS admin,
      COUNT(*) FILTER (WHERE restricted_at IS NOT NULL)::int AS restricted,
      COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new,
      COUNT(*) FILTER (WHERE delete_pending_at IS NOT NULL)::int AS delete
    FROM users`;
  const more = rows.length > 50;
  // Редакц таб: админ бүрийн хяналтын ажлын үзүүлэлт
  const work = t === "admin" ? Object.fromEntries((await sql`
    SELECT p.reviewer_id AS id,
      COUNT(*) FILTER (WHERE p.status IN ('published','approved','rejected'))::int AS total,
      COUNT(*) FILTER (WHERE p.status IN ('published','approved','rejected') AND p.reviewed_at > now() - interval '30 days')::int AS month,
      COUNT(*) FILTER (WHERE p.status = 'rejected')::int AS rejected,
      COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM p.reviewed_at - p.created_at)) FILTER (WHERE p.status IN ('published','approved','rejected')) / 3600), 0)::int AS avg_h,
      MAX(p.reviewed_at) AS last_at
    FROM posts p WHERE p.reviewer_id = ANY(${rows.map((r) => r.id)}) GROUP BY p.reviewer_id`).map((r) => [r.id, r])) : null;
  const none = { total: 0, month: 0, rejected: 0, avg_h: 0, last_at: null };
  const href = (k, p) => `/admin/users?${new URLSearchParams({ ...(k ? { tab: k } : {}), ...(q ? { q } : {}), ...(p > 1 ? { page: p } : {}) })}`;

  return (
    <>
      <Head user={user} title="Хэрэглэгчид" sub={`Нийт ${c.all} хэрэглэгч`} search="/admin/users" q={q} hidden={{ tab: t }} />
      <Flash ok={ok} error={error} />
      <div className="adm-bar">
        <Tabs cur={t} href={(x) => href(x)} tabs={tabs.map(([x, l]) => [x, l, { ...c, ...k }[x || "all"]])} />
        <span className="ss-grow" />
        <a href={`/admin/users/csv?${new URLSearchParams({ tab: t, q })}`} className="adm-btn">CSV татах</a>
      </div>
      <section className="adm-card flush">
        {rows.length === 0 ? (
          <p className="adm-empty">Хэрэглэгч олдсонгүй.</p>
        ) : (
          <table className="adm-table">
            <thead><tr><th>Хэрэглэгч</th><th>Эрх</th><th>Түвшин</th>{work ? <><th>30 хоногт хянасан</th><th>Нийт</th><th>Буцаасан</th><th>Дундаж</th><th>Сүүлд</th></> : <><th>Оч</th><th>Нийтлэл</th><th>Бүртгүүлсэн</th></>}<th></th></tr></thead>
            <tbody>
              {rows.slice(0, 50).map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="adm-user">
                      <Avatar user={u} size={32} />
                      {/* Имэйлийг зөвхөн супер админ харна; бот гэдгийг ч зөвхөн тэр мэднэ */}
                      <span><b>{who(u)}</b>{sup && <small>{u.email}</small>}</span>
                    </span>
                  </td>
                  <td>
                    <Chip tone={ROLE_TONE[u.role]}>{ROLE_LABELS[u.role]}</Chip>
                    {u.is_bot && <Chip tone="dark">Бот</Chip>}
                    {u.delete_pending_at ? <Chip tone="bad">Устгах</Chip> : u.restricted_at && <Chip tone="bad">Хязгаарласан</Chip>}
                    {u.warns > 0 && <Chip tone="warn">{u.warns} сануулга</Chip>}
                    {t === "delete" && u.warnings && <small className="adm-note">{u.warnings}</small>}
                  </td>
                  <td>{levelFor(u.points).n}. {levelFor(u.points).name}</td>
                  {work ? (() => {
                    const w = work[u.id] || none;
                    return (<>
                      <td className="adm-strong">{w.month}</td>
                      <td>{w.total}</td>
                      <td>{w.total ? Math.round((w.rejected / w.total) * 100) : 0}%</td>
                      <td>{w.total ? `${w.avg_h} цаг` : "-"}</td>
                      <td>{w.last_at ? ago(w.last_at) : <Chip tone="warn">Хянаагүй</Chip>}</td>
                    </>);
                  })() : (<>
                    <td>{u.points.toLocaleString("en-US")}</td>
                    <td>{u.posts}</td>
                    <td>{fmtDate(u.created_at)}</td>
                  </>)}
                  <td className="adm-right">
                    <span className="adm-acts">
                      {sup && u.role === "user" && !u.delete_pending_at && !u.is_bot && (
                        <form action={adminSetRole}>
                          <input type="hidden" name="user_id" value={u.id} />
                          <input type="hidden" name="role" value="admin" />
                          <input type="hidden" name="from" value={href(t, pg)} />
                          <button className="adm-btn teal">Админ болгох</button>
                        </form>
                      )}
                      <Link href={`/admin/users/${u.id}`} className={"adm-btn" + (t === "delete" ? " danger" : "")}>{t === "delete" ? "Шийдэх" : "Харах"}</Link>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {(pg > 1 || more) && (
        <div className="adm-pager">
          {pg > 1 && <a href={href(t, pg - 1)} className="adm-btn">← Өмнөх</a>}
          <span>{pg}-р хуудас</span>
          {more && <a href={href(t, pg + 1)} className="adm-btn">Дараах →</a>}
        </div>
      )}
    </>
  );
}

// Клуб, байгууллагын жагсаалт: нэр, удирдагч/админ, гишүүн, дагагч, бүртгүүлсэн огноо
async function Entities({ user, t, q, like, pg, tabs, k, ok, error }) {
  const rows = await sql`
    SELECT c.id, c.kind, c.name, c.logo_id AS avatar, c.field, c.club_type, c.city, c.email, c.created_at,
      u.id AS lid, u.initial, u.first_name, u.surname, u.email AS lemail,
      (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id)::int AS members,
      (SELECT COUNT(*) FROM club_follows f WHERE f.club_id = c.id)::int AS followers
    FROM clubs c LEFT JOIN users u ON u.id = c.leader_id
    WHERE c.status = 'active' AND c.kind = ${t}
      AND (${like} = '%%' OR lower(c.name) LIKE ${like} OR lower(COALESCE(c.email,'')) LIKE ${like}
           OR lower(COALESCE(u.first_name,'')) LIKE ${like} OR lower(COALESCE(u.email,'')) LIKE ${like})
    ORDER BY c.created_at DESC LIMIT 51 OFFSET ${(pg - 1) * 50}`;
  const sup = user.role === "superadmin";
  const more = rows.length > 50;
  const href = (x, p) => `/admin/users?${new URLSearchParams({ ...(x ? { tab: x } : {}), ...(q ? { q } : {}), ...(p > 1 ? { page: p } : {}) })}`;
  const org = t === "org";
  return (
    <>
      <Head user={user} title="Хэрэглэгчид" sub={org ? `Нийт ${k.org} байгууллага` : `Нийт ${k.club} клуб`} search="/admin/users" q={q} hidden={{ tab: t }} />
      <Flash ok={ok} error={error} />
      <div className="adm-bar">
        <Tabs cur={t} href={(x) => href(x)} tabs={tabs.map(([x, l]) => [x, l, k[x]])} />
      </div>
      <section className="adm-card flush">
        {rows.length === 0 ? (
          <p className="adm-empty">{org ? "Байгууллага олдсонгүй." : "Клуб олдсонгүй."}</p>
        ) : (
          <table className="adm-table">
            <thead><tr><th>{org ? "Байгууллага" : "Клуб"}</th><th>{org ? "Админ" : "Удирдагч"}</th><th>{org ? "Чиглэл" : "Төрөл"}</th>{!org && <th>Гишүүн</th>}<th>Дагагч</th><th>Бүртгүүлсэн</th><th></th></tr></thead>
            <tbody>
              {rows.slice(0, 50).map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="adm-user">
                      <Avatar user={{ id: c.id, first_name: c.name, avatar: c.avatar }} size={32} />
                      <span><b>{c.name}</b>{sup && c.email && <small>{c.email}</small>}</span>
                    </span>
                  </td>
                  <td>{c.lid ? <Link href={`/admin/users/${c.lid}`}>{who(c)}</Link> : "-"}{sup && c.lemail && <small className="adm-note">{c.lemail}</small>}</td>
                  <td>{(org ? splitTags(c.field).join(", ") : c.club_type) || "-"}{c.city ? <small className="adm-note">{c.city}</small> : null}</td>
                  {!org && <td>{c.members}</td>}
                  <td>{c.followers}</td>
                  <td>{fmtDate(c.created_at)}</td>
                  <td className="adm-right"><Link href={`/${org ? "org" : "club"}/${c.id}`} className="adm-btn">Харах</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {(pg > 1 || more) && (
        <div className="adm-pager">
          {pg > 1 && <a href={href(t, pg - 1)} className="adm-btn">← Өмнөх</a>}
          <span>{pg}-р хуудас</span>
          {more && <a href={href(t, pg + 1)} className="adm-btn">Дараах →</a>}
        </div>
      )}
    </>
  );
}

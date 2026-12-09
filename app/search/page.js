import { splitTags } from "@/lib/clubs-shared";
import Link from "next/link";
import { sql, ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { levelFor } from "@/lib/levels";
import { toggleFollow } from "../posts/actions";
import Shell from "../components/Shell";
import DictAdd from "../components/DictAdd";
import { Avatar, fmtK, followingSet } from "../components/Bits";
import { Hl, snippet, Cover, Byline } from "../components/Cards";
import { NODES } from "@/lib/tree";

export const dynamic = "force-dynamic";
export const metadata = { title: "Хайлт | Science Spark" };

// Figma 620:472 · Хайлт · Үр дүн, 620:856 · Хайлт · Үр дүнгүй
const TABS = [
  ["all", "Бүгд"],
  ["article", "Нийтлэл"],
  ["news", "Мэдээ"],
  ["qa", "Асуулт"],
  ["event", "Эвент"],
  ["ann", "Зарлал"],
  ["dict", "Толь"],
  ["user", "Хэрэглэгч"],
  ["club", "Клуб, байгууллага"],
];
const KIND_OF = { Нийтлэл: "article", Мэдээ: "news", Асуулт: "qa", Бодрол: "qa", Эвент: "event", Зарлал: "ann", Үг: "dict" };
const SECTION = { article: "Нийтлэл", news: "Мэдээ", qa: "Асуулт", event: "Эвент", ann: "Зарлал", dict: "Толь", user: "Хэрэглэгч", club: "Клуб, байгууллага" };
const PREVIEW = { article: 4, news: 2, qa: 3, event: 2, ann: 2, dict: 4, user: 2, club: 4 };
function Head({ k, n, more, href }) {
  return (
    <div className="sr-head">
      <h2>{SECTION[k]}</h2>
      <em>{n}</em>
      <span className="ss-grow" />
      {more && <Link href={href}>Бүгдийг харах →</Link>}
    </div>
  );
}

export default async function SearchPage({ searchParams }) {
  const user = await getUser();
  const { q = "", type = "all" } = await searchParams;
  const term = String(q).trim().slice(0, 100);
  const tab = TABS.some(([k]) => k === type) ? type : "all";
  await ensureSchema();
  let posts = [];
  let people = [];
  let clubs = [];
  if (term) {
    const like = `%${term.replace(/[%_\\]/g, "\\$&")}%`;
    posts = await sql`
      SELECT p.id, p.kind, p.title, p.body, p.image_id, p.created_at, p.author_id, p.meta,
             u.initial, u.first_name, u.avatar_id AS avatar,
             (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id)::int AS answers,
             (p.title ILIKE ${like})::int AS in_title
      FROM posts p JOIN users u ON u.id = p.author_id
      WHERE p.status = 'published' AND p.club_id IS NULL AND (p.title ILIKE ${like} OR p.body ILIKE ${like}
        OR (p.kind = 'Үг' AND (p.meta->>'en' ILIKE ${like} OR p.meta->>'ru' ILIKE ${like})))
      ORDER BY in_title DESC, p.created_at DESC LIMIT 100`;
    people = await sql`
      SELECT u.id, u.initial, u.first_name, u.avatar_id AS avatar,
             COALESCE((SELECT SUM(delta) FROM points_ledger WHERE user_id = u.id), 0)::int AS points,
             (SELECT COUNT(*) FROM posts WHERE author_id = u.id AND status = 'published')::int AS posts,
             (SELECT COUNT(*) FROM follows WHERE followee_id = u.id)::int AS followers
      FROM users u
      WHERE u.first_name ILIKE ${like} OR u.surname ILIKE ${like} OR (u.initial || '.' || u.first_name) ILIKE ${like}
      ORDER BY points DESC LIMIT 20`;
    // Клуб, байгууллага: нэр, тайлбар, үйл ажиллагааны чиглэлээр
    clubs = await sql`
      SELECT c.id, c.kind, c.name, c.logo_id AS avatar, c.field, c.city, c.club_type,
             (SELECT COUNT(*) FROM club_follows f WHERE f.club_id = c.id)::int AS followers,
             (c.name ILIKE ${like})::int AS in_name
      FROM clubs c
      WHERE c.status = 'active' AND (c.name ILIKE ${like} OR c.about ILIKE ${like} OR c.field ILIKE ${like} OR c.specs ILIKE ${like})
      ORDER BY in_name DESC, followers DESC LIMIT 20`;
  }
  const following = await followingSet(user);
  const cats = term ? [...NODES.values()].filter((n) => n.path && n.name.toLowerCase().includes(term.toLowerCase())).slice(0, 8) : [];
  const groups = { article: [], news: [], qa: [], event: [], ann: [], dict: [], user: people, club: clubs };
  for (const p of posts) groups[KIND_OF[p.kind] || "article"].push(p);
  const total = posts.length + people.length + clubs.length;
  const count = (k) => (k === "all" ? total : groups[k].length);
  const show = (k) => (tab === "all" ? groups[k].slice(0, PREVIEW[k]) : groups[k]);
  const visible = (k) => (tab === "all" || tab === k) && groups[k].length > 0;
  const href = (k) => `/search?q=${encodeURIComponent(term)}${k === "all" ? "" : `&type=${k}`}`;
  const head = (k) => <Head k={k} n={groups[k].length} more={tab === "all" && groups[k].length > PREVIEW[k]} href={href(k)} />;

  return (
    <Shell user={user} header="nav">
      <form action="/search" method="get" className="sr-bar" role="search">
        <img className="ic" src="/icons/search.svg" width={18} height={18} alt="" />
        <input name="q" defaultValue={term} placeholder="Нийтлэл, асуулт, хэрэглэгч, клуб, байгууллага хайх…" aria-label="Хайх" autoFocus={!term} />
        {tab !== "all" && <input type="hidden" name="type" value={tab} />}
      </form>

      {term && cats.length > 0 && (
        <div className="sr-cats">
          <span>Мод:</span>
          {cats.map((c) => <Link key={c.path} href={`/tree/${c.path}`}><Hl text={c.name} term={term} /></Link>)}
        </div>
      )}
      {term && total > 0 && (
        <>
          <nav className="sr-tabs" aria-label="Төрөл">
            {TABS.filter(([k]) => k === "all" || count(k) > 0).map(([k, name]) => (
              <Link key={k} href={href(k)} className={tab === k ? "on" : ""}>{name} {count(k)}</Link>
            ))}
          </nav>
          <p className="sr-count">{tab === "all" ? total : count(tab)} үр дүн: "{term}"</p>
        </>
      )}

      {term && total === 0 && (
        <div className="sr-empty">
          <span className="sr-empty-ic"><img className="ic" src="/icons/search.svg" width={22} height={22} alt="" /></span>
          <b>Үр дүн олдсонгүй</b>
          <p>"{term}" хайлтаар юу ч олдсонгүй. Өөр түлхүүр үгээр хайх эсвэл асуулт асууж үзээрэй.</p>
          <div>
            <Link href={user ? "/?compose=Асуулт" : "/login"} className="sr-btn">Асуулт асуух</Link>
            <DictAdd className="sr-btn ghost" label="Үг Толь-д санал болгох" loggedIn={!!user} />
          </div>
        </div>
      )}

      {!term && (
        <div className="sr-empty">
          <span className="sr-empty-ic"><img className="ic" src="/icons/search.svg" width={22} height={22} alt="" /></span>
          <b>Юу хайх вэ?</b>
          <p>Нийтлэл, мэдээ, асуулт, эвент, зарлал, Толь-ийн нэр томьёо, хэрэглэгч, клуб, байгууллагаас хайна.</p>
        </div>
      )}

      {visible("article") && (
        <section className="sr-sec">
          {head("article")}
          <div className="sr-grid4">
            {show("article").map((p) => (
              <Link key={p.id} href={`/post/${p.id}`} className="sr-card">
                <Cover p={p} cls="top" />
                <span className="sr-body">
                  <b className="sr-title"><Hl text={p.title} term={term} /></b>
                  <span className="sr-text"><Hl text={snippet(p.body, term)} term={term} /></span>
                  <Byline p={p} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {["news", "event", "ann"].filter(visible).map((k) => (
        <section key={k} className="sr-sec">
          {head(k)}
          <div className="sr-grid2">
            {show(k).map((p) => (
              <Link key={p.id} href={`/post/${p.id}`} className="sr-card row">
                <Cover p={p} cls="side" />
                <span className="sr-body">
                  <b className="sr-title"><Hl text={p.title} term={term} /></b>
                  <span className="sr-text"><Hl text={snippet(p.body, term, 110)} term={term} /></span>
                  <Byline p={p} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      {visible("qa") && (
        <section className="sr-sec">
          {head("qa")}
          <div className="sr-list">
            {show("qa").map((p) => (
              <Link key={p.id} href={`/post/${p.id}${["Асуулт", "Бодрол"].includes(p.kind) ? "#comments" : ""}`} className="sr-q">
                <span className="sr-qic" aria-hidden="true">{p.kind === "Асуулт" ? "?" : "!"}</span>
                <span className="sr-qtext">
                  <b><Hl text={snippet(p.body, term, 120)} term={term} /></b>
                  <small>{p.initial}.{p.first_name}, {fmtDate(p.created_at)}{p.kind === "Бодрол" ? ", Бодрол" : ""}</small>
                </span>
                <em>{p.answers} {p.kind === "Асуулт" ? "хариулт" : "сэтгэгдэл"}</em>
              </Link>
            ))}
          </div>
        </section>
      )}

      {visible("dict") && (
        <section className="sr-sec">
          {head("dict")}
          <div className="sr-grid2">
            {show("dict").map((p) => (
              <Link key={p.id} href={`/post/${p.id}`} className="sr-term">
                <span className="sr-tsq">{(p.title || "?").charAt(0).toUpperCase()}</span>
                <span className="sr-utext">
                  <span className="sr-uname"><b><Hl text={p.title} term={term} /></b>{p.meta?.en && <em className="sr-en">EN: <Hl text={p.meta.en} term={term} /></em>}</span>
                  <small className="sr-tdef"><Hl text={snippet(p.body, term, 90)} term={term} /></small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {visible("user") && (
        <section className="sr-sec">
          {head("user")}
          <div className="sr-grid2">
            {show("user").map((u) => {
              const lv = levelFor(u.points);
              const mine = user && user.id === u.id;
              const isF = following?.has(u.id);
              return (
                <div key={u.id} className="sr-user">
                  <Link href={`/u/${u.id}`} className="sr-uav"><Avatar user={{ id: u.id, first_name: u.first_name, avatar: u.avatar }} size={44} /></Link>
                  <span className="sr-utext">
                    <span className="sr-uname">
                      <Link href={`/u/${u.id}`}><Hl text={u.first_name ? `${u.initial}.${u.first_name}` : "Шинэ хэрэглэгч"} term={term} /></Link>
                      <em className="sr-lv">Түвшин {lv.n}, {lv.name}</em>
                    </span>
                    <small>{fmtK(u.points)} оч, {u.posts} нийтлэл, {u.followers} дагагч</small>
                  </span>
                  {!mine && (user ? (
                    <form action={toggleFollow}>
                      <input type="hidden" name="user_id" value={u.id} />
                      <button type="submit" className={"sr-btn" + (isF ? " ghost" : "")}>{isF ? "Дагаж байна" : "Дагах"}</button>
                    </form>
                  ) : (
                    <Link href="/login" className="sr-btn">Дагах</Link>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {visible("club") && (
        <section className="sr-sec">
          {head("club")}
          <div className="sr-grid2">
            {show("club").map((c) => {
              const url = `/${c.kind === "org" ? "org" : "club"}/${c.id}`;
              return (
                <div key={c.id} className="sr-user">
                  <Link href={url} className="sr-uav"><Avatar user={{ id: c.id, first_name: c.name, avatar: c.avatar }} size={44} /></Link>
                  <span className="sr-utext">
                    <span className="sr-uname">
                      <Link href={url}><Hl text={c.name} term={term} /></Link>
                      <em className="sr-lv">{c.kind === "org" ? "Байгууллага" : "Клуб"}</em>
                    </span>
                    <small>{[c.kind === "org" ? splitTags(c.field).join(", ") : c.club_type, c.city, `${c.followers} дагагч`].filter(Boolean).join(", ")}</small>
                  </span>
                  <Link href={url} className="sr-btn ghost">Харах</Link>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </Shell>
  );
}

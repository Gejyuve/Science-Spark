import Link from "next/link";
import crypto from "node:crypto";
import { getUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import Shell from "./components/Shell";
import PostCard from "./components/PostCard";
import { followingSet } from "./components/Bits";
import { clubFollowSet } from "@/lib/clubs";
import ScrollActive from "./components/ScrollActive";
import { fmtMnt } from "@/lib/money";
import { withTopComments } from "@/lib/top-comments";
import { withVideos, mixVideos } from "@/lib/video";
import { showcaseData } from "@/lib/magazine";
import Showcase from "./magazine/Showcase";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }) {
  const { tab, compose, error, f, b } = await searchParams;
  const qa = f === "qa"; // Асуулт ба бодрол · сүүлд орсноор
  // «Хэн юу гэв?» доторх шүүлтүүр: open = хариулт хүлээж буй шагналтай асуулт, big = бүх шагналтай асуулт дүнгээр нь
  const bq = qa && ["open", "big"].includes(b) ? b : "";
  const ann = f === "ann"; // Зарлалууд
  const art = f === "art"; // Нийтлэл
  const news = f === "news"; // Мэдээ
  const club = f === "club"; // Клуб: даалгавар, тайлан
  const top = f === "top"; // Сонгосон хугацаанд хамгийн их оч авсан
  const rand = f === "rand"; // Санамсаргүй: хэрэглэгч бүрт, дарах бүрт өөр дараалал
  const seed = crypto.randomUUID();
  const following = tab === "following";
  let user = null;
  let posts = [];
  let counts = { all: 0, following: 0, top: 0, qa: 0, ann: 0, art: 0, news: 0, club: 0 };
  let bqCounts = { open: 0, total: 0 };
  try {
    user = await getUser();
    await ensureSchema();
    posts = await sql`
      -- Хамгийн тод: очийг нэг удаа нийлүүлнэ (нийтлэл бүрт тусад нь тоолохгүй)
      WITH win AS (
        SELECT s.post_id, COUNT(*)::int AS n FROM sparks s
        WHERE ${top}::boolean
        GROUP BY s.post_id
      )
      SELECT p.id, p.author_id, p.kind, p.title, p.subtitle, p.body, p.meta, p.image_id, p.views, p.created_at, p.category, u.initial, u.first_name, u.avatar_id AS avatar,
        p.club_id, cl.name AS club_name, cl.logo_id AS club_logo, cl.kind AS club_kind,
        CASE WHEN p.club_id IS NOT NULL THEN (SELECT COUNT(*) FROM club_follows cf WHERE cf.club_id = p.club_id)::int END AS club_followers,
        CASE WHEN p.club_id IS NOT NULL THEN (COALESCE((SELECT SUM(l.delta) FROM points_ledger l JOIN club_members m ON m.user_id = l.user_id WHERE m.club_id = p.club_id), 0)
          + COALESCE((SELECT SUM(k.delta) FROM club_points k WHERE k.club_id = p.club_id), 0))::int END AS club_points,
        (p.club_id IS NOT NULL AND EXISTS (SELECT 1 FROM club_members cm WHERE cm.club_id = p.club_id AND cm.user_id = ${user ? user.id : 0})) AS own_club,
        (SELECT COUNT(*) FROM sparks WHERE post_id = p.id)::int AS sparks,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id)::int AS comments,
        COALESCE((SELECT SUM(delta) FROM points_ledger WHERE user_id = u.id), 0)::int AS author_points,
        (SELECT COUNT(*) FROM follows WHERE followee_id = u.id)::int AS author_followers,
        EXISTS (SELECT 1 FROM saves WHERE post_id = p.id AND user_id = ${user ? user.id : 0}) AS saved,
        EXISTS (SELECT 1 FROM sparks WHERE post_id = p.id AND user_id = ${user ? user.id : 0}) AS sparked,
        bq.amount AS bounty_amount, bq.status AS bounty_status
      FROM posts p JOIN users u ON u.id = p.author_id
      LEFT JOIN clubs cl ON cl.id = p.club_id
      LEFT JOIN bounties bq ON bq.post_id = p.id AND bq.status IN ('open', 'awarded')
      LEFT JOIN win ON win.post_id = p.id
      WHERE p.status = 'published' AND p.kind <> 'Үг'
        AND (NOT ${qa}::boolean OR p.kind IN ('Асуулт', 'Бодрол'))
        AND (NOT ${ann}::boolean OR p.kind = 'Зарлал')
        AND (NOT ${art}::boolean OR p.kind = 'Нийтлэл')
        AND (NOT ${news}::boolean OR p.kind = 'Мэдээ')
        AND (NOT ${club}::boolean OR p.kind IN ('Даалгавар', 'Тайлан'))
        AND (${bq} = '' OR bq.status = 'open' OR (${bq} = 'big' AND bq.status IS NOT NULL))
        -- Хамгийн тод: оч авсан контент л гарна
        AND (NOT ${top}::boolean OR win.post_id IS NOT NULL)
        AND (${!following || !user}::boolean OR p.author_id IN
             (SELECT followee_id FROM follows WHERE follower_id = ${user ? user.id : 0}))
      ORDER BY
        -- Санамсаргүй: үзээгүй контент нь эхэнд, дотроо холилдсон
        CASE WHEN ${rand}::boolean THEN EXISTS (SELECT 1 FROM post_views v WHERE v.post_id = p.id AND v.viewer = ${user ? "u:" + user.id : ""}) END ASC NULLS LAST,
        CASE WHEN ${rand}::boolean THEN md5(p.id::text || ${seed}) END ASC NULLS LAST,
        CASE WHEN ${top}::boolean THEN win.n END DESC NULLS LAST,
        CASE WHEN ${top}::boolean THEN (SELECT COUNT(*) FROM sparks WHERE post_id = p.id) END DESC NULLS LAST,
        CASE WHEN ${bq} = 'big' THEN bq.amount END DESC NULLS LAST,
        p.created_at DESC
      LIMIT 30`;
    await withTopComments(posts);
    await withVideos(posts, user);
    // «Бүгд» урсгалд хэрэглэгчийн үзээгүй видеог 5 карт тутамд санал болгоно
    if (!qa && !top && !ann && !art && !news && !club && !following && !rand) posts = await mixVideos(posts, user).catch(() => posts);
    // Шүүлтүүр бүрийн нийт контентын тоо
    const [c] = await sql`
      SELECT
        COUNT(*)::int AS all,
        COUNT(*) FILTER (WHERE p.author_id IN (SELECT followee_id FROM follows WHERE follower_id = ${user ? user.id : 0}))::int AS following,
        (SELECT COUNT(DISTINCT s.post_id) FROM sparks s JOIN posts sp ON sp.id = s.post_id
         WHERE sp.status = 'published' AND sp.kind <> 'Үг')::int AS top,
        COUNT(*) FILTER (WHERE p.kind IN ('Асуулт', 'Бодрол'))::int AS qa,
        COUNT(*) FILTER (WHERE p.kind = 'Зарлал')::int AS ann,
        COUNT(*) FILTER (WHERE p.kind = 'Нийтлэл')::int AS art,
        COUNT(*) FILTER (WHERE p.kind = 'Мэдээ')::int AS news,
        COUNT(*) FILTER (WHERE p.kind IN ('Даалгавар', 'Тайлан'))::int AS club
      FROM posts p WHERE p.status = 'published' AND p.kind <> 'Үг'`;
    counts = c;
    if (qa) {
      const [x] = await sql`
        SELECT COUNT(*) FILTER (WHERE b.status = 'open')::int AS open, COALESCE(SUM(b.amount), 0)::bigint AS total
        FROM bounties b JOIN posts p ON p.id = b.post_id AND p.status = 'published'
        WHERE b.status IN ('open', 'awarded')`;
      bqCounts = { open: x.open, total: Number(x.total) };
    }
  } catch (e) {
    // Өгөгдлийн сан холбогдоогүй үед нүүр хуудас хэвийн нээгдэнэ
  }

  // Цагийн товч (хамгийн сүүлийн) нь үндсэн урсгал тул өөр шүүлтүүр сонгоогүй үед дарагдсан байна
  const latest = !qa && !top && !rand && !ann && !art && !news && !club && !following;
  const followSet = await followingSet(user);
  const clubFollows = posts.some((p) => p.club_id) ? await clubFollowSet(user) : null;
  // Сэтгүүлийн 3D үзэсгэлэн: зөвхөн үндсэн урсгалын дээд талд
  const mag = latest ? await showcaseData(user).catch(() => null) : null;
  return (
    <Shell user={user} active={qa ? "qa" : top ? "top" : rand ? "rand" : "/"} compose={["Асуулт", "share", "Бодрол", "Эвент", "Зарлал"].includes(compose) ? compose : null} composeError={error}>
      {mag?.issues.length > 0 && <Showcase issues={mag.issues} loggedIn={!!user} wallet={mag.wallet} />}
      {(
        <nav className="ss-filters" aria-label="Шүүлтүүр">
          <div className="ss-fscroll">
            {[
              ["all", "", "Бүгд", counts.all],
              ["ann", "f=ann", "Гоё юм дуулгая", counts.ann],
              ["top", "f=top", "Хамгийн тод", counts.top],
              ["qa", "f=qa", "Хэн юу гэв?", counts.qa],
              ["art", "f=art", "Чанартай юм унш", counts.art],
              ["news", "f=news", "Мэдээгүй өнгөрөв өө!", counts.news],
              ["club", "f=club", "Клуб", counts.club],
              ["following", user ? "tab=following" : null, "Дагаж буй", user ? counts.following : null],
            ].map(([k, q, label, n]) => {
              const on = k === "all" ? latest : k === "following" ? following && !!user : k === "top" ? top : k === "ann" ? ann : k === "art" ? art : k === "news" ? news : k === "club" ? club : qa;
              const href = q === null ? "/login" : q ? `/?${q}` : "/";
              return (
                <Link key={k} href={href} className={on ? "on" : ""}>
                  {label}{n !== null && <em>{n}</em>}
                </Link>
              );
            })}
          </div>
          <ScrollActive selector=".ss-fscroll a.on" dep={`${f}|${tab}`} />
          <Link href={`/?f=rand&r=${seed.slice(0, 8)}`} prefetch={false} className={"ss-dice" + (rand ? " on" : "")} title="Сэгсрээд өг" aria-label="Сэгсрээд өг">
            <img className={rand ? "" : "ic"} src="/icons/dice.svg" width={20} height={20} alt="" />
          </Link>
          <Link href="/" className={"ss-dice ss-latest" + (latest ? " on" : "")} title="Хамгийн сүүлийн" aria-label="Хамгийн сүүлийн" aria-pressed={latest}>
            <img className={latest ? "" : "ic"} src="/icons/f_clock.svg" width={19} height={19} alt="" />
          </Link>
        </nav>
      )}
      {qa && (
        <nav className="bq-filters" aria-label="Шагналтай асуулт">
          <Link href={bq === "open" ? "/?f=qa" : "/?f=qa&b=open"} className={bq === "open" ? "on" : ""} title="Хариулт хүлээж буй шагналтай асуултууд">
            🏆 Шагналтай<em>{bqCounts.open}</em>
          </Link>
          <Link href={bq === "big" ? "/?f=qa" : "/?f=qa&b=big"} className={bq === "big" ? "on" : ""} title="Бүх шагналтай асуулт, шагналын дүнгээр нь">
            Шагналын хэмжээгээр<em>{fmtMnt(bqCounts.total)}</em>
          </Link>
        </nav>
      )}
      {posts.length === 0 && (
        <div className="ss-card">
          <p className="ss-empty">
            {bq
              ? "Одоохондоо хариулт хүлээж буй шагналтай асуулт алга. Асуултаа шагналтай асууж, мэдлэгтэй хүмүүсийг урамшуулаарай 🏆"
              : qa
              ? "Одоохондоо асуулт, бодрол алга. Эхнийхийг нь та асуугаарай ✦"
              : following && user
              ? "Дагаж буй хүмүүсийн нийтлэл алга. Сонирхолтой хүмүүсийг дагаарай."
              : !latest && !rand
              ? "Энд одоохондоо контент алга."
              : "Одоохондоо нийтлэл алга. Эхний очийг та асаагаарай ✦"}
          </p>
        </div>
      )}
      {posts.map((p) => (
        <PostCard key={(p.suggested ? "s" : "") + p.id} p={p} viewer={user} following={followSet} clubFollows={clubFollows} />
      ))}
    </Shell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { publishDueWorld } from "@/lib/world";
import { fixOldCovers } from "@/lib/cover-fix";
import ThemeToggle from "./ThemeToggle";
import ProfileAction from "./ProfileAction";
import { DrawerHost, DrawerClose } from "./Drawer";
import Composer from "./Composer";
import { actingAs } from "@/lib/acting";
import { switchAs } from "../clubs/actions";
import { switchBot } from "../admin/bots/actions";
import { listBots } from "@/lib/bots";
import TopNav, { NavRow } from "./TopNav";
import { logout } from "../auth/actions";
import { markAllRead } from "../posts/actions";
import NotifMenu from "./NotifMenu";
import { NotifList } from "./Notif";
import { sql } from "@/lib/db";
import { displayName, needsName, isStaff, isAdmin, isSuperAdmin, isPremium } from "@/lib/auth";
import { unreadCount, listNotifications } from "@/lib/notify";
import { levelFor } from "@/lib/levels";
import { walletBalance } from "@/lib/money";
import { Avatar, Stat, Person, NameBadges, followingSet } from "./Bits";
import { ClubPerson, ClubAv } from "./ClubBits";
import { hotClubs, clubFollowSet, membershipOf } from "@/lib/clubs";
import { chatUnread } from "@/lib/chat";
import { NAV } from "./navItems";
import { loadSettings } from "@/lib/settings";
import { VIDEO_PUBLIC } from "@/lib/video-shared";
import { MAGAZINE_PUBLIC } from "@/lib/magazine-shared";
import { MERCHANT_OPEN } from "@/lib/merchant-shared";

const I = (name, size = 22, alt = "") => (
  <img className={/^(flame|chev|logo)$/.test(name) ? "" : "ic"} src={`/icons/${name}.svg`} width={size} height={size} alt={alt} />
);

// Редакцийн товч баруун цэсний профайлын товчнуудын дунд: редакцийн админд «Хянах», супер админд «Админ» (бүх эрх)
async function StaffAction({ user }) {
  if (!isStaff(user)) return null;
  const pending = await sql`SELECT COUNT(*)::int AS n FROM posts WHERE status = 'pending' AND author_id <> ${user.id}`
    .then((r) => r[0].n)
    .catch(() => 0);
  const badge = pending > 0 && <em className="ss-badge red">{pending > 99 ? "99+" : pending}</em>;
  const sup = isSuperAdmin(user);
  return (
    <Link href={sup ? "/admin" : "/admin/content"} className="ss-action">
      {I(sup ? "crown" : "shield", 18)}<span>{sup ? "Админ" : "Хянах"}</span>{badge}{I("arrow", 14)}
    </Link>
  );
}

function Sidebar({ user, active, side }) {
  // Идэвхгүй («Тун удахгүй») хуудсууд зөвхөн супер админд харагдана
  const soon = isSuperAdmin(user);
  return (
    <aside className={"ss-side" + (side ? " has-side" : "")}>
      <div className="ss-dhead"><Link href="/" className="ss-dlogo"><img src="/icons/logo.svg" width={40} height={40} alt="Science Spark" /></Link><span className="ss-grow" /><ThemeToggle /><DrawerClose /></div>
      <Link href="/" className="ss-brand" aria-label="Science Spark, Нүүр">
        <img className="ss-brand-logo light" src="/icons/lockup-light.png" width={600} height={110} alt="Science Spark" />
        <img className="ss-brand-logo dark" src="/icons/lockup-dark.png" width={600} height={110} alt="" />
        <i className="ss-slogan" role="img" aria-label="Ignited by gejyuve" />
      </Link>
      <form action="/search" method="get" className="ss-search">
        {I("search", 18)}
        <input name="q" placeholder="Хайх" aria-label="Хайх" />
      </form>
      {/* Нийтлэл, мэдээний хуудас: цэсийн оронд гарчгийн жагсаалт (утасны хүрээнд цэс хэвээрээ) */}
      {side && <div className="ss-sideslot">{side}</div>}
      <nav className="ss-nav">
        {NAV.filter((n) => (n.href && (!n.superOnly || ({ video: VIDEO_PUBLIC, magazine: MAGAZINE_PUBLIC, market: MERCHANT_OPEN })[n.superOnly])) || soon).map((n) =>
          n.href ? (
            <Link key={n.label} href={n.href} className={"ss-nav-item" + (active === n.href ? " on" : "")}>
              {I(n.icon, 24)}
              <span>{n.label}</span>
            </Link>
          ) : (
            <span key={n.label} className="ss-nav-item soon" title="Тун удахгүй">
              {I(n.icon, 24)}
              <span>{n.label}</span>
            </span>
          )
        )}
        {soon && (
          <span className="ss-projects soon" title="Тун удахгүй">
            <span className="emoji">🔥💯</span>
            <span>Төслүүд</span>
          </span>
        )}
      </nav>
      <div className="ss-grow" />
      <ThemeToggle />
    </aside>
  );
}

async function Header({ user, compact, compose, composeError, active, acting }) {
  // Асуултад шагнал тавихад хэтэвчний үлдэгдлийг харуулна
  const wallet = user && !compact ? await walletBalance(user.id).catch(() => 0) : 0;
  // Баруун цэсээр клуб, байгууллагын хаяг руу шилжсэн бол бичих самбар тэдний нэрээр нийтэлнэ
  const ent = acting?.entity;
  const write = (kind) => (user ? `/write${kind ? `?kind=${encodeURIComponent(kind)}` : ""}` : "/login");
  return (
    <header className={"ss-header" + (compact ? " compact" : "")}>
      <NavRow active={active} menu me={user ? <Avatar user={user} size={34} /> : <img src="/icons/flamew.svg" width={20} height={20} alt="" />} />
      {!compact && <Composer loggedIn={!!user} me={user ? <Avatar user={user} size={32} /> : null} initial={compose} error={composeError} wallet={wallet}
        as={acting?.as || null} club={ent ? { name: ent.name } : null} clubAv={ent ? <ClubAv c={ent} size={32} /> : null} />}
    </header>
  );
}

// «Асаж буй оч», «Гялбаж буй клубүүд» бүх хэрэглэгчид ижил тул сервер дээр 1 минут хадгална
const RAIL_TTL = 60000;
let railCache = { at: 0, data: null };
async function railLists() {
  if (railCache.data && Date.now() - railCache.at < RAIL_TTL) return railCache.data;
  const [top, clubs] = await Promise.all([
    sql`
      SELECT u.id, u.initial, u.first_name, u.avatar_id AS avatar, SUM(l.delta)::int AS points,
             (SELECT COUNT(*) FROM follows f WHERE f.followee_id = u.id)::int AS followers
      FROM points_ledger l JOIN users u ON u.id = l.user_id
      GROUP BY u.id HAVING SUM(l.delta) > 0
      ORDER BY points DESC LIMIT 5`,
    hotClubs(5).catch(() => []),
  ]);
  railCache = { at: Date.now(), data: { top, clubs } };
  return railCache.data;
}

// «Профайл солих»: дарахад өөрийн, удирддаг клуб, байгууллагын хаяг жижиг цонхонд гарна (баруун цэс)
// Супер админд нэмэлтээр бот хаягууд (зөвхөн түүнд харагдана; ботоор ажиллаж байхад ч)
function AsSwitch({ user, acting, bots }) {
  const { club, org, as, entity } = acting;
  if (!club && !org && !bots) return null;
  const op = user.operator;
  const rows = [
    op ? ["self", <Avatar user={op} size={36} />, displayName(op), "Өөрийн хаяг"] : ["me", <Avatar user={user} size={36} />, displayName(user), "Хувь хүн"],
    club && ["club", <ClubAv c={club} size={36} />, club.name, "Клуб"],
    org && ["org", <ClubAv c={org} size={36} />, org.name, "Байгууллага"],
    ...(bots || []).filter((b) => b.first_name).map((b) => [`bot${b.id}`, <Avatar user={b} size={36} />, displayName(b), b.unread > 0 ? `Бот, ${b.unread} шинэ мэдэгдэл` : "Бот"]),
  ].filter(Boolean);
  const cur = op ? `bot${user.id}` : as || "me";
  return (
    <NotifMenu label="Профайл солих" popClass="as-pop" hover={false} closeOnSubmit
      trigger={<>{entity ? <ClubAv c={entity} size={18} /> : I("swap", 18)}<span>{entity ? <>Профайл солих<small className="ss-as-cur">{entity.name}</small></> : "Профайл солих"}</span>{I("arrow", 14)}</>}>
      <div className="nf-head"><b>Профайл солих</b></div>
      {rows.map(([k, av, name, kind]) => (
        <form action={k.startsWith("bot") || k === "self" ? switchBot : switchAs} key={k}>
          <input type="hidden" name="to" value={k.startsWith("bot") ? k.slice(3) : k === "self" ? "" : k} />
          {k === "self" && <input type="hidden" name="next" value="/" />}
          <button type="submit" className={"as-row" + (k === cur ? " on" : "")} disabled={k === cur} aria-current={k === cur}>
            {av}<span><b>{name}</b><small>{kind}</small></span>
            {k === cur && <em>✓</em>}
          </button>
        </form>
      ))}
    </NotifMenu>
  );
}

// «Профайл» товчны сонголт: өөрийн профайл + гишүүн/удирддаг клуб, байгууллага (давхардалгүй)
function profileRows(user, acting, myClub) {
  const rows = [{ href: `/u/${user.id}`, av: <Avatar user={user} size={36} />, name: displayName(user), kind: "Хувь хүн" }];
  const seen = new Set();
  const add = (c, kind) => {
    if (!c || seen.has(Number(c.id))) return;
    seen.add(Number(c.id));
    rows.push({ href: `/${kind === "org" ? "org" : "club"}/${c.id}`, av: <ClubAv c={c} size={36} />, name: c.name, kind: kind === "org" ? "Байгууллага" : "Клуб" });
  };
  add(acting?.club, "club");
  if (myClub) add({ id: myClub.club_id, name: myClub.name, logo: myClub.logo }, myClub.kind);
  add(acting?.org, "org");
  return rows;
}

async function RightRail({ user, acting }) {
  const none = (v) => () => v;
  // Бие биеэсээ хамааралгүй асуулгуудыг зэрэг явуулна
  const [lists, following, clubFollows, followers, unread, notifs, chat, bots] = await Promise.all([
    railLists().catch(none({ top: [], clubs: [] })),
    followingSet(user),
    clubFollowSet(user),
    user ? sql`SELECT COUNT(*)::int AS n FROM follows WHERE followee_id = ${user.id}`.then((r) => r[0].n).catch(none(0)) : 0,
    user ? unreadCount(user.id) : 0,
    user ? listNotifications(user.id, { limit: 8 }).catch(none([])) : [],
    user
      ? membershipOf(user.id)
          .then(async (myClub) => ({ myClub, chatNew: myClub ? await chatUnread(user.id, myClub.club_id) : 0 }))
          .catch(none({ myClub: null, chatNew: 0 }))
      : { myClub: null, chatNew: 0 },
    isSuperAdmin(user?.operator || user) ? listBots().catch(none(null)) : null,
  ]);
  const { top, clubs } = lists;
  const { myClub, chatNew } = chat;

  return (
    <aside className="ss-right">
      <div className="ss-dhead right"><span className="ss-grow" /><DrawerClose /></div>
      {user ? (
        <div className="ss-panel">
          <Link href={`/u/${user.id}`} className="ss-person big">
            <Avatar user={user} size={40} />
            <div>
              <span className="ss-person-line"><b>{displayName(user)}</b><NameBadges points={user.points} supporter={isPremium(user)} seed={user.id} /></span>
              <Stat points={user.points} followers={followers} link={false} />
            </div>
          </Link>
          <div className="ss-actions">
            <ProfileAction id={user.id} rows={profileRows(user, acting, myClub)} />
            <AsSwitch user={user} acting={acting} bots={bots} />
            <NotifMenu trigger={<>{I("bell", 18)}<span>Мэдэгдэл</span>{unread > 0 && <em className="ss-badge red">{unread}</em>}{I("arrow", 14)}</>}>
              <div className="nf-head">
                <b>Мэдэгдэл</b>{unread > 0 && <em className="ss-badge red">{unread}</em>}
                <span className="ss-grow" />
                {unread > 0 && (
                  <form action={markAllRead}><button type="submit" className="nf-readall">✓ Бүгдийг уншсан</button></form>
                )}
              </div>
              <NotifList items={notifs} empty="Одоохондоо мэдэгдэл алга." />
              <Link href="/notifications" className="nf-all">Бүх мэдэгдлийг харах</Link>
            </NotifMenu>
            {myClub && (
              <Link href={`/club/${myClub.club_id}/chat`} className="ss-action" title={`${myClub.name}, Клубийн чат`}>
                {I("comment18", 18)}<span>Клубийн чат</span>{chatNew > 0 && <em className="ss-badge teal">{chatNew > 99 ? "99+" : chatNew}</em>}{I("arrow", 14)}
              </Link>
            )}
            <StaffAction user={user.operator || user} />
            <Link href="/wallet" className="ss-action">
              {I("wallet", 18)}<span>Хэтэвч</span>
              {I("arrow", 14)}
            </Link>
            <form action={logout}>
              <button type="submit" className="ss-action ss-logout">
                <img src="/icons/logout.svg" width={18} height={18} alt="" /><span>Гарах</span>
              </button>
            </form>
          </div>
        </div>
      ) : (
        <Link href="/login" className="ss-cta">
          {I("flame", 32)}
          <span>Асаах</span>
          {I("chev", 14)}
        </Link>
      )}

      <div className="ss-panel">
        <Link href="/san#board" className="ss-panel-title orange ss-panel-link">🔥 Асаж буй оч</Link>
        {top.length === 0 && <p className="muted">Одоохондоо оч цуглуулсан хүн алга.</p>}
        {top.map((t) => (
          <Person key={t.id} id={t.id} initial={t.initial} first_name={t.first_name} avatar={t.avatar} points={t.points} followers={t.followers} viewer={user} following={following} />
        ))}
      </div>

      <div className="ss-panel">
        <Link href="/clubs" className="ss-panel-title red cl-rail-title"><img src="/icons/clubstar.svg" width={20} height={20} alt="" />Гялбаж буй клубүүд</Link>
        {clubs.length === 0 && <p className="muted">Одоохондоо бүртгэлтэй клуб алга.</p>}
        {clubs.map((t) => (
          <ClubPerson key={t.id} c={t} viewer={user} follows={clubFollows} />
        ))}
      </div>

      <div className="ss-rfoot">
        <Link href="/help" className="ss-rhelp">{I("help", 14)}Тусламж</Link>
        <span>© 2019-2026 Гэж Юу Вэ?</span>
        <a href="https://launchpad.mn/products/science-spark" target="_blank" rel="noopener" className="ss-launchpad">
          <img src="https://launchpad.mn/badge/science-spark" alt="Science Spark on Launchpad.mn" width={232} height={54} loading="lazy" />
        </a>
      </div>
    </aside>
  );
}

export default async function Shell({ user, active, children, header = true, compose, composeError, side }) {
  if (needsName(user)) redirect("/profile/edit");
  // Цаг нь болсон товлосон «Дэлхий хаана» мэдээг нийтлэнэ (минутад нэг удаа, хариуг саатуулахгүй)
  after(() => publishDueWorld());
  after(() => fixOldCovers());
  const site = await loadSettings();
  // Засвар үйлчилгээний горим: редакцаас бусдад мэдэгдэл л харагдана
  if (site.maintenance && !isStaff(user)) {
    children = (
      <section className="ss-maint">
        <img src="/icons/logo.svg" width={64} height={64} alt="" />
        <h1>Сайт түр засвартай байна</h1>
        <p>Бид сайтыг илүү сайжруулж байна. Удахгүй эргэн уулзъя ✦</p>
        {!user && <a href="/login" className="ss-maint-login">Редакц нэвтрэх</a>}
      </section>
    );
  }
  const acting = await actingAs(user);
  return (
    <div className="ss-shell">
      <Sidebar user={user} active={active} side={side} />
      <main className="ss-main">
        {header === true ? (
          <Header user={user} compose={compose} composeError={composeError} active={active} acting={acting} />
        ) : (
          <header className="ss-header compact static"><NavRow active={active} menu me={user ? <Avatar user={user} size={34} /> : <img src="/icons/flamew.svg" width={20} height={20} alt="" />} /></header>
        )}
        {user?.operator && (
          <div className="ss-announce bot ss-botbar">
            <Avatar user={user} size={24} />
            <span>Та одоо <b>{displayName(user)}</b> ботоор ажиллаж байна. Үүнийг зөвхөн та харж байна.</span>
            <span className="ss-grow" />
            <form action={switchBot}><input type="hidden" name="next" value="/admin/bots" /><button type="submit">Өөртөө буцах</button></form>
          </div>
        )}
        {site.announcement && <p className="ss-announce">{site.announcement}</p>}
        {site.maintenance && isStaff(user) && <p className="ss-announce warn">Засвар үйлчилгээний горим асаалттай: зөвхөн редакц сайтыг харж байна.</p>}
        {children}
      </main>
      <RightRail user={user} acting={acting} />
      <DrawerHost />
    </div>
  );
}

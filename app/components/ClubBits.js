import Link from "next/link";
import { fmtK } from "./Bits";
import { AI_NOTE } from "@/lib/world-shared";
import { toggleClubFollow } from "../clubs/actions";

const COLORS = ["#37C3B3", "#5B8DEF", "#F59E0B", "#E5484D", "#8E6CEF", "#00A89B", "#EF6C9C"];

export function ClubAv({ c, size = 40 }) {
  if (c.logo) return <img className="ss-avatar" src={`/img/${c.logo}`} width={size} height={size} alt="" style={{ width: size, height: size, objectFit: "cover" }} />;
  return <span className="ss-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background: COLORS[(Number(c.id) || 0) % COLORS.length] }} aria-hidden="true">{(c.name || "?")[0]}</span>;
}

export function ClubFollow({ id, viewer, followed, org = false }) {
  const label = org ? "Байгууллагыг дагах" : "Клубийг дагах";
  if (!viewer) return <Link href="/login" className="ss-follow" title="Дагах" aria-label="Дагах">+</Link>;
  if (followed) return null;
  return (
    <form action={toggleClubFollow} className="ss-follow-form">
      <input type="hidden" name="club_id" value={id} />
      <button type="submit" className="ss-follow" title={label} aria-label={label}>+</button>
    </form>
  );
}

// Клубийн нэр + оч · дагагч + дагах товч (Figma «Club info»)
// «Дэлхий хаана»: албан бус (хиймэл оюунаар үүсгэсэн) хаягийн улбар шар дугуй робот тэмдэг, cursor ойртоход тайлбар гарна
export function WorldMark({ size = 18, className = "" }) {
  return (
    <span className={"ww-mark tip tip-l " + className} data-tip={AI_NOTE} tabIndex={0} aria-label={AI_NOTE}>
      {/* Цэвэр дугуй, дотор нь робот (чек биш: «баталгаажсан» гэж ойлгогдохгүйн тулд) */}
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <g fill="#fff">
          <rect x="11.3" y="5.6" width="1.4" height="2.2" rx="0.7" />
          <circle cx="12" cy="5.6" r="1.1" />
          <rect x="6.8" y="7.8" width="10.4" height="8.2" rx="2.4" />
          <rect x="5.2" y="10.6" width="1.2" height="2.8" rx="0.6" />
          <rect x="17.6" y="10.6" width="1.2" height="2.8" rx="0.6" />
        </g>
        <circle cx="9.9" cy="11.4" r="1.15" fill="currentColor" />
        <circle cx="14.1" cy="11.4" r="1.15" fill="currentColor" />
        <rect x="9.9" y="13.6" width="4.2" height="0.9" rx="0.45" fill="currentColor" />
      </svg>
    </span>
  );
}

// badge: true бол нэрийн хажууд WorldMark
export function ClubPerson({ c, viewer, follows, size = 40, points, noPoints = false, badge = null }) {
  const followed = !!follows?.has(c.id);
  const href = `/${c.kind === "org" ? "org" : "club"}/${c.id}`;
  return (
    <div className="ss-person">
      <Link href={href} className="ss-person-av"><ClubAv c={c} size={size} /></Link>
      <div>
        {badge ? (
          <span className="ww-namerow">
            <Link href={href} className="ss-person-name"><b>{c.name}</b></Link>
            <WorldMark />
          </span>
        ) : <Link href={href} className="ss-person-name"><b>{c.name}</b></Link>}
        <span className="ss-statrow">
          <span className="ss-stat">
            {!noPoints && <>
              <Link href="/och" className="ss-stat-och" title="Очны учир"><img src="/icons/spark.svg" width={16} height={16} alt="" /><span>{fmtK(points ?? c.points)}</span></Link>
              <i>·</i>
            </>}
            <span className={"ss-fol" + (followed ? " followed" : "")} title={followed ? "Та дагаж байна" : "Дагагч"}>
              <img src="/icons/followers.svg" width={13} height={13} alt="" /><span>{fmtK(c.followers)}</span>
            </span>
          </span>
          <ClubFollow id={c.id} viewer={viewer} followed={followed} org={c.kind === "org"} />
        </span>
      </div>
    </div>
  );
}

import Link from "next/link";
import { fmtK } from "./Bits";
import { AI_NOTE } from "@/lib/world-shared";
import { toggleClubFollow } from "../clubs/actions";

const COLORS = ["#37C3B3", "#5B8DEF", "#F59E0B", "#E5484D", "#8E6CEF", "#00A89B", "#EF6C9C"];

export function ClubAv({ c, size = 40 }) {
  if (c.logo) return <img className="ss-avatar" src={`/img/${c.logo}`} width={size} height={size} alt="" style={{ width: size, height: size, objectFit: "cover" }} />;
  return <span className="ss-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background: COLORS[(Number(c.id) || 0) % COLORS.length] }} aria-hidden="true">{(c.name || "?")[0]}</span>;
}

export function ClubFollow({ id, viewer, followed }) {
  if (!viewer) return <Link href="/login" className="ss-follow" title="Дагах" aria-label="Дагах">+</Link>;
  if (followed) return null;
  return (
    <form action={toggleClubFollow} className="ss-follow-form">
      <input type="hidden" name="club_id" value={id} />
      <button type="submit" className="ss-follow" title="Клубыг дагах" aria-label="Клубыг дагах">+</button>
    </form>
  );
}

// Клубийн нэр + оч · дагагч + дагах товч (Figma «Club info»)
// «Дэлхий хаана»: албан бус (хиймэл оюунаар үүсгэсэн) хаягийн улбар шар Sparkles тэмдэг, cursor ойртоход тайлбар гарна
export function WorldMark({ size = 16, className = "" }) {
  return (
    <span className={"ww-mark tip tip-l " + className} data-tip={AI_NOTE} tabIndex={0} aria-label={AI_NOTE}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 3.5 11.6 8a3 3 0 0 0 1.9 1.9L18 11.5l-4.5 1.6a3 3 0 0 0-1.9 1.9L10 19.5l-1.6-4.5a3 3 0 0 0-1.9-1.9L2 11.5l4.5-1.6A3 3 0 0 0 8.4 8Z" />
        <path d="M19 2.5v4M17 4.5h4M20 17v3M18.5 18.5h3" />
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
          <ClubFollow id={c.id} viewer={viewer} followed={followed} />
        </span>
      </div>
    </div>
  );
}

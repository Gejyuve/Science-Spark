import Link from "next/link";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { listWorldPosts, listWorldOrgs, worldCount, WORLD_TAG, UNOFFICIAL, PREPARED_BY } from "@/lib/world";
import Shell from "../components/Shell";
import PageHero from "../components/PageHero";
import { ArchiveRow } from "../components/Cards";
import { ClubAv } from "../components/ClubBits";

export const dynamic = "force-dynamic";
export const metadata = { title: `${WORLD_TAG} | Science Spark` };

// «Дэлхий хаана»: олон улсын байгууллагуудын мэдээний товчлол (албан бус хаягууд)
export default async function World({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  await ensureSchema();
  const limit = Math.min(300, Number(sp.n) || 20);
  const [rows, total, orgs] = await Promise.all([listWorldPosts({ limit }), worldCount(), listWorldOrgs()]);
  return (
    <Shell user={user} header="nav">
      <PageHero tone="news" title={WORLD_TAG} text={`Олон улсын байгууллагуудын сүүлийн мэдээ, товчоор. ${PREPARED_BY}.`} />
      {orgs.length > 0 && (
        <div className="ww-orgs">
          {orgs.map((o) => (
            <Link key={o.id} href={`/org/${o.id}`} className="ww-org"><ClubAv c={o} size={28} /><span>{o.name}</span></Link>
          ))}
        </div>
      )}
      <p className="ww-note ww-top"><b>{UNOFFICIAL}.</b> Эдгээр нь байгууллагуудын албан ёсны хаяг биш. Мэдээ бүр эх сурвалжийн холбоостой, редакцын админ хянасан.</p>
      {rows.length === 0 ? (
        <div className="sr-empty"><b>Одоохондоо мэдээ алга</b><p>Удахгүй нэмэгдэнэ ✦</p></div>
      ) : (
        <div className="ac-list">{rows.map((p) => <ArchiveRow key={p.id} p={p} />)}</div>
      )}
      {total > rows.length && <Link href={`/world?n=${limit + 20}`} className="tl-more" scroll={false}>Цааш үзэх</Link>}
    </Shell>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { loadEvent, canManage, listTypes, loadSeatMap } from "@/lib/tickets";
import { TIER_COLORS } from "@/lib/seatmap-shared";
import { saveSeatMap, deleteSeatMap } from "../../../../tickets/actions";
import Shell from "../../../../components/Shell";
import SeatEditor from "./SeatEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Суудлын зураглал · Science Spark", robots: { index: false } };

// Суперадмин: танхимын ширээ, суудлын зураглал (зохион байгуулагчийн хүсэлтээр засна)
export default async function SeatMapPage({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  const ev = await loadEvent(id);
  if (!ev) notFound();
  if (user.role !== "superadmin") redirect(canManage(user, ev) ? `/post/${ev.id}/tickets` : `/post/${ev.id}`);
  const [types, map] = await Promise.all([listTypes(ev.id), loadSeatMap(ev.id)]);
  const tiers = types.map((t, i) => ({ id: t.id, name: t.name, price: t.price, color: TIER_COLORS[i % TIER_COLORS.length] }));

  return (
    <Shell user={user} active="/events" header="nav">
      <div className="ss-card tk-man">
        <Link href={`/post/${ev.id}/tickets`} className="tk-back">← Тасалбар удирдах</Link>
        <h1>Суудлын зураглал · {ev.title}</h1>
        {sp.ok && <p className="tk-flash ok">{sp.ok}</p>}
        {sp.error && <p className="tk-flash bad">{sp.error}</p>}
        {!types.length ? (
          <p className="tk-muted">Эхлээд <Link href={`/post/${ev.id}/tickets#types`}>тасалбарын төрөл</Link> нээнэ үү (жишээ нь «Энгийн ширээ», «VIP»). Дараа нь ширээ бүрт төрлөө онооно.</p>
        ) : (
          <SeatEditor postId={ev.id} initial={map} tiers={tiers} action={saveSeatMap} />
        )}
        {map && (
          <form action={deleteSeatMap} className="se-del">
            <input type="hidden" name="post" value={ev.id} />
            <button className="evd-btn ghost danger">Зураглал устгах</button>
          </form>
        )}
      </div>
    </Shell>
  );
}

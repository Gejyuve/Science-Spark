import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fmtEventRange } from "@/lib/events";
import { loadEvent, loadSeatMap, listTypes, leftOf, saleOpen, seatState, canManage, eventCancelled } from "@/lib/tickets";
import { TIER_COLORS } from "@/lib/seatmap-shared";
import { pickSeats } from "../../../tickets/actions";
import Shell from "../../../components/Shell";
import SeatPicker from "./SeatPicker";

export const dynamic = "force-dynamic";
export const metadata = { title: "Суудал сонгох · Science Spark" };

// Ширээ, суудал сонгох хуудас
export default async function SeatsPage({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  await ensureSchema();
  const ev = await loadEvent(id);
  if (!ev || (ev.status !== "published" && !canManage(user, ev))) notFound();
  const map = await loadSeatMap(ev.id);
  if (!map) redirect(`/post/${ev.id}`);
  const [types, state] = await Promise.all([listTypes(ev.id), seatState(ev.id, user?.id || 0)]);
  const tiers = types.map((t, i) => ({ id: t.id, name: t.name, price: t.price, color: TIER_COLORS[i % TIER_COLORS.length], open: saleOpen(t, ev) && leftOf(t) > 0, left: leftOf(t) }));

  return (
    <Shell user={user} active="/events" header="nav">
      <div className="ss-card tk-man sp-page">
        <Link href={`/post/${ev.id}`} className="tk-back">← Эвент рүү</Link>
        <h1>Суудал сонгох · {ev.title}</h1>
        <p className="tk-when">{fmtEventRange(ev.meta || {})}{ev.meta?.location ? ` · ${ev.meta.location}` : ""}</p>
        {eventCancelled(ev) && <p className="tk-flash bad">Энэ эвент цуцлагдсан.</p>}
        {state.mine.length > 0 && <p className="tk-flash ok">Танд {state.mine.length} суудал байна. <Link href="/tickets">Миний тасалбар →</Link></p>}
        <SeatPicker postId={ev.id} map={map} tiers={tiers} initial={state} loggedIn={!!user} action={pickSeats} error={sp.error || ""} />
      </div>
    </Shell>
  );
}

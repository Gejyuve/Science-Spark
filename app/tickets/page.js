import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fmtMnt } from "@/lib/money";
import { fmtEventRange } from "@/lib/events";
import { myTickets } from "@/lib/tickets";
import { TICKET_STATUS, prettyCode } from "@/lib/tickets-shared";
import { seatLabel } from "@/lib/seatmap-shared";
import { qrDataUri } from "@/lib/qr";
import { ticketUrl } from "@/lib/tickets";
import Shell from "../components/Shell";
import PageHero from "../components/PageHero";

export const dynamic = "force-dynamic";
export const metadata = { title: "Миний тасалбар | Science Spark", robots: { index: false } };

// Миний тасалбар: хүчинтэйг нь QR кодтой нь дээр, ашигласан, цуцлагдсаныг доор
export default async function MyTickets() {
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  const list = await myTickets(user.id);
  const valid = list.filter((t) => t.status === "valid");
  const rest = list.filter((t) => t.status !== "valid");
  const qrs = await Promise.all(valid.map((t) => qrDataUri(ticketUrl(t.code))));

  return (
    <Shell user={user} active="/events" header={false}>
      <PageHero tone="ticket" title="Миний тасалбар">
        <Link href="/events" className="ph-btn">Эвентүүд</Link>
      </PageHero>
      {list.length === 0 && <p className="ss-card tk-empty">Тасалбар алга. <Link href="/events">Эвентүүдийг үзэх</Link></p>}
      {valid.length > 0 && (
        <div className="tk-list">
          {valid.map((t, i) => (
            <Link key={t.code} href={`/t/${t.code}`} className="ss-card tk-card">
              <span className="tk-qr"><img src={qrs[i]} width={112} height={112} alt="QR код" /></span>
              <span className="tk-card-info">
                <b>{t.title}</b>
                <small>{fmtEventRange(t.meta || {})}</small>
                {t.meta?.location && <small>{t.meta.format === "Онлайн" ? "Онлайн" : t.meta.location}</small>}
                {t.seat && <small className="tk-seat">🪑 {seatLabel(t.seat)}</small>}
                <span className="tk-card-foot"><em>{t.type_name}</em>{t.price ? <em>{fmtMnt(t.price)}</em> : <em>Үнэгүй</em>}<code>{prettyCode(t.code)}</code></span>
              </span>
            </Link>
          ))}
        </div>
      )}
      {rest.length > 0 && (
        <>
          <h3 className="tk-sub">Өмнөх</h3>
          <div className="tk-list">
            {rest.map((t) => (
              <Link key={t.code} href={`/t/${t.code}`} className="ss-card tk-card past">
                <span className="tk-thumb">{t.image_id ? <img src={`/img/${t.image_id}`} alt="" /> : <span className="tk-day"><b>{(t.meta?.starts_at || "").slice(8, 10) || "—"}</b><small>{t.meta?.starts_at ? `${Number(t.meta.starts_at.slice(5, 7))}-р сар` : ""}</small></span>}</span>
                <span className="tk-card-info">
                  <b>{t.title}</b>
                  <small>{fmtEventRange(t.meta || {})}</small>
                  <span className="tk-card-foot"><em>{t.type_name}</em><em className={"tk-st " + TICKET_STATUS[t.status]?.[1]}>{TICKET_STATUS[t.status]?.[0]}</em></span>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </Shell>
  );
}

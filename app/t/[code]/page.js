import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fmtMnt } from "@/lib/money";
import { fmtEventRange } from "@/lib/events";
import { getTicket, canManage, ticketUrl } from "@/lib/tickets";
import { TICKET_STATUS, prettyCode } from "@/lib/tickets-shared";
import { seatLabel } from "@/lib/seatmap-shared";
import { qrDataUri } from "@/lib/qr";
import { checkInForm } from "../../tickets/actions";
import Shell from "../../components/Shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Тасалбар · Science Spark", robots: { index: false } };

const time = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".");

// Нэг тасалбар. Эзэнд QR код; зохион байгуулагч QR-ийг утасныхаа камераар уншуулбал энэ хуудас нээгдэж «Оруулах» товч гарна.
export default async function TicketPage({ params, searchParams }) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  await ensureSchema();
  const t = await getTicket(String(code).toUpperCase());
  if (!t) notFound();
  const ev = { id: t.post_id, author_id: t.author_id, club_id: t.club_id, leader_id: t.leader_id };
  const owner = !!user && t.user_id === user.id;
  const manage = canManage(user, ev);
  const st = TICKET_STATUS[t.status] || [t.status, "gray"];

  if (!owner && !manage) {
    return (
      <Shell user={user} active="/events" header="nav">
        <div className="ss-card tk-one">
          <h1>Тасалбар</h1>
          <p className="tk-muted">Энэ тасалбарыг эзэн нь болон эвентийн зохион байгуулагч л харна.{!user && <> Зохион байгуулагч бол <Link href="/login">нэвтэрч</Link> орно уу.</>}</p>
          <Link href={`/post/${t.post_id}`} className="evd-btn ghost">Эвентийг үзэх</Link>
        </div>
      </Shell>
    );
  }

  const qr = owner && t.status === "valid" ? await qrDataUri(ticketUrl(t.code)) : null;
  const holder = t.first_name ? `${t.initial}.${t.first_name}${t.surname ? ` ${t.surname}` : ""}` : "—";

  return (
    <Shell user={user} active="/events" header="nav">
      <div className="ss-card tk-one" id="door">
        {sp.new && owner && <p className="tk-flash ok">Тасалбар тань баталгаажлаа 🎉 Орохдоо энэ QR кодыг үзүүлнэ үү.</p>}
        {sp.ok && <p className="tk-flash ok big">{sp.ok}</p>}
        {sp.error && <p className="tk-flash bad big">{sp.error}</p>}
        <Link href={`/post/${t.post_id}`} className="tk-ev">{t.title}</Link>
        <p className="tk-when">{fmtEventRange(t.meta || {})}{t.meta?.location ? ` · ${t.meta.format === "Онлайн" ? "Онлайн" : t.meta.location}` : ""}</p>
        {qr ? (
          <div className="tk-bigqr"><img src={qr} width={260} height={260} alt="Тасалбарын QR код" /></div>
        ) : (
          <div className={"tk-stamp " + st[1]}>{st[0]}{t.status === "used" && t.used_at ? <small>{time(t.used_at)}</small> : null}</div>
        )}
        <code className="tk-code">{prettyCode(t.code)}</code>
        <dl className="tk-dl">
          <div><dt>Тасалбар</dt><dd>{t.type_name}</dd></div>
          {t.seat && <div className="tk-seatrow"><dt>Суудал</dt><dd>{seatLabel(t.seat)}</dd></div>}
          <div><dt>Үнэ</dt><dd>{t.price ? fmtMnt(t.price) : "Үнэгүй"}</dd></div>
          {manage && <div><dt>Эзэмшигч</dt><dd>{holder}</dd></div>}
          <div><dt>Төлөв</dt><dd className={"tk-st " + st[1]}>{st[0]}</dd></div>
        </dl>
        {manage && t.status === "valid" && (
          <form action={checkInForm} className="tk-door">
            <input type="hidden" name="post" value={t.post_id} />
            <input type="hidden" name="code" value={t.code} />
            <input type="hidden" name="back" value="ticket" />
            <button className="evd-btn tk-in">✓ Оруулах</button>
          </form>
        )}
        <div className="tk-acts">
          {owner && <Link href="/tickets" className="evd-btn ghost">Миний тасалбар</Link>}
          {manage && <Link href={`/post/${t.post_id}/tickets#door`} className="evd-btn ghost">Хаалганы хяналт</Link>}
        </div>
        {owner && t.status === "valid" && <p className="tk-fine">Нэг тасалбараар нэг хүн нэг удаа орно. Кодоо бусдад бүү дамжуулаарай.</p>}
      </div>
    </Shell>
  );
}

import Link from "next/link";
import { sql } from "@/lib/db";
import { fmtMnt } from "@/lib/money";
import { fmtEventDate } from "@/lib/events";
import { listTypes, leftOf, saleOpen, saleEnd, canManage, eventCancelled } from "@/lib/tickets";
import { MAX_PER_ORDER } from "@/lib/tickets-shared";
import { getTicket } from "../../tickets/actions";

// Эвентийн хуудсан дээрх «Тасалбар» хэсэг: төрөл бүр, үлдэгдэл, авах товч.
// Зохион байгуулагчид «Тасалбар удирдах» холбоос (тасалбаргүй ч харагдана).
export default async function TicketBox({ post, user, error }) {
  const ev = { id: post.id, title: post.title, status: post.status, meta: post.meta || {}, author_id: post.author_id, club_id: post.club_id, leader_id: post.club_leader };
  const types = await listTypes(post.id);
  const manage = canManage(user, ev);
  if (!types.length && !manage) return null;
  const cancelled = eventCancelled(ev);
  const mine = user ? (await sql`SELECT COUNT(*)::int AS n FROM tickets WHERE post_id = ${post.id} AND user_id = ${user.id} AND status IN ('valid', 'used')`)[0].n : 0;
  const shown = types.filter((t) => t.status === "on" || manage);

  return (
    <section className="tk-box" id="tickets">
      <div className="tk-head">
        <h3>Тасалбар</h3>
        {manage && <Link href={`/post/${post.id}/tickets`} className="tk-manage">{types.length ? "Тасалбар удирдах" : "Тасалбар нээх"} →</Link>}
      </div>
      {cancelled && <p className="tk-flash bad">Энэ эвент цуцлагдсан. Төлсөн мөнгийг худалдан авагчдын хэтэвчинд буцаасан.</p>}
      {error && <p className="tk-flash bad">{error}</p>}
      {mine > 0 && (
        <p className="tk-flash ok">Танд энэ эвентийн {mine} тасалбар байна. <Link href="/tickets">Миний тасалбар →</Link></p>
      )}
      {!types.length && <p className="tk-muted">Тасалбар нээгээгүй байна. Үнэгүй бүртгэл эсвэл төлбөртэй тасалбар нээж болно.</p>}
      {shown.length > 0 && (
        <ul className="tk-types">
          {shown.map((t) => {
            const left = leftOf(t);
            const open = saleOpen(t, ev) && left > 0;
            const end = saleEnd(t, ev);
            const max = Math.min(left, t.per_order || MAX_PER_ORDER, MAX_PER_ORDER);
            return (
              <li key={t.id} className={"tk-type" + (open ? "" : " off")}>
                <div className="tk-info">
                  <b>{t.name}</b>
                  {t.note && <small>{t.note}</small>}
                  <small className="tk-left">
                    {cancelled ? "Цуцлагдсан" : t.status !== "on" ? "Борлуулалт зогссон" : left <= 0 ? "Дууссан" : !open ? "Борлуулалт хаагдсан" : `${left} үлдсэн${end ? ` · ${fmtEventDate(end)} хүртэл` : ""}`}
                  </small>
                </div>
                <div className="tk-buy">
                  <span className="tk-price">{t.price ? fmtMnt(t.price) : "Үнэгүй"}</span>
                  {open && (user ? (
                    <form action={getTicket} className="tk-form">
                      <input type="hidden" name="post" value={post.id} />
                      <input type="hidden" name="type" value={t.id} />
                      {t.price > 0 && max > 1 && (
                        <select name="qty" defaultValue="1" aria-label="Тоо">
                          {Array.from({ length: max }, (_, i) => <option key={i} value={i + 1}>{i + 1} ш</option>)}
                        </select>
                      )}
                      {t.price > 0 && max <= 1 && <input type="hidden" name="qty" value="1" />}
                      <button className="evd-btn">{t.price ? "Авах" : "Бүртгүүлэх"}</button>
                    </form>
                  ) : (
                    <Link href="/login" className="evd-btn">{t.price ? "Авах" : "Бүртгүүлэх"}</Link>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {shown.some((t) => t.price > 0) && !cancelled && <p className="tk-fine">Хэтэвчээрээ эсвэл QPay-ээр төлнө. Тасалбар QR кодтой ирэх бөгөөд орохдоо үзүүлнэ. Эвент цуцлагдвал мөнгийг хэтэвчинд тань буцаана.</p>}
    </section>
  );
}

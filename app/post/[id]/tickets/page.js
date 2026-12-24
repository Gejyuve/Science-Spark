import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fmtMnt } from "@/lib/money";
import { fmtEventRange, fmtEventDate } from "@/lib/events";
import { loadEvent, canManage, listTypes, leftOf, sellerFor, eventTickets, eventCancelled, saleEnd, loadSeatMap } from "@/lib/tickets";
import { seatLabel } from "@/lib/seatmap-shared";
import { TICKET_STATUS, ticketFee, prettyCode } from "@/lib/tickets-shared";
import { saveType, toggleType, deleteType, cancelEvent } from "../../../tickets/actions";
import Shell from "../../../components/Shell";
import TypeForm from "./TypeForm";
import Door from "./Door";
import { SITE_OF } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Тасалбар удирдах", robots: { index: false } };

const time = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".");

// Эвентийн зохион байгуулагч: тасалбарын төрөл, борлуулалт, хаалганы хяналт, тасалбар авсан хүмүүс, эвент цуцлах
export default async function ManageTickets({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  const ev = await loadEvent(id);
  if (!ev) notFound();
  if (!canManage(user, ev)) redirect(`/post/${ev.id}`);
  const [types, list, seller, map] = await Promise.all([listTypes(ev.id), eventTickets(ev.id), sellerFor(user), loadSeatMap(ev.id)]);
  const cancelled = eventCancelled(ev);
  const live = list.filter((t) => t.status === "valid" || t.status === "used");
  const gross = live.reduce((s, t) => s + t.price, 0);
  const net = live.reduce((s, t) => s + t.price - ticketFee(t.price), 0);
  const used = live.filter((t) => t.status === "used").length;

  return (
    <Shell user={user} active="/events" header="nav">
      <div className="ss-card tk-man">
        <Link href={`/post/${ev.id}`} className="tk-back">← Эвент рүү</Link>
        <h1>Тасалбар: {ev.title}</h1>
        <p className="tk-when">{fmtEventRange(ev.meta || {})}{cancelled ? ", Цуцлагдсан" : ev.status !== "published" ? ", Редакц хянаж байна (нийтлэгдмэгц зарагдаж эхэлнэ)" : ""}</p>
        {sp.ok && <p className="tk-flash ok">{sp.ok}</p>}
        {sp.error && <p className="tk-flash bad">{sp.error}</p>}
        <div className="tk-stats">
          <div><small>Тасалбар</small><b>{live.length}</b></div>
          <div><small>Орсон</small><b>{used}</b></div>
          <div><small>Борлуулалт</small><b>{fmtMnt(gross)}</b></div>
          <div><small>Шимтгэлийн дараа</small><b>{fmtMnt(net)}</b></div>
        </div>
      </div>

      <section className="ss-card tk-man" id="types">
        <div className="tk-head"><h2>Тасалбарын төрөл</h2>{!cancelled && (user.role === "superadmin"
          ? <Link href={`/post/${ev.id}/tickets/map`} className="tk-manage">🪑 {map ? "Суудлын зураглал засах" : "Ширээ, суудлын зураглал нэмэх"} →</Link>
          : map && <Link href={`/post/${ev.id}/seats`} className="tk-manage">🪑 Суудлын зураглал харах →</Link>)}</div>
        {!cancelled && user.role !== "superadmin" && (
          <p className="tk-fine">{map ? "Зураглалд өөрчлөлт хэрэгтэй бол" : "Ширээ, суудал сонгуулж тасалбар зарах бол"} <Link href="/help">Тусламж</Link> хэсгээр бидэнд хүсэлт илгээнэ үү. {SITE_OF} баг танхимын зургийн дагуу зураглалыг тань бэлдэж өгнө.</p>
        )}
        {map && <p className="tk-muted">Суудлын зураглалтай: төрөл бүрийн тоо нь зураглалд оноосон суудлын тоо байна.</p>}
        {types.length === 0 && <p className="tk-muted">Одоогоор тасалбар нээгээгүй байна.</p>}
        {types.map((t) => {
          const end = saleEnd(t, ev);
          return (
            <details key={t.id} className="tk-trow">
              <summary>
                <b>{t.name}</b>
                <span>{t.price ? fmtMnt(t.price) : "Үнэгүй"}</span>
                <span>{t.sold}/{t.qty}, {leftOf(t)} үлдсэн</span>
                <span className={"tk-st " + (t.status === "on" ? "ok" : "gray")}>{t.status === "on" ? "Зарагдаж байна" : "Зогссон"}</span>
                {end && <small>{fmtEventDate(end)} хүртэл</small>}
              </summary>
              <TypeForm action={saveType} postId={ev.id} t={t} canPaid={!!seller || t.price > 0} sold={t.sold} seated={!!map} />
              <div className="tk-trow-acts">
                {!cancelled && (
                  <form action={toggleType}>
                    <input type="hidden" name="post" value={ev.id} />
                    <input type="hidden" name="type" value={t.id} />
                    <button className="evd-btn ghost">{t.status === "on" ? "Борлуулалт зогсоох" : "Дахин нээх"}</button>
                  </form>
                )}
                {t.sold === 0 && (
                  <form action={deleteType}>
                    <input type="hidden" name="post" value={ev.id} />
                    <input type="hidden" name="type" value={t.id} />
                    <button className="evd-btn ghost danger">Устгах</button>
                  </form>
                )}
              </div>
            </details>
          );
        })}
        {!cancelled && (
          <details className="tk-trow add" open={types.length === 0}>
            <summary><b>+ Тасалбар нэмэх</b></summary>
            <TypeForm action={saveType} postId={ev.id} canPaid={!!seller} seated={!!map} />
          </details>
        )}
      </section>

      {live.length > 0 && !cancelled && (
        <section className="ss-card tk-man" id="door">
          <h2>Хаалганы хяналт</h2>
          <p className="tk-muted">Ирсэн хүний QR кодыг уншуулахад тасалбар «ашигласан» болно. Утасныхаа энгийн камераар уншуулбал тасалбарын хуудас нээгдэж «Оруулах» товч гарна.</p>
          <Door postId={ev.id} />
        </section>
      )}

      {list.length > 0 && (
        <section className="ss-card tk-man" id="people">
          <h2>Тасалбар авсан хүмүүс <small>{live.length}</small></h2>
          <div className="tk-table">
            <table>
              <thead><tr><th>Код</th><th>Хүн</th><th>Төрөл</th>{map && <th>Суудал</th>}<th>Үнэ</th><th>Авсан</th><th>Төлөв</th></tr></thead>
              <tbody>
                {list.map((t) => {
                  const st = TICKET_STATUS[t.status] || [t.status, "gray"];
                  return (
                    <tr key={t.code}>
                      <td><Link href={`/t/${t.code}`}><code>{prettyCode(t.code)}</code></Link></td>
                      <td>{t.user_id ? <Link href={`/u/${t.user_id}`}>{t.initial}.{t.first_name}{t.surname ? ` ${t.surname}` : ""}</Link> : "-"}</td>
                      <td>{t.type_name}</td>
                      {map && <td>{t.seat ? seatLabel(t.seat) : "-"}</td>}
                      <td>{t.price ? fmtMnt(t.price) : "Үнэгүй"}</td>
                      <td>{time(t.created_at)}</td>
                      <td className={"tk-st " + st[1]}>{st[0]}{t.used_at ? ` ${time(t.used_at).slice(11)}` : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!cancelled && (
        <section className="ss-card tk-man tk-danger" id="cancel">
          <h2>Эвент цуцлах</h2>
          <p className="tk-muted">Эвент болохгүй бол цуцална уу. Бүх тасалбар цуцлагдаж, төлсөн мөнгийг худалдан авагчдын хэтэвчинд автоматаар буцаана. Энэ үйлдлийг буцаахгүй.</p>
          <form action={cancelEvent} className="tk-manual">
            <input type="hidden" name="post" value={ev.id} />
            <input name="confirm" placeholder="Баталгаажуулахын тулд ЦУЦЛА гэж бичнэ үү" autoComplete="off" />
            <button className="evd-btn danger">Эвент цуцлах</button>
          </form>
        </section>
      )}
    </Shell>
  );
}

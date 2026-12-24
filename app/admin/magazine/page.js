import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { requireSection } from "@/lib/admin";
import { courierOn } from "@/lib/magazine";
import { ubcabOn, ubcabTest, webhookOn, addressOn, apiUrl, WEBHOOK_HEADER, shipLabel } from "@/lib/ubcab";
import { ISSUE_STATUS, ORDER_STATUS, REQUEST_STATUS, REQUEST_KIND } from "@/lib/magazine-shared";
import { fmtMnt } from "@/lib/money";
import Head, { Chip, Flash, Stat, who } from "../_c/Head";
import { phoneFmt } from "../../magazine/Bits";
import { orderAction, requestAction, savePickup, updateUbcab } from "./actions";
import { loadSettings } from "@/lib/settings";
import NewIssue from "./NewIssue";
import JoinCard from "../../magazine/join/Card";

const n = (x) => Number(x || 0).toLocaleString("en-US");
const when = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".");

// Админ > Сэтгүүл: дугаарууд, биет хувийн захиалга, байршуулах хүсэлт. Зөвхөн супер админ.
export default async function AdminMagazine({ searchParams }) {
  const user = await requireSection("magazine");
  if (user.role !== "superadmin") redirect("/admin");
  const { tab = "", ok, error, st = "" } = await searchParams;
  const [c] = await sql`SELECT (SELECT COUNT(*) FROM magazine_orders WHERE status = 'paid')::int AS orders,
                               (SELECT COUNT(*) FROM magazine_requests WHERE status = 'new')::int AS requests`;
  const tabs = [["", "Дугаарууд"], ["orders", "Захиалга", c.orders || null], ["requests", "Хүсэлт", c.requests || null], ["pickup", "Очиж авах"], ["delivery", "Хүргэлт"]];

  return (
    <>
      <Head user={user} title="Сэтгүүл" sub="Дугаар нэмэх, PDF оруулах, биет хувийн захиалга, нийтлэл, баннер байршуулах хүсэлт." />
      <Flash ok={ok} error={error} />

      <nav className="vd-tabs" aria-label="Сэтгүүл">
        {tabs.map(([k, label, badge]) => <Link key={k} href={k ? `/admin/magazine?tab=${k}` : "/admin/magazine"} className={tab === k ? "on" : ""}>{label}{badge && <em className="mz-badge">{badge}</em>}</Link>)}
      </nav>

      {tab === "orders" ? <Orders st={st} /> : tab === "requests" ? <Requests st={st} /> : tab === "pickup" ? <Pickup /> : tab === "delivery" ? <Delivery /> : <Issues />}
    </>
  );
}

async function Issues() {
  const [rows, [s]] = await Promise.all([
    sql`SELECT i.*,
          (SELECT COUNT(*) FROM magazine_unlocks u WHERE u.issue_id = i.id)::int AS buyers,
          (SELECT COALESCE(SUM(paid_mnt), 0) FROM magazine_unlocks u WHERE u.issue_id = i.id)::int AS online,
          (SELECT COALESCE(SUM(qty), 0) FROM magazine_orders o WHERE o.issue_id = i.id AND o.status <> 'cancelled')::int AS copies
        FROM magazine_issues i ORDER BY i.number DESC, i.id DESC`,
    sql`SELECT (SELECT COUNT(*) FROM magazine_unlocks)::int AS buyers,
               (SELECT COALESCE(SUM(paid_mnt), 0) FROM magazine_unlocks)::int AS online,
               (SELECT COALESCE(SUM(qty), 0) FROM magazine_orders WHERE status <> 'cancelled')::int AS copies,
               (SELECT COALESCE(SUM(total), 0) FROM magazine_orders WHERE status <> 'cancelled')::int AS print,
               (SELECT COUNT(*) FROM magazine_requests)::int AS requests`,
  ]);
  const next = (rows[0]?.number || 0) + 1;
  return (
    <>
      <div className="adm-stats">
        <Stat label="Дугаар" value={n(rows.length)} note={`${n(rows.filter((r) => r.status === "published").length)} нийтлэгдсэн`} />
        <Stat label="Онлайн уншигч" value={n(s.buyers)} note={`${fmtMnt(s.online)} орлого`} />
        <Stat label="Биет хувь" value={`${n(s.copies)} ширхэг`} note={`${fmtMnt(s.print)} (хүргэлттэй)`} />
        <Stat label="Байршуулах хүсэлт" value={n(s.requests)} />
      </div>
      <details className="adm-card mz-new" open={rows.length === 0}>
        <summary className="adm-card-head"><b>+ Шинэ дугаар нэмэх (PDF оруулах)</b></summary>
        <NewIssue next={next} />
      </details>
      <section className="adm-card flush">
        {rows.length === 0 ? (
          <p className="adm-empty">Одоогоор дугаар алга. Дээрээс анхны дугаараа PDF-тэй нь нэмээрэй.</p>
        ) : (
          <table className="adm-table">
            <thead><tr><th>Дугаар</th><th>Хуудас</th><th>Онлайн үнэ</th><th>Уншигч</th><th>Биет хувь</th><th>Төлөв</th><th></th></tr></thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id}>
                  <td><b>№{i.number}</b>, {i.title}</td>
                  <td>{i.pages || "-"}</td>
                  <td>{i.price_mnt ? fmtMnt(i.price_mnt) : "Үнэгүй"}</td>
                  <td>{n(i.buyers)}, {fmtMnt(i.online)}</td>
                  <td>{i.print_price ? `${n(i.copies)} ш, ${fmtMnt(i.print_price)}` : "Зарахгүй"}</td>
                  <td><Chip tone={ISSUE_STATUS[i.status]?.[1]}>{ISSUE_STATUS[i.status]?.[0] || i.status}</Chip></td>
                  <td className="adm-right"><Link href={`/admin/magazine/${i.id}`} className="adm-btn teal">{i.pages ? "Засах" : "📄 PDF оруулах"}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

const ORDER_TABS = [["", "Хүргэх"], ["preorder", "Урьдчилсан"], ["sent", "Хүргэлтэд"], ["failed", "Хүргэж чадаагүй"], ["delivered", "Хүргэгдсэн"], ["cancelled", "Цуцалсан"]];

async function Orders({ st }) {
  const status = ORDER_STATUS[st] ? st : "paid";
  const rows = await sql`
    SELECT o.*, i.number, u.initial, u.first_name, u.email
    FROM magazine_orders o JOIN magazine_issues i ON i.id = o.issue_id LEFT JOIN users u ON u.id = o.user_id
    WHERE o.status = ${status} ORDER BY CASE WHEN ${status} IN ('paid', 'preorder') THEN o.id END ASC, o.id DESC LIMIT 200`;
  // Урьдчилсан захиалгыг дугаараар нь бүлэглэж, дахин хэвлэгдсэн дугаарын бүх захиалгыг нэг товчоор гаргана
  const pre = status === "preorder" ? [...new Map(rows.map((o) => [o.issue_id, { id: o.issue_id, number: o.number, n: rows.filter((r) => r.issue_id === o.issue_id).length }])).values()] : [];
  return (
    <>
      <p className={"adm-flash " + (courierOn() ? "ok" : "warn")}>
        {courierOn()
          ? `UBCab Express холбогдсон${ubcabTest() ? " (туршилтын сервер)" : ""}: захиалга бүр төлөгдмөгц UBCab Express рүү бүртгэгдэж, хүргэлтийн явц энд шинэчлэгдэнэ.`
          : <>UBCab холбогдоогүй тул захиалга энд л ирнэ, танд мэдэгдэл очно. Vercel-д <code>UBCAB_CLIENT_ID</code>, <code>UBCAB_CLIENT_SECRET</code> оруулж холбоно (Сэтгүүл &gt; Хүргэлт).</>}
      </p>
      <nav className="vd-tabs" aria-label="Захиалгын төлөв">
        {ORDER_TABS.map(([k, l]) => <Link key={k} href={`/admin/magazine?tab=orders${k ? `&st=${k}` : ""}`} className={(st || "") === k ? "on" : ""}>{l}</Link>)}
      </nav>
      {pre.length > 0 && (
        <section className="adm-card">
          <p className="adm-muted">Дууссан дугаарын урьдчилсан захиалга. Хэвлэгдсэн дугааруудаа UBCab Express-ийн агуулахад хүргэж, Маркетад үлдэгдлээ нэмсний дараа «Хэвлэлтээс гарсан» дарна: бүх урьдчилсан захиалга «Хүргэх» рүү шилжиж, UBCab Express рүү бүртгэгдэн, захиалагчид мэдэгдэл очно.</p>
          <div className="mz-order-acts">
            <form action={orderAction}>
              <input type="hidden" name="oid" value="0" />
              <button className="adm-btn teal" name="act" value="release_every">Хэвлэлтээс гарсан, {rows.length} захиалгыг UBCab Express рүү илгээх</button>
            </form>
            {pre.length > 1 && pre.map((g) => (
              <form key={g.id} action={orderAction}>
                <input type="hidden" name="oid" value="0" />
                <input type="hidden" name="iid" value={g.id} />
                <button className="adm-btn" name="act" value="release_all">№{g.number}-ийн {g.n} захиалгыг хүргэлтэд гаргах</button>
              </form>
            ))}
          </div>
        </section>
      )}
      {rows.length === 0 ? <section className="adm-card"><p className="adm-empty">Захиалга алга.</p></section> : (
        <div className="mz-list">
          {rows.map((o) => (
            <form key={o.id} action={orderAction} className="adm-card mz-order">
              <input type="hidden" name="oid" value={o.id} />
              <div className="mz-order-top">
                <b>№{o.id}, {o.issue_ids?.length > 1 ? `${o.issue_ids.length} дугаар багц` : `Сэтгүүл №${o.number}`}, {o.qty} хувь, {fmtMnt(o.total)}</b>
                <Chip tone={ORDER_STATUS[o.status]?.[1]}>{ORDER_STATUS[o.status]?.[0]}</Chip>
                <small>{when(o.created_at)}, захиалсан: {o.user_id ? who(o) : "зочин (бүртгэлгүй)"}, {o.paid_via === "qpay" ? "QPay" : "хэтэвч"}{o.unit_price && o.unit_price < o.total ? `, нэгж ${fmtMnt(o.unit_price)}` : ""}</small>
              </div>
              <div className="mz-addr">
                <span><small>{o.gift_to ? "🎁 Бэлэг" : "Хүлээн авагч"}</small>{o.gift_to && <b>{o.gift_to}</b>}<b>{[o.last_name, o.name].filter(Boolean).join(" ")}</b>{o.gift_note && <i>«{o.gift_note}»</i>}<a href={`tel:${o.phone}`}>{phoneFmt(o.phone)}</a>{o.phone2 && <a href={`tel:${o.phone2}`}>{phoneFmt(o.phone2)}</a>}</span>
                <span><small>Хаяг</small><b>{[o.city, o.district, o.khoroo].filter(Boolean).join(", ")}</b>{o.address}{o.addr_label ? `, ${o.addr_label}` : ""}
                  {o.lat != null && <a href={`https://www.google.com/maps?q=${o.lat},${o.lng}`} target="_blank" rel="noopener">Газрын зураг</a>}</span>
                {!o.user_id && (o.buyer_email || (o.buyer_phone && o.buyer_phone !== o.phone)) && (
                  <span><small>Захиалагч (зочин)</small>{o.buyer_phone && o.buyer_phone !== o.phone && <a href={`tel:${o.buyer_phone}`}>{phoneFmt(o.buyer_phone)}</a>}{o.buyer_email && <a href={`mailto:${o.buyer_email}`}>{o.buyer_email}</a>}</span>
                )}
                {o.note && <span><small>Тайлбар</small>{o.note}</span>}
                {(o.courier_status || o.courier_ref) && <span><small>UBCab Express</small>{o.ship_status ? shipLabel(o.ship_status, o.ship_desc) : o.courier_status === "sent" ? "Бүртгэсэн" : `Илгээж чадаагүй (${o.courier_status.replace(/^failed: ?/, "")})`}{o.courier_ref ? `, ${o.courier_ref}` : ""}{o.driver?.name || o.driver?.phone ? `, хүргэгч ${[o.driver.name, o.driver.phone].filter(Boolean).join(", ")}` : ""}{o.ship_log?.length > 1 && <small className="mz-shiplog">{o.ship_log.map((e) => `${when(e.at)} ${shipLabel(e.s, e.d)}`).join(" → ")}</small>}</span>}
              </div>
              {/* Хүргэлтийн төлвийг бүхэлд нь UBCab мэдээлнэ. Зөвхөн UBCab руу бүртгэж чадаагүй үед дахин илгээх товч гарна. */}
              {o.status === "preorder" && <div className="mz-order-acts"><button className="adm-btn" name="act" value="release">Хүргэлтэд гаргах</button></div>}
              {courierOn() && o.courier_status && o.courier_status !== "sent" && ["paid", "sent", "failed"].includes(o.status) && (
                <div className="mz-order-acts"><button className="adm-btn" name="act" value="courier">UBCab Express рүү дахин илгээх</button></div>
              )}
              <details className="mz-order-del">
                <summary>Устгах</summary>
                <p className="adm-muted small">Туршилтын захиалгыг бүр мөсөн устгана. Түүний мөнгөний бичилт (төлбөр, буцаалт, шимтгэл) хамт устна. UBCab Express-т бүртгэгдсэн бол тэндээс тусад нь цуцлана.</p>
                <input type="hidden" name="st" value={st || ""} />
                <label><input type="checkbox" name="sure" /> Туршилтын захиалга</label>
                <button className="adm-btn danger" name="act" value="delete">Бүр мөсөн устгах</button>
              </details>
            </form>
          ))}
        </div>
      )}
    </>
  );
}

const REQ_TABS = [["", "Шинэ"], ["accepted", "Хүлээн авсан"], ["done", "Нийтлэгдсэн"], ["declined", "Татгалзсан"]];

async function Requests({ st }) {
  const status = REQUEST_STATUS[st] ? st : "new";
  const rows = await sql`
    SELECT r.*, i.number, u.initial, u.first_name
    FROM magazine_requests r LEFT JOIN magazine_issues i ON i.id = r.issue_id LEFT JOIN users u ON u.id = r.user_id
    WHERE r.status = ${status} ORDER BY r.id DESC LIMIT 200`;
  return (
    <>
      <nav className="vd-tabs" aria-label="Хүсэлтийн төлөв">
        {REQ_TABS.map(([k, l]) => <Link key={k} href={`/admin/magazine?tab=requests${k ? `&st=${k}` : ""}`} className={(st || "") === k ? "on" : ""}>{l}</Link>)}
      </nav>
      {rows.length === 0 ? <section className="adm-card"><p className="adm-empty">Хүсэлт алга.</p></section> : (
        <div className="mz-list">
          {rows.map((r) => r.kind === "join" ? <JoinCard key={r.id} r={r} action={requestAction} who={who(r)} /> : (
            <form key={r.id} action={requestAction} className="adm-card mz-order">
              <input type="hidden" name="rid" value={r.id} />
              <div className="mz-order-top">
                <b>{REQUEST_KIND[r.kind]}{r.size ? `, ${r.size}` : ""}, {r.number ? `№${r.number} дугаарт` : "дараагийн дугаарт"}</b>
                <Chip tone={REQUEST_STATUS[r.status]?.[1]}>{REQUEST_STATUS[r.status]?.[0]}</Chip>
                <small>{when(r.created_at)}, {r.user_id ? <Link href={`/u/${r.user_id}`}>{who(r)}</Link> : "-"}</small>
              </div>
              <div className="mz-addr">
                <span><small>Холбогдох</small><b>{r.name}{r.org ? `, ${r.org}` : ""}</b><a href={`tel:${r.phone}`}>{phoneFmt(r.phone)}</a>{r.email && <a href={`mailto:${r.email}`}>{r.email}</a>}</span>
              </div>
              <p className="mz-msg">{r.message}</p>
              <div className="mz-order-acts">
                <input name="reply" defaultValue={r.reply || ""} maxLength={1000} placeholder="Хариу (хэрэглэгчид харагдана): үнэ, хугацаа, нөхцөл" />
                {r.status !== "accepted" && r.status !== "done" && <button className="adm-btn teal" name="act" value="accept">Хүлээн авах</button>}
                {r.status !== "done" && <button className="adm-btn teal" name="act" value="done">Нийтлэгдсэн</button>}
                {r.status !== "declined" && r.status !== "done" && <button className="adm-btn danger" name="act" value="decline">Татгалзах</button>}
              </div>
            </form>
          ))}
        </div>
      )}
    </>
  );
}

// Сэтгүүл очиж авах цэгүүд: маркетын сэтгүүлийн хуудасны «Очиж авах» товчоор харагдана
async function Pickup() {
  const s = await loadSettings();
  const pts = [...(s.pickupPoints || []), ...Array.from({ length: 3 }, () => ({}))];
  return (
    <form action={savePickup} className="adm-card adm-set">
      <div className="adm-card-head"><b>Очиж авах цэгүүд</b></div>
      <p className="adm-muted small">Сэтгүүл борлуулдаг газрууд. Нэрийг арилгавал цэг устна. Газрын зурагт Google Maps-ын холбоос эсвэл «47.918, 106.917» гэж бичнэ.</p>
      <div className="mka-points">
        {pts.map((pt, i) => (
          <div key={i} className="mka-point">
            <input name={`pp_name_${i}`} defaultValue={pt.name || ""} maxLength={80} placeholder="Нэр (жишээ: Номын их дэлгүүр)" />
            <input name={`pp_address_${i}`} defaultValue={pt.address || ""} maxLength={200} placeholder="Хаяг" />
            <input name={`pp_hours_${i}`} defaultValue={pt.hours || ""} maxLength={80} placeholder="Цагийн хуваарь" />
            <input name={`pp_phone_${i}`} defaultValue={pt.phone || ""} maxLength={40} placeholder="Утас" />
            <input name={`pp_map_${i}`} defaultValue={pt.map || ""} maxLength={300} placeholder="Газрын зураг" />
            {pt.name && <small className={"mka-pt-st" + (pt.lat != null ? " ok" : "")}>{pt.lat != null ? `📍 Газрын зураг дээр харагдана (${pt.lat}, ${pt.lng})` : "Байршил олдсонгүй: Google Maps-ын холбоос эсвэл «47.918, 106.917» гэж бичвэл газрын зураг дээр гарна"}</small>}
          </div>
        ))}
      </div>
      <button className="adm-btn dark" style={{ justifySelf: "start" }}>Хадгалах</button>
    </form>
  );
}

// UBCab хүргэлт: холболтын төлөв ба тариф (маркет, сэтгүүлийн хүргэлтийн үнэ)
async function Delivery() {
  const s = await loadSettings();
  return (
    <form action={updateUbcab} className="adm-card adm-set" id="ubcab">
      <div className="adm-card-head"><b>UBCab Express хүргэлт</b></div>
      <p className="adm-muted small">Маркет болон сэтгүүлийн биет хувийн хүргэлтийн үнийг UBCab Express-тэй тохирсон тарифаар бөглөнө. Хоосон бол худалдан авагчид «тарифаар» гэж харагдана.</p>
      <dl className="adm-ubcab">
        <div><dt>Захиалга илгээх</dt><dd>{ubcabOn() ? <>Холбогдсон{ubcabTest() ? ", туршилтын сервер" : ""}</> : <>Холбогдоогүй. Vercel-д <code>UBCAB_CLIENT_ID</code>, <code>UBCAB_CLIENT_SECRET</code> оруулна уу</>}</dd></div>
        <div><dt>Сервер</dt><dd><code>{apiUrl()}</code></dd></div>
        <div><dt>Төлөв хүлээн авах</dt><dd>{webhookOn() ? "Тохируулсан" : <>Тохируулаагүй. Vercel-д <code>UBCAB_WEBHOOK_SECRET</code> оруулна уу</>}</dd></div>
        <div><dt>UBCab Express-т өгөх хаяг</dt><dd><code>{(process.env.SITE_URL || "https://sciencespark.mn").replace(/\/+$/, "")}/api/ubcab/webhook</code>, толгой <code>{WEBHOOK_HEADER}</code></dd></div>
        <div><dt>Хаягийн API</dt><dd>{addressOn() ? "Холбогдсон" : "Холбогдоогүй (заавал биш)"}</dd></div>
      </dl>
      <div className="adm-co-grid">
        {[["ub", "Улаанбаатар дотор, 1 кг хүртэл (₮)"], ["aimag", "Орон нутаг руу, 1 кг хүртэл (₮)"], ["perKg", "Нэмэлт кг тутам (₮)"], ["ubDays", "Хүргэх хугацаа, Улаанбаатар (цаг, хоосон бол 24)"], ["aimagDays", "Хүргэх хугацаа, орон нутаг (цаг, хоосон бол 72)"]].map(([k, label]) => (
          <label key={k}>{label}
            <input type="text" inputMode="numeric" name={`uc_${k}`} defaultValue={s.ubcab?.[k] || ""} maxLength={9} />
          </label>
        ))}
      </div>
      <button className="adm-btn dark" style={{ justifySelf: "start" }}>Тариф хадгалах</button>
    </form>
  );
}

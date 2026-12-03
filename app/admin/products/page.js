import Link from "next/link";
import { sql } from "@/lib/db";
import { requireSection } from "@/lib/admin";
import { listForReview } from "@/lib/market";
import { seedPlatform } from "@/app/market/actions";
import { saveMarketSetup } from "./actions";
import { loadSettings } from "@/lib/settings";
import { fmtMnt, typesOf } from "@/lib/market-shared";
import Head, { Chip, Flash } from "../_c/Head";

const when = (d) => (d ? new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".") : "—");
const TABS = [["pending_review", "Шалгах"], ["published", "Нийтлэгдсэн"], ["revision_required", "Засвар хүссэн"], ["hidden", "Нуусан"], ["rejected", "Татгалзсан"], ["draft", "Ноорог"]];

// Админ > Маркет: мерчантын илгээсэн бүтээгдэхүүнийг шалгаж нийтлэх.
// Сэтгүүл, багц (платформын бүтээгдэхүүн) төлөв бүрийн жагсаалтад эхэнд нь харагдана; засах эрх супер админ, борлуулагч байгууллагын админд.
export default async function AdminProducts({ searchParams }) {
  const user = await requireSection("products");
  const { st = "pending_review", ok, error } = await searchParams;
  const sup = user.role === "superadmin";
  const tabs = sup ? [...TABS, ["setup", "Ангилал, борлуулагч"]] : TABS;
  const tab = tabs.some(([k]) => k === st) ? st : st === "platform" ? "published" : "pending_review";
  const [counts, rows] = await Promise.all([
    sql`SELECT status, COUNT(*)::int AS n FROM products WHERE seller = 'merchant' GROUP BY status`,
    tab === "setup" ? [] : listForReview(tab),
  ]);
  const c = Object.fromEntries(counts.map((r) => [r.status, r.n]));
  const tools = <>
    {sup && tab === "published" && <form action={seedPlatform}><button className="adm-btn">Шинэ дугаар маркетад гаргах</button></form>}
    <Link href="/market" className="adm-btn">Маркет үзэх</Link>
  </>;
  return (
    <>
      <Head user={user} title="Маркет" sub="Мерчантын илгээсэн бүтээгдэхүүнийг шалгаж нийтлэх." tools={<div className="mka-tools">{tools}</div>} />
      <Flash ok={ok} error={error} />
      <nav className="vd-tabs" aria-label="Төлөв">
        {tabs.map(([k, l]) => <Link key={k} href={`/admin/products?st=${k}`} className={tab === k ? "on" : ""}>{l}{k === "pending_review" && c[k] ? <em className="mz-badge">{c[k]}</em> : null}</Link>)}
      </nav>
      {tab === "setup" ? <Setup s={await loadSettings()} /> : <section className="adm-card flush">
        {tab === "draft" && <p className="adm-muted mka-hint">Мерчант хадгалсан ч редакц руу илгээгээгүй бүтээгдэхүүн. Харах л боломжтой; мерчант «Редакц руу илгээх»-ийг дарсны дараа «Шалгах» хэсэгт орж ирнэ.</p>}
        {rows.length === 0 ? <p className="adm-empty">Энд одоогоор бүтээгдэхүүн алга.</p> : (
          <div className="mka-scroll">
            <table className="adm-table mka-table">
              <thead><tr><th>Бүтээгдэхүүн</th><th>Үнэ</th><th>Үлдэгдэл</th><th>Борлуулагч</th><th>{tab === "published" ? "Нийтэлсэн" : "Илгээсэн"}</th><th></th></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td className="adm-wrap">
                      <span className="mka-prod">
                        <span className={"mka-th" + (p.issues?.length || p.issue_id ? " mag" : "")}>{p.images[0] ? <img src={p.images[0]} alt="" loading="lazy" /> : <i>{p.kind === "membership" ? `${p.months || 12} сар` : "—"}</i>}</span>
                        <span><b>{p.title || "Нэргүй"}</b><small>{p.platform ? KIND[p.kind] : p.type || "—"}</small></span>
                      </span>
                    </td>
                    <td>{p.price ? fmtMnt(p.price) : "—"}</td>
                    <td>{p.stockLeft == null ? (p.kind === "membership" ? "Хязгааргүй" : "—") : p.stockLeft < 1 ? <span className="mka-out">Дууссан</span> : p.stockLeft}</td>
                    <td>{p.seller || `${p.u_initial || ""}.${p.u_first || ""}`}{!p.platform && p.m_status && p.m_status !== "approved" ? <> <Chip tone="warn">Мерчант шалгаж байна</Chip></> : null}</td>
                    <td>{when(tab === "published" ? p.published_at : p.submitted_at || p.updated_at)}</td>
                    <td className="mka-act">{p.platform
                      ? (sup ? <Link href={`/market/${p.id}/edit`} className="adm-btn">Засах</Link> : <Link href={`/market/${p.id}`} className="adm-btn">Харах</Link>)
                      : <Link href={`/admin/products/${p.id}`} className="adm-btn">{tab === "draft" ? "Харах" : "Шалгах"}</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </>
  );
}

const KIND = { item: "Сэтгүүл", bundle: "Сэтгүүлийн багц", membership: "Гишүүнчлэл" };

// Маркетын ангилал, платформын борлуулагчийн нэр. Хоосон нэр = устгах. Нэр өөрчлөхөд бүтээгдэхүүн нь дагаж шилжинэ.
function Setup({ s }) {
  const types = typesOf(s);
  const rows = [...types, ...Array.from({ length: 4 }, () => ({ name: "", digital: false }))];
  return (
    <form action={saveMarketSetup} className="adm-card adm-set">
      <div className="adm-card-head"><b>Борлуулагч</b></div>
      <label className="mka-seller">Платформын өөрийн бүтээгдэхүүний борлуулагч
        <input name="seller" defaultValue={s.marketSeller || "Анрид ХХК"} maxLength={80} />
      </label>
      <div className="adm-card-head"><b>Ангилал</b></div>
      <p className="adm-muted small">Маркетын шүүлтүүрт бүтээгдэхүүнтэй ангилал л харагдана. Нэрийг арилгавал ангилал устна. Хүргэлтгүй ангиллын бүтээгдэхүүнд UBCab хүргэлт шаардахгүй.</p>
      <div className="mka-types">
        {rows.map((t, i) => (
          <div key={i} className="mka-type">
            <input name={`t_${i}`} defaultValue={t.name} maxLength={40} placeholder="Шинэ ангилал" />
            <input type="hidden" name={`o_${i}`} value={t.name} />
            <label><input type="checkbox" name={`d_${i}`} defaultChecked={!!t.digital} /> Хүргэлтгүй</label>
          </div>
        ))}
      </div>
      <button className="adm-btn dark" style={{ justifySelf: "start" }}>Хадгалах</button>
    </form>
  );
}

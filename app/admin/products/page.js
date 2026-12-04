import Link from "next/link";
import { sql } from "@/lib/db";
import { requireSection } from "@/lib/admin";
import { listForReview, listUnlinkedMagazines, merchantsWithProducts } from "@/lib/market";
import { seedPlatform } from "@/app/market/actions";
import { saveMarketSetup, decideTypeRequest } from "./actions";
import { loadSettings } from "@/lib/settings";
import { fmtMnt, typesOf, PRODUCT_STATUS } from "@/lib/market-shared";
import { MERCHANT_STATUS } from "@/lib/merchant-shared";
import Head, { Chip, Flash } from "../_c/Head";
import MerchantsPanel from "../merchants/Panel";

const when = (d) => (d ? new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".") : "—");
const TABS = [["pending_review", "Шалгах"], ["published", "Нийтлэгдсэн"], ["revision_required", "Засвар хүссэн"], ["hidden", "Нуусан"], ["rejected", "Татгалзсан"], ["draft", "Ноорог"]];
const KIND = { item: "Сэтгүүл", bundle: "Сэтгүүлийн багц", membership: "Гишүүнчлэл" };

// Админ > Маркет: бүтээгдэхүүн бүр мерчантаар дамжин борлуулагдана.
// Нийтлэгдсэн: мерчантаар бүлэглэнэ, мерчант дээр дарахад түүний бүх бүтээгдэхүүн. Мерчант таб (супер админ): мерчантын бүртгэл, данс, гэрээ.
export default async function AdminProducts({ searchParams }) {
  const user = await requireSection("products");
  const { st = "pending_review", m, ms = "", q = "", ok, error } = await searchParams;
  const sup = user.role === "superadmin";
  const s = await loadSettings();
  const reqs = s.typeRequests || [];
  const tabs = sup ? [...TABS, ["merchants", "Мерчант"], ["setup", "Ангилал"]] : TABS;
  const tab = tabs.some(([k]) => k === st) ? st : st === "platform" ? "published" : "pending_review";
  const org = tab === "published" && m === "org"; // мерчантад холбогдоогүй сэтгүүлүүд
  const mid = tab === "published" && Number(m) > 0 ? Number(m) : org ? "org" : null;
  const [[c], [mc]] = await Promise.all([
    sql`SELECT COUNT(*) FILTER (WHERE status = 'pending_review')::int AS pending FROM products`,
    sql`SELECT ((SELECT COUNT(*) FROM merchants WHERE status = 'pending_review')
          + (SELECT COUNT(DISTINCT b.merchant_id) FROM merchant_bank_accounts b JOIN merchants x ON x.id = b.merchant_id
             WHERE b.status = 'pending' AND x.status IN ('approved', 'suspended')))::int AS n`,
  ]);
  const badge = { pending_review: c.pending, merchants: sup ? mc.n : 0, setup: reqs.length };
  const tools = <>
    {sup && tab === "published" && <form action={seedPlatform}><button className="adm-btn">Шинэ дугаар маркетад гаргах</button></form>}
    <Link href="/market" className="adm-btn">Маркет үзэх</Link>
  </>;
  let body;
  if (tab === "merchants") body = <MerchantsPanel ms={ms} q={q} />;
  else if (tab === "setup") body = <Setup s={s} reqs={reqs} />;
  else if (tab === "published" && !mid) body = <Merchants rows={await merchantsWithProducts()} />;
  else body = <Products rows={await (org ? listUnlinkedMagazines() : listForReview(tab, mid))} tab={tab} mid={mid} sup={sup} />;
  return (
    <>
      <Head user={user} title="Маркет" sub="Бүтээгдэхүүн бүр мерчантаар дамжин борлуулагдана." tools={<div className="mka-tools">{tools}</div>} />
      <Flash ok={ok} error={error} />
      <nav className="vd-tabs" aria-label="Төлөв">
        {tabs.map(([k, l]) => <Link key={k} href={`/admin/products?st=${k}`} className={tab === k ? "on" : ""}>{l}{badge[k] ? <em className="mz-badge">{badge[k]}</em> : null}</Link>)}
      </nav>
      {body}
    </>
  );
}

// Нийтлэгдсэн бүтээгдэхүүнтэй мерчантууд
function Merchants({ rows }) {
  return (
    <section className="adm-card flush">
      {rows.length === 0 ? <p className="adm-empty">Нийтлэгдсэн бүтээгдэхүүн алга.</p> : (
        <div className="mka-scroll">
          <table className="adm-table mka-table">
            <thead><tr><th>Мерчант</th><th>Нийтлэгдсэн</th><th>Нийт бүтээгдэхүүн</th><th>Төлөв</th><th>Сүүлд нийтэлсэн</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="adm-wrap"><Link href={`/admin/products?st=published&m=${r.id}`} className="mka-mname"><b>{r.name}</b><small>{r.alias ? `${r.alias} · ` : ""}{r.type === "business" ? "Байгууллага" : "Хувь хүн"}{r.magazine ? " · сэтгүүл" : ""}</small></Link></td>
                  <td>{r.published}</td>
                  <td>{r.total}</td>
                  <td>{r.noMerchant ? <Chip tone="warn">Мерчантаар бүртгүүлээгүй</Chip> : <Chip tone={MERCHANT_STATUS[r.status]?.[1]}>{MERCHANT_STATUS[r.status]?.[0]}</Chip>}</td>
                  <td>{when(r.last_at)}</td>
                  <td className="mka-act"><Link href={`/admin/products?st=published&m=${r.id}`} className="adm-btn">Бараа</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// Бүтээгдэхүүний жагсаалт: төлвөөр, эсвэл нэг мерчантын бүх бүтээгдэхүүн (mid)
function Products({ rows, tab, mid, sup }) {
  const name = mid ? (rows.find((p) => p.magazine)?.sellerOrg?.name || rows[0]?.seller || (mid === "org" ? "Сэтгүүл" : `Мерчант №${mid}`)) : null;
  return (
    <section className="adm-card flush">
      {mid && (
        <div className="adm-card-head mka-mhead">
          <Link href="/admin/products?st=published" className="mka-backlink">← Мерчантууд</Link>
          <b>{name}</b>
          <span className="ss-grow" />
          {sup && mid !== "org" && <Link href={`/admin/merchants/${mid}`} className="adm-btn">Мерчантын мэдээлэл</Link>}
        </div>
      )}
      {mid === "org" && <p className="adm-muted mka-hint">Энэ байгууллагын админ мерчантаар бүртгүүлж батлагдмагц сэтгүүлүүд түүний мерчантад автоматаар шилжинэ. Одоо ч маркетад харагдаж, админ нь засах боломжтой.</p>}
      {tab === "draft" && !mid && <p className="adm-muted mka-hint">Мерчант хадгалсан ч редакц руу илгээгээгүй бүтээгдэхүүн. Харах л боломжтой; мерчант «Редакц руу илгээх»-ийг дарсны дараа «Шалгах» хэсэгт орж ирнэ.</p>}
      {rows.length === 0 ? <p className="adm-empty">Энд одоогоор бүтээгдэхүүн алга.</p> : (
        <div className="mka-scroll">
          <table className="adm-table mka-table">
            <thead><tr><th>Бүтээгдэхүүн</th><th>Үнэ</th><th>Үлдэгдэл</th>{mid ? <th>Төлөв</th> : <th>Мерчант</th>}<th>{tab === "published" && !mid ? "Нийтэлсэн" : "Шинэчилсэн"}</th><th></th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="adm-wrap">
                    <span className="mka-prod">
                      <span className={"mka-th" + (p.issues?.length || p.issue_id ? " mag" : "")}>{p.images[0] ? <img src={p.images[0]} alt="" loading="lazy" /> : <i>{p.kind === "membership" ? `${p.months || 12} сар` : "—"}</i>}</span>
                      <span><b>{p.title || "Нэргүй"}</b><small>{p.magazine ? KIND[p.kind] : p.type || "—"}</small></span>
                    </span>
                  </td>
                  <td>{p.price ? fmtMnt(p.price) : "—"}</td>
                  <td>{p.stockLeft == null ? (p.kind === "membership" ? "Хязгааргүй" : "—") : p.stockLeft < 1 ? <span className="mka-out">Дууссан</span> : p.stockLeft}</td>
                  {mid
                    ? <td><Chip tone={PRODUCT_STATUS[p.status]?.[1]}>{PRODUCT_STATUS[p.status]?.[0]}</Chip></td>
                    : <td>{p.m_id ? <Link href={`/admin/products?st=published&m=${p.m_id}`}>{p.sellerOrg?.name || p.seller}</Link> : p.magazine && p.seller ? <Link href="/admin/products?st=published&m=org">{p.seller}</Link> : "—"}{p.m_status && p.m_status !== "approved" ? <> <Chip tone="warn">{MERCHANT_STATUS[p.m_status]?.[0]}</Chip></> : null}</td>}
                  <td>{when(tab === "published" && !mid ? p.published_at : p.updated_at)}</td>
                  <td className="mka-act">{p.magazine
                    ? (sup ? <Link href={`/market/${p.id}/edit`} className="adm-btn">Засах</Link> : <Link href={`/market/${p.id}`} className="adm-btn">Харах</Link>)
                    : <Link href={`/admin/products/${p.id}`} className="adm-btn">{p.status === "pending_review" ? "Шалгах" : "Харах"}</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// Маркетын ангилал (нэмэх, нэр солих, устгах) ба мерчантаас ирсэн ангилал нэмэх хүсэлт
function Setup({ s, reqs }) {
  const types = typesOf(s);
  const rows = [...types, ...Array.from({ length: 4 }, () => ({ name: "", digital: false }))];
  return (
    <>
      {reqs.length > 0 && (
        <section className="adm-card flush">
          <div className="adm-card-head"><b>Ангилал нэмэх хүсэлт</b></div>
          <table className="adm-table mka-table">
            <thead><tr><th>Ангилал</th><th>Тайлбар</th><th>Хүсэгч</th><th>Огноо</th><th></th></tr></thead>
            <tbody>
              {reqs.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b></td>
                  <td className="adm-wrap">{r.note || "—"}</td>
                  <td>{r.userId ? <Link href={`/u/${r.userId}`}>{r.who || `№${r.userId}`}</Link> : "—"}</td>
                  <td>{when(r.at)}</td>
                  <td className="mka-act">
                    <form action={decideTypeRequest} className="mka-reqacts">
                      <input type="hidden" name="rid" value={r.id} />
                      <button className="adm-btn teal" name="act" value="ok">Нэмэх</button>
                      <button className="adm-btn" name="act" value="no">Татгалзах</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <form action={saveMarketSetup} className="adm-card adm-set">
        <div className="adm-card-head"><b>Ангилал</b></div>
        <p className="adm-muted small">Шинэ ангиллыг хоосон мөрөнд бичиж нэмнэ. Нэрийг арилгавал ангилал устна. Маркетын шүүлтүүрт бүтээгдэхүүнтэй ангилал л харагдана. Хүргэлтгүй ангиллын бүтээгдэхүүнд UBCab Express хүргэлт шаардахгүй.</p>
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
    </>
  );
}

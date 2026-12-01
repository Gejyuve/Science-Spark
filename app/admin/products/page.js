import Link from "next/link";
import { sql } from "@/lib/db";
import { requireSection } from "@/lib/admin";
import { listForReview, listPlatform } from "@/lib/market";
import { seedPlatform } from "@/app/market/actions";
import { saveMarketSetup } from "./actions";
import { loadSettings } from "@/lib/settings";
import { PRODUCT_STATUS, fmtMnt, typesOf } from "@/lib/market-shared";
import Head, { Chip, Flash } from "../_c/Head";

const when = (d) => (d ? new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".") : "—");
const TABS = [["pending_review", "Шалгах"], ["published", "Нийтлэгдсэн"], ["revision_required", "Засвар хүссэн"], ["hidden", "Нуусан"], ["rejected", "Татгалзсан"]];

// Админ > Маркет: мерчантын илгээсэн бүтээгдэхүүнийг шалгаж нийтлэх
export default async function AdminProducts({ searchParams }) {
  const user = await requireSection("products");
  const { st = "pending_review", ok, error } = await searchParams;
  const sup = user.role === "superadmin";
  const tabs = sup ? [...TABS, ["platform", "Платформын"], ["setup", "Ангилал, борлуулагч"]] : TABS;
  const tab = tabs.some(([k]) => k === st) ? st : "pending_review";
  const [counts, rows] = await Promise.all([
    sql`SELECT status, COUNT(*)::int AS n FROM products WHERE seller = 'merchant' GROUP BY status`,
    tab === "platform" ? listPlatform() : tab === "setup" ? [] : listForReview(tab),
  ]);
  const c = Object.fromEntries(counts.map((r) => [r.status, r.n]));
  return (
    <>
      <Head user={user} title="Маркет" sub="Мерчантын илгээсэн бүтээгдэхүүнийг шалгаж нийтлэх." tools={<Link href="/market" className="adm-btn">Маркет үзэх</Link>} />
      <Flash ok={ok} error={error} />
      <nav className="vd-tabs" aria-label="Төлөв">
        {tabs.map(([k, l]) => <Link key={k} href={`/admin/products?st=${k}`} className={tab === k ? "on" : ""}>{l}{c[k] ? <em className="mz-badge">{c[k]}</em> : null}</Link>)}
      </nav>
      {tab === "setup" ? <Setup s={await loadSettings()} /> : tab === "platform" ? <Platform rows={rows} /> : <section className="adm-card flush">
        {rows.length === 0 ? <p className="adm-empty">Энд одоогоор бүтээгдэхүүн алга.</p> : (
          <table className="adm-table">
            <thead><tr><th></th><th>Бүтээгдэхүүн</th><th>Үнэ</th><th>Борлуулагч</th><th>Мерчант</th><th>Илгээсэн</th><th></th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>{p.images[0] ? <img className="mka-th" src={p.images[0]} alt="" /> : null}</td>
                  <td><b>{p.title}</b><br /><small className="adm-muted">{p.type}</small></td>
                  <td>{p.price ? fmtMnt(p.price) : "—"}</td>
                  <td>{p.seller || `${p.u_initial || ""}.${p.u_first || ""}`}</td>
                  <td>{p.m_status ? <Chip tone={p.m_status === "approved" ? "ok" : "warn"}>{p.m_status === "approved" ? "Баталгаажсан" : "Шалгаж байна"}</Chip> : "—"}</td>
                  <td>{when(p.submitted_at)}</td>
                  <td><Link href={`/admin/products/${p.id}`} className="adm-btn">Шалгах</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>}
    </>
  );
}

const KIND = { item: "Бүтээгдэхүүн", bundle: "Багц", membership: "Гишүүнчлэл" };

// Платформ өөрөө борлуулах бүтээгдэхүүн (сэтгүүл, багц, гишүүнчлэл). Зөвхөн супер админ.
function Platform({ rows }) {
  return (
    <section className="adm-card flush">
      <div className="adm-card-head">
        <b>Платформын бүтээгдэхүүн</b>
        <form action={seedPlatform}><button className="adm-btn teal">Шинэ дугааруудыг маркетад гаргах</button></form>
      </div>
      <p className="adm-muted mka-hint">Нийтлэгдсэн сэтгүүлийн дугаар бүр хэвлэмэл үнээрээ, 100 ширхэг үлдэгдэлтэйгээр маркетад автоматаар гарна. Багцын үнэ нь дугааруудын үнийн нийлбэр. Үнэ, үлдэгдлийг «Засах»-аар өөрчилнө.</p>
      {rows.length === 0 ? <p className="adm-empty">Одоогоор алга.</p> : (
        <table className="adm-table">
          <thead><tr><th></th><th>Бүтээгдэхүүн</th><th>Төрөл</th><th>Үнэ</th><th>Үлдэгдэл</th><th>Төлөв</th><th></th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.images[0] ? <img className="mka-th" src={p.images[0]} alt="" /> : null}</td>
                <td><b>{p.title}</b></td>
                <td>{KIND[p.kind] || "—"}</td>
                <td>{p.price ? fmtMnt(p.price) : "—"}</td>
                <td>{p.stockLeft == null ? "Хязгааргүй" : p.stockLeft}</td>
                <td><Chip tone={PRODUCT_STATUS[p.status]?.[1]}>{PRODUCT_STATUS[p.status]?.[0]}</Chip></td>
                <td><Link href={`/market/${p.id}/edit`} className="adm-btn">Засах</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// Маркетын ангилал, платформын борлуулагчийн нэр. Хоосон нэр = устгах. Нэр өөрчлөхөд бүтээгдэхүүн нь дагаж шилжинэ.
function Setup({ s }) {
  const types = typesOf(s);
  const rows = [...types, ...Array.from({ length: 4 }, () => ({ name: "", digital: false }))];
  return (
    <form action={saveMarketSetup} className="adm-card adm-set">
      <div className="adm-card-head"><b>Борлуулагч</b></div>
      <label className="mka-seller">Платформын өөрийн бүтээгдэхүүний борлуулагч
        <input name="seller" defaultValue={s.marketSeller || "Unread Media"} maxLength={80} />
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
      <div className="adm-card-head"><b>Очиж авах цэгүүд</b></div>
      <p className="adm-muted small">Сэтгүүлийн хуудасны «Очиж авах» товчоор харагдана. Нэрийг арилгавал цэг устна. Газрын зурагт Google Maps-ын холбоос эсвэл «47.918, 106.917» гэж бичнэ.</p>
      <div className="mka-points">
        {[...(s.pickupPoints || []), ...Array.from({ length: 2 }, () => ({}))].map((pt, i) => (
          <div key={i} className="mka-point">
            <input name={`pp_name_${i}`} defaultValue={pt.name || ""} maxLength={80} placeholder="Нэр (жишээ: Номын их дэлгүүр)" />
            <input name={`pp_address_${i}`} defaultValue={pt.address || ""} maxLength={200} placeholder="Хаяг" />
            <input name={`pp_hours_${i}`} defaultValue={pt.hours || ""} maxLength={80} placeholder="Цагийн хуваарь" />
            <input name={`pp_phone_${i}`} defaultValue={pt.phone || ""} maxLength={40} placeholder="Утас" />
            <input name={`pp_map_${i}`} defaultValue={pt.map || ""} maxLength={300} placeholder="Газрын зураг" />
          </div>
        ))}
      </div>
      <button className="adm-btn dark" style={{ justifySelf: "start" }}>Хадгалах</button>
    </form>
  );
}

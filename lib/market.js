import { sql } from "./db";
import { merchantName } from "./merchant-shared";
import { platformSync } from "./platform-sync";

// Маркетын бүтээгдэхүүн (сервер). Тогтмол, тооцоо: lib/market-shared.js
// Бүтээгдэхүүн бүр мерчантаар дамжин борлуулагдана (merchant_id). Платформын өөрийн борлуулагч байхгүй.
// seller = 'platform' (түүхэн нэр) = сэтгүүлийн бүтээгдэхүүн (дугаар, багц, гишүүнчлэл): сэтгүүлийн захиалгын урсгалтай холбоотой,
// эзэн мерчант нь (жишээ нь Анрид/Unread Media) засна, засвар шууд хадгалагдана. JS дээр p.magazine.


const coverOf = (issueId) => `/api/magazine/page?i=${issueId}&p=1&w=640`;

// Борлуулагчийн нэр, зураг, багцын үлдэгдлийг нэмнэ
async function enrich(rows) {
  if (!rows.length) return rows;
  // Мерчантын эзэн байгууллагын админ бол байгууллагын профайлыг борлуулагчаар харуулна
  const owners = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
  const orgs = owners.length ? await sql`SELECT id, name, logo_id, about, city, leader_id FROM clubs WHERE kind = 'org' AND status = 'active' AND leader_id = ANY(${owners})` : [];
  const orgOf = Object.fromEntries(orgs.map((o) => [o.leader_id, o]));
  const parts = [...new Set(rows.flatMap((r) => r.bundle_ids || []))];
  const comp = parts.length ? await sql`SELECT id, title, stock, status, image_ids, issue_id FROM products WHERE id = ANY(${parts})` : [];
  const byId = Object.fromEntries(comp.map((c) => [c.id, c]));
  // Сэтгүүлийн 3D дүрс (mock-up)-д: дугаарын дугаар, хуудасны тоо
  const issueIds = [...new Set([...rows, ...comp].map((r) => r.issue_id).filter(Boolean))];
  const iss = issueIds.length ? await sql`SELECT id, number, pages, updated_at, price_mnt FROM magazine_issues WHERE id = ANY(${issueIds})` : [];
  const issueById = Object.fromEntries(iss.map((i) => [i.id, { id: i.id, number: i.number, pages: i.pages, updated_at: i.updated_at }]));
  const imgs = (r) => (r.image_ids?.length ? r.image_ids.map((i) => `/img/${i}`) : r.issue_id ? [coverOf(r.issue_id)] : []);
  return rows.map((r) => {
    const items = (r.bundle_ids || []).map((i) => byId[i]).filter(Boolean);
    const bundleStock = items.length ? Math.min(...items.map((c) => (c.status === "published" ? c.stock ?? 0 : 0))) : null;
    return {
      ...r,
      magazine: r.seller === "platform",
      // Мерчантын бүртгэл хараахан холбогдоогүй сэтгүүлийн бүтээгдэхүүнд эзэн байгууллагын нэр
      seller: r.m_id ? (r.shop_name || merchantName({ id: r.m_id, type: r.m_type, legal_name: r.legal_name, parent_name: r.parent_name, first_name: r.m_first })) : r.seller === "platform" ? orgOf[r.user_id]?.name || null : null,
      sellerOrg: ((r.m_id || r.seller === "platform") && orgOf[r.user_id]) || null,
      images: imgs(r).length ? imgs(r) : items.flatMap(imgs).slice(0, 4),
      items,
      // Зураг оруулаагүй сэтгүүл, багцыг 3D дүрсээр харуулна
      issues: r.image_ids?.length ? [] : (r.kind === "bundle" ? items.map((c) => issueById[c.issue_id]) : [issueById[r.issue_id]]).filter(Boolean),
      // Багцын үлдэгдэл = доторх бүтээгдэхүүний хамгийн бага үлдэгдэл. null = хязгааргүй (гишүүнчлэл)
      stockLeft: r.kind === "bundle" ? bundleStock : r.stock,
      // Сэтгүүлийн дугаарын онлайн унших үнэ (Маркетаас засна, magazine_issues.price_mnt)
      onlinePrice: r.seller === "platform" && r.kind === "item" && r.issue_id ? iss.find((i) => i.id === r.issue_id)?.price_mnt ?? null : null,
    };
  });
}

export async function loadProduct(id) {
  const rows = await sql`SELECT p.*, m.type AS m_type, m.status AS m_status, m.shop_name, m.id AS m_id,
    bp.legal_name, ip.parent_name, ip.first_name AS m_first, u.initial AS u_initial, u.first_name AS u_first FROM products p
    LEFT JOIN merchants m ON m.id = p.merchant_id
    LEFT JOIN merchant_business_profiles bp ON bp.merchant_id = m.id
    LEFT JOIN merchant_individual_profiles ip ON ip.merchant_id = m.id
    LEFT JOIN users u ON u.id = p.user_id
    WHERE p.id = ${id}`;
  return (await enrich(rows))[0] || null;
}

// Нийтэд: нийтлэгдсэн, мерчант нь борлуулах эрхтэй (баталгаажсан, хүчинтэй гэрээтэй).
// Сэтгүүлийн бүтээгдэхүүн мерчанттай байх ёстой, мерчант нь түдгэлзээгүй л бол харагдана (сэтгүүлийн захиалга тасрахгүйн тулд).
export async function listPublished({ type = null, limit = 60 } = {}) {
  const rows = await sql`SELECT p.*, m.type AS m_type, m.status AS m_status, m.shop_name, m.id AS m_id,
    bp.legal_name, ip.parent_name, ip.first_name AS m_first, u.initial AS u_initial, u.first_name AS u_first FROM products p
    LEFT JOIN merchants m ON m.id = p.merchant_id
    LEFT JOIN merchant_business_profiles bp ON bp.merchant_id = m.id
    LEFT JOIN merchant_individual_profiles ip ON ip.merchant_id = m.id
    LEFT JOIN users u ON u.id = p.user_id
    WHERE p.status = 'published' AND (${type}::text IS NULL OR p.type = ${type})
      AND ((p.seller = 'platform' AND (m.id IS NULL OR m.status NOT IN ('rejected', 'suspended', 'terminated'))) OR (m.status = 'approved' AND EXISTS (SELECT 1 FROM merchant_agreements a WHERE a.merchant_id = m.id AND a.status = 'active')))
    ORDER BY (p.seller = 'platform') DESC, p.sort ASC, p.published_at DESC NULLS LAST, p.id DESC LIMIT ${limit}`;
  return enrich(rows);
}

// Нийтэд харагдах бүтээгдэхүүнтэй ангиллууд (маркетын шүүлтүүрт зөвхөн эдгээрийг харуулна)
export async function listPublishedTypes() {
  const rows = await sql`SELECT DISTINCT p.type FROM products p LEFT JOIN merchants m ON m.id = p.merchant_id
    WHERE p.status = 'published' AND p.type IS NOT NULL
      AND ((p.seller = 'platform' AND (m.id IS NULL OR m.status NOT IN ('rejected', 'suspended', 'terminated'))) OR (m.status = 'approved' AND EXISTS (SELECT 1 FROM merchant_agreements a WHERE a.merchant_id = m.id AND a.status = 'active')))`;
  return rows.map((r) => r.type);
}

// Засах эрх: эзэн мерчант; сэтгүүлийн бүтээгдэхүүнийг супер админ ч засна
export const canEditProduct = (user, p) => !!user && !!p && (p.user_id === user.id || (p.magazine && user.role === "superadmin"));

// «Миний бүтээгдэхүүн»: сэтгүүлийн бүтээгдэхүүн (эзэн нь бол) эхэнд
export async function listMine(user) {
  return enrich(await sql`SELECT p.*, m.type AS m_type, m.status AS m_status, m.shop_name, m.id AS m_id,
    bp.legal_name, ip.parent_name, ip.first_name AS m_first FROM products p
    LEFT JOIN merchants m ON m.id = p.merchant_id
    LEFT JOIN merchant_business_profiles bp ON bp.merchant_id = m.id
    LEFT JOIN merchant_individual_profiles ip ON ip.merchant_id = m.id
    WHERE p.user_id = ${user.id}
    ORDER BY (p.seller = 'platform') DESC, CASE WHEN p.seller = 'platform' THEN p.sort END ASC, p.updated_at DESC`);
}

export async function listForReview(status, merchantId = null) {
  const rows = await sql`SELECT p.*, m.type AS m_type, m.status AS m_status, m.shop_name, m.id AS m_id,
    bp.legal_name, ip.parent_name, ip.first_name AS m_first, u.initial AS u_initial, u.first_name AS u_first FROM products p
    LEFT JOIN merchants m ON m.id = p.merchant_id
    LEFT JOIN merchant_business_profiles bp ON bp.merchant_id = m.id
    LEFT JOIN merchant_individual_profiles ip ON ip.merchant_id = m.id
    LEFT JOIN users u ON u.id = p.user_id
    WHERE (${merchantId}::int IS NULL AND p.status = ${status}) OR p.merchant_id = ${merchantId}::int
    ORDER BY (p.seller = 'platform') DESC, CASE WHEN p.seller = 'platform' THEN p.sort END ASC, COALESCE(p.submitted_at, p.updated_at) ASC LIMIT 200`;
  return enrich(rows);
}

// Нийтлэгдсэн бүтээгдэхүүнтэй мерчантууд (Админ > Маркет > Нийтлэгдсэн)
export async function merchantsWithProducts() {
  const rows = await sql`SELECT m.id, m.type, m.status, m.shop_name, m.user_id, bp.legal_name, ip.parent_name, ip.first_name,
      COUNT(*) FILTER (WHERE p.status = 'published')::int AS published, COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE p.seller = 'platform')::int AS magazine, MAX(p.published_at) AS last_at
    FROM products p JOIN merchants m ON m.id = p.merchant_id
    LEFT JOIN merchant_business_profiles bp ON bp.merchant_id = m.id
    LEFT JOIN merchant_individual_profiles ip ON ip.merchant_id = m.id
    GROUP BY m.id, bp.legal_name, ip.parent_name, ip.first_name
    HAVING COUNT(*) FILTER (WHERE p.status = 'published') > 0
    ORDER BY (COUNT(*) FILTER (WHERE p.seller = 'platform') > 0) DESC, published DESC, m.id`;
  // Сэтгүүл борлуулдаг мерчантыг байгууллагынх нь нэрээр (Unread Media) харуулна
  const leads = rows.filter((r) => r.magazine).map((r) => r.user_id);
  const orgs = leads.length ? await sql`SELECT name, leader_id FROM clubs WHERE kind = 'org' AND status = 'active' AND leader_id = ANY(${leads})` : [];
  const orgOf = Object.fromEntries(orgs.map((o) => [o.leader_id, o.name]));
  const out = rows.map((r) => {
    const own = r.shop_name || merchantName(r);
    const org = r.magazine ? orgOf[r.user_id] : null;
    return { ...r, name: org || own, alias: org && org !== own ? own : null };
  });
  // Мерчантын бүртгэлд хараахан холбогдоогүй сэтгүүлүүд: эзэн байгууллагаар (Unread Media) нь харуулна
  const [o] = await sql`SELECT c.name, COUNT(p.id) FILTER (WHERE p.status = 'published')::int AS published, COUNT(p.id)::int AS total,
      MAX(p.published_at) AS last_at
    FROM products p LEFT JOIN clubs c ON c.kind = 'org' AND c.leader_id = p.user_id AND c.status = 'active'
    WHERE p.seller = 'platform' AND p.merchant_id IS NULL GROUP BY c.name ORDER BY total DESC LIMIT 1`;
  if (o?.total) out.unshift({ id: "org", name: o.name || "Сэтгүүл", type: "business", status: null, noMerchant: true, magazine: o.total, published: o.published, total: o.total, last_at: o.last_at });
  return out;
}

// Мерчантын бүртгэлд холбогдоогүй сэтгүүлийн бүтээгдэхүүн
export async function listUnlinkedMagazines() {
  return enrich(await sql`SELECT p.*, NULL::int AS m_id FROM products p WHERE p.seller = 'platform' AND p.merchant_id IS NULL ORDER BY p.sort ASC, p.id ASC`);
}

// Сэтгүүл борлуулдаг байгууллагын админ мерчантаар бүртгүүлбэл сэтгүүлүүдийг тэр мерчантад холбоно
export async function linkMagazinesToMerchant(merchantId) {
  await sql`UPDATE products p SET merchant_id = m.id, updated_at = now() FROM merchants m
    WHERE m.id = ${merchantId} AND p.seller = 'platform' AND p.merchant_id IS NULL AND p.user_id = m.user_id`;
}

// Сэтгүүлийн дугааруудыг маркетад гаргах: шинэ дугаарыг үнэ, 100 үлдэгдэлтэй нийтэлж, багцыг шинэчилнэ (lib/platform-sync.js)
export async function seedPlatformProducts() {
  const count = async () => (await sql`SELECT count(*) FILTER (WHERE status = 'published')::int AS n FROM products WHERE seller = 'platform'`)[0].n;
  const before = await count();
  // Шинэ дугаар нь одоо байгаа сэтгүүлийн бүтээгдэхүүний мерчантад (Анрид/Unread Media) харьяална
  const [own] = await sql`SELECT merchant_id, user_id FROM products WHERE seller = 'platform' AND user_id IS NOT NULL ORDER BY merchant_id NULLS LAST, id LIMIT 1`;
  await sql.transaction(platformSync(sql, own || {}));
  return (await count()) - before;
}

// Мерчантын гэрээний шат: бүтээгдэхүүнийг редакц руу илгээхээс өмнө шалгана
// none: мерчант бүртгэлгүй · form: мэдээлэл бөглөж байна · sign: гэрээ баталгаажуулах · ready: баталгаажуулсан · blocked
export function merchantStage(m) {
  if (!m || m.status === "rejected") return "none";
  if (["draft", "revision_required"].includes(m.status)) return "form";
  if (["suspended", "terminated"].includes(m.status)) return "blocked";
  if (m.agreement || m.agreementOpen?.status === "pending_platform") return "ready";
  return "sign";
}

// Гэрээгээ бүтээгдэхүүний хуудаснаас баталгаажуулсны дараа тэр бүтээгдэхүүнийг шууд редакц руу илгээнэ.
// Өмнө нь мерчант «Редакц руу илгээх»-ийг дахин дарахаа мартаж, бүтээгдэхүүн ноорог хэвээр үлддэг байсан.
// Заавал талбарууд бүрэн бол л илгээнэ; дутуу бол false буцааж, хэрэглэгч маягтаа засаад өөрөө илгээнэ.
export async function submitAfterAgreement({ userId, merchantId, productId }) {
  const [p] = await sql`SELECT * FROM products WHERE id = ${productId} AND user_id = ${userId} AND seller = 'merchant'`;
  if (!p || !["draft", "revision_required", "rejected", "hidden"].includes(p.status)) return null;
  const d = p.delivery || {};
  const complete = p.title && p.type && p.price != null && (p.description || "").length >= 30
    && (p.image_ids?.length || p.issue_id) && (p.kind !== "item" || p.stock > 0)
    && (d.method !== "ubcab" || (d.weight && d.size && d.from));
  if (!complete) return null;
  const [done] = await sql`UPDATE products SET status = 'pending_review', merchant_id = ${merchantId}, submitted_at = now(), review_note = NULL, updated_at = now()
                           WHERE id = ${productId} AND user_id = ${userId} AND status = ${p.status} RETURNING id, title`;
  return done || null;
}

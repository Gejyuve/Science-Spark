import { sql } from "./db";
import { merchantName } from "./merchant-shared";
import { loadSettings } from "./settings";
import { platformSync } from "./platform-sync";

// Маркетын бүтээгдэхүүн (сервер). Тогтмол, тооцоо: lib/market-shared.js
// seller = 'platform': Платформ (компани) өөрөө борлуулна — сэтгүүл, багц, гишүүнчлэл. Мерчантын гэрээ шаардахгүй.

const coverOf = (issueId) => `/api/magazine/page?i=${issueId}&p=1&w=640`;

// Борлуулагчийн нэр, зураг, багцын үлдэгдлийг нэмнэ
async function enrich(rows) {
  if (!rows.length) return rows;
  const s = await loadSettings();
  // Платформын борлуулагчийн байгууллагын профайл (id-аар, нэрээ сольсон ч холбоо тасрахгүй)
  const org = rows.some((r) => r.seller === "platform") ? await platformSellerOrg() : null;
  const platformName = org?.name || s.marketSeller || "Анрид ХХК";
  const parts = [...new Set(rows.flatMap((r) => r.bundle_ids || []))];
  const comp = parts.length ? await sql`SELECT id, title, stock, status, image_ids, issue_id FROM products WHERE id = ANY(${parts})` : [];
  const byId = Object.fromEntries(comp.map((c) => [c.id, c]));
  // Сэтгүүлийн 3D дүрс (mock-up)-д: дугаарын дугаар, хуудасны тоо
  const issueIds = [...new Set([...rows, ...comp].map((r) => r.issue_id).filter(Boolean))];
  const iss = issueIds.length ? await sql`SELECT id, number, pages, updated_at FROM magazine_issues WHERE id = ANY(${issueIds})` : [];
  const issueById = Object.fromEntries(iss.map((i) => [i.id, { id: i.id, number: i.number, pages: i.pages, updated_at: i.updated_at }]));
  const imgs = (r) => (r.image_ids?.length ? r.image_ids.map((i) => `/img/${i}`) : r.issue_id ? [coverOf(r.issue_id)] : []);
  return rows.map((r) => {
    const items = (r.bundle_ids || []).map((i) => byId[i]).filter(Boolean);
    const bundleStock = items.length ? Math.min(...items.map((c) => (c.status === "published" ? c.stock ?? 0 : 0))) : null;
    return {
      ...r,
      platform: r.seller === "platform",
      seller: r.seller === "platform" ? platformName
        : r.m_id ? merchantName({ id: r.m_id, type: r.m_type, legal_name: r.legal_name, parent_name: r.parent_name, first_name: r.m_first }) : null,
      sellerOrg: r.seller === "platform" && org ? org : null,
      images: imgs(r).length ? imgs(r) : items.flatMap(imgs).slice(0, 4),
      items,
      // Зураг оруулаагүй сэтгүүл, багцыг 3D дүрсээр харуулна
      issues: r.image_ids?.length ? [] : (r.kind === "bundle" ? items.map((c) => issueById[c.issue_id]) : [issueById[r.issue_id]]).filter(Boolean),
      // Багцын үлдэгдэл = доторх бүтээгдэхүүний хамгийн бага үлдэгдэл. null = хязгааргүй (гишүүнчлэл)
      stockLeft: r.kind === "bundle" ? bundleStock : r.stock,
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

// Нийтэд: нийтлэгдсэн; мерчантынх бол мерчант нь борлуулах эрхтэй (баталгаажсан, хүчинтэй гэрээтэй)
export async function listPublished({ type = null, limit = 60 } = {}) {
  const rows = await sql`SELECT p.*, m.type AS m_type, m.status AS m_status, m.shop_name, m.id AS m_id,
    bp.legal_name, ip.parent_name, ip.first_name AS m_first, u.initial AS u_initial, u.first_name AS u_first FROM products p
    LEFT JOIN merchants m ON m.id = p.merchant_id
    LEFT JOIN merchant_business_profiles bp ON bp.merchant_id = m.id
    LEFT JOIN merchant_individual_profiles ip ON ip.merchant_id = m.id
    LEFT JOIN users u ON u.id = p.user_id
    WHERE p.status = 'published' AND (${type}::text IS NULL OR p.type = ${type})
      AND (p.seller = 'platform' OR (m.status = 'approved' AND EXISTS (SELECT 1 FROM merchant_agreements a WHERE a.merchant_id = m.id AND a.status = 'active')))
    ORDER BY (p.seller = 'platform') DESC, p.sort ASC, p.published_at DESC NULLS LAST, p.id DESC LIMIT ${limit}`;
  return enrich(rows);
}

// Нийтэд харагдах бүтээгдэхүүнтэй ангиллууд (маркетын шүүлтүүрт зөвхөн эдгээрийг харуулна)
export async function listPublishedTypes() {
  const rows = await sql`SELECT DISTINCT p.type FROM products p LEFT JOIN merchants m ON m.id = p.merchant_id
    WHERE p.status = 'published' AND p.type IS NOT NULL
      AND (p.seller = 'platform' OR (m.status = 'approved' AND EXISTS (SELECT 1 FROM merchant_agreements a WHERE a.merchant_id = m.id AND a.status = 'active')))`;
  return rows.map((r) => r.type);
}

// Платформын (сэтгүүлийн) бүтээгдэхүүнийг засах эрх: супер админ эсвэл борлуулагч байгууллагын (settings.marketSeller) удирдагч
// settings.marketSellerId (байгууллагын id) байвал түүгээр, эс бөгөөс нэрээр (хуучин тохиргоо)
export async function platformSellerOrg() {
  const s = await loadSettings();
  const id = Number(s.marketSellerId) || 0;
  const [o] = id
    ? await sql`SELECT id, name, leader_id, logo_id, about, city FROM clubs WHERE id = ${id} AND kind = 'org' AND status = 'active'`
    : await sql`SELECT id, name, leader_id, logo_id, about, city FROM clubs WHERE kind = 'org' AND status = 'active' AND lower(name) = lower(${s.marketSeller || ""}) LIMIT 1`;
  return o || null;
}

export async function canManagePlatform(user) {
  if (!user || user.is_bot) return false;
  if (user.role === "superadmin") return true;
  const o = await platformSellerOrg();
  return !!o && o.leader_id === user.id;
}

// «Миний бүтээгдэхүүн»: супер админ, борлуулагч байгууллагын удирдагчид платформын бүтээгдэхүүн (сэтгүүл, багц) эхэнд харагдана
export async function listMine(user) {
  const userId = user.id;
  const lead = await canManagePlatform(user);
  return enrich(await sql`SELECT * FROM products WHERE (user_id = ${userId} AND seller = 'merchant') OR (${lead} AND seller = 'platform')
                          ORDER BY (seller = 'platform') DESC, CASE WHEN seller = 'platform' THEN sort END ASC, updated_at DESC`);
}

export async function listPlatform() {
  return enrich(await sql`SELECT * FROM products WHERE seller = 'platform' ORDER BY sort ASC, id ASC`);
}

export async function listForReview(status) {
  const rows = await sql`SELECT p.*, m.type AS m_type, m.status AS m_status, m.shop_name, m.id AS m_id,
    bp.legal_name, ip.parent_name, ip.first_name AS m_first, u.initial AS u_initial, u.first_name AS u_first FROM products p
    LEFT JOIN merchants m ON m.id = p.merchant_id
    LEFT JOIN merchant_business_profiles bp ON bp.merchant_id = m.id
    LEFT JOIN merchant_individual_profiles ip ON ip.merchant_id = m.id
    LEFT JOIN users u ON u.id = p.user_id
    WHERE p.status = ${status} AND p.seller = 'merchant' ORDER BY COALESCE(p.submitted_at, p.updated_at) ASC LIMIT 200`;
  return enrich(rows);
}

// Сэтгүүлийн дугааруудыг маркетад гаргах: шинэ дугаарыг үнэ, 100 үлдэгдэлтэй нийтэлж, багцыг шинэчилнэ (lib/platform-sync.js)
export async function seedPlatformProducts() {
  const count = async () => (await sql`SELECT count(*) FILTER (WHERE status = 'published')::int AS n FROM products WHERE seller = 'platform'`)[0].n;
  const before = await count();
  await sql.transaction(platformSync(sql));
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

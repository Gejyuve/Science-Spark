import { sql } from "./db";
import { merchantName } from "./merchant-shared";
import { loadSettings } from "./settings";

// Маркетын бүтээгдэхүүн (сервер). Тогтмол, тооцоо: lib/market-shared.js
// seller = 'platform': Платформ (компани) өөрөө борлуулна — сэтгүүл, багц, гишүүнчлэл. Мерчантын гэрээ шаардахгүй.

const coverOf = (issueId) => `/api/magazine/page?i=${issueId}&p=1`;

// Борлуулагчийн нэр, зураг, багцын үлдэгдлийг нэмнэ
async function enrich(rows) {
  if (!rows.length) return rows;
  const s = await loadSettings();
  const platformName = s.company?.legalName || "Science Spark";
  const parts = [...new Set(rows.flatMap((r) => r.bundle_ids || []))];
  const comp = parts.length ? await sql`SELECT id, title, stock, status, image_ids, issue_id FROM products WHERE id = ANY(${parts})` : [];
  const byId = Object.fromEntries(comp.map((c) => [c.id, c]));
  // Сэтгүүлийн 3D дүрс (mock-up)-д: дугаарын дугаар, хуудасны тоо
  const issueIds = [...new Set([...rows, ...comp].map((r) => r.issue_id).filter(Boolean))];
  const iss = issueIds.length ? await sql`SELECT id, number, pages FROM magazine_issues WHERE id = ANY(${issueIds})` : [];
  const issueById = Object.fromEntries(iss.map((i) => [i.id, { id: i.id, number: i.number, pages: i.pages }]));
  const imgs = (r) => (r.image_ids?.length ? r.image_ids.map((i) => `/img/${i}`) : r.issue_id ? [coverOf(r.issue_id)] : []);
  return rows.map((r) => {
    const items = (r.bundle_ids || []).map((i) => byId[i]).filter(Boolean);
    const bundleStock = items.length ? Math.min(...items.map((c) => (c.status === "published" ? c.stock ?? 0 : 0))) : null;
    return {
      ...r,
      platform: r.seller === "platform",
      seller: r.seller === "platform" ? platformName
        : r.m_id ? merchantName({ id: r.m_id, type: r.m_type, legal_name: r.legal_name, parent_name: r.parent_name, first_name: r.m_first }) : null,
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

export async function listMine(userId) {
  return enrich(await sql`SELECT * FROM products WHERE user_id = ${userId} AND seller = 'merchant' ORDER BY updated_at DESC`);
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

// Сэтгүүлийн дугаар бүрээс бүтээгдэхүүн, бүгдийг нь багц, жилийн гишүүнчлэлийг (байхгүй бол) ноорог болгон үүсгэнэ
export async function seedPlatformProducts(userId) {
  const issues = await sql`SELECT i.id, i.number, i.title, i.print_price, i.pages FROM magazine_issues i
    WHERE i.status = 'published' AND NOT EXISTS (SELECT 1 FROM products p WHERE p.issue_id = i.id AND p.seller = 'platform')
    ORDER BY i.number`;
  let made = 0;
  for (const i of issues) {
    await sql`INSERT INTO products (user_id, seller, kind, issue_id, status, title, type, description, price, delivery, sort)
      VALUES (${userId}, 'platform', 'item', ${i.id}, 'draft', ${`«Гэж Юу Вэ?» сэтгүүл · Дугаар ${i.number}`}, 'Ном, сэтгүүл',
        ${`${i.title}. ${i.pages ? `${i.pages} нүүр. ` : ""}Хэвлэмэл сэтгүүл.`}, ${i.print_price || null},
        ${JSON.stringify({ method: "mongol_post", weight: null, size: "S", from: "Улаанбаатар", prep: 2 })}::jsonb, ${i.number})`;
    made++;
  }
  const items = await sql`SELECT p.id, p.title FROM products p JOIN magazine_issues i ON i.id = p.issue_id
    WHERE p.seller = 'platform' AND p.kind = 'item' ORDER BY i.number`;
  const [bundle] = await sql`SELECT id FROM products WHERE seller = 'platform' AND kind = 'bundle'`;
  if (items.length >= 2 && !bundle) {
    await sql`INSERT INTO products (user_id, seller, kind, bundle_ids, status, title, type, description, delivery, sort)
      VALUES (${userId}, 'platform', 'bundle', ${items.map((x) => x.id)}, 'draft', ${`«Гэж Юу Вэ?» сэтгүүл · ${items.length} дугаар багцаар`}, 'Ном, сэтгүүл',
        ${`Багцад: ${items.map((x) => x.title.replace(/^.*· /, "")).join(", ")}.`},
        ${JSON.stringify({ method: "mongol_post", weight: null, size: "M", from: "Улаанбаатар", prep: 2 })}::jsonb, 100)`;
    made++;
  } else if (bundle && items.length) {
    await sql`UPDATE products SET bundle_ids = ${items.map((x) => x.id)} WHERE id = ${bundle.id}`;
  }
  const [mem] = await sql`SELECT id FROM products WHERE seller = 'platform' AND kind = 'membership'`;
  if (!mem) {
    await sql`INSERT INTO products (user_id, seller, kind, months, status, title, type, description, delivery, sort)
      VALUES (${userId}, 'platform', 'membership', 12, 'draft', 'Жилийн гишүүнчлэл', 'Дижитал бүтээгдэхүүн', '', '{"method":"digital"}'::jsonb, 200)`;
    made++;
  }
  return made;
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

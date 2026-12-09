import { sql } from "./db";

export * from "./world-shared";

export async function listWorldOrgs() {
  return sql`
    SELECT c.id, c.name, c.logo_id AS logo, c.website, c.created_at,
      (SELECT COUNT(*) FROM club_follows f WHERE f.club_id = c.id)::int AS followers,
      (SELECT COUNT(*) FROM posts p WHERE p.club_id = c.id AND p.status = 'published')::int AS posts,
      (SELECT COUNT(*) FROM posts p WHERE p.club_id = c.id AND p.status = 'pending')::int AS pending
    FROM clubs c WHERE c.kind = 'org' AND c.world AND c.status = 'active' ORDER BY c.name`;
}

// «Дэлхий хаана» мэдээний жагсаалт (хамгийн шинэ нь эхэнд); org өгвөл зөвхөн тэр байгууллагынх
export async function listWorldPosts({ org = null, limit = 20 } = {}) {
  return sql`
    SELECT p.id, p.kind, p.title, p.subtitle, p.body, p.image_id, p.created_at, p.author_id, p.category, p.meta,
           u.initial, u.first_name, u.avatar_id AS avatar, cl.name AS club_name
    FROM posts p JOIN users u ON u.id = p.author_id LEFT JOIN clubs cl ON cl.id = p.club_id
    WHERE p.status = 'published' AND p.meta->>'world' = 'true'
      AND (${!org}::boolean OR p.club_id = ${org || 0})
    ORDER BY p.created_at DESC LIMIT ${limit}`;
}

export async function worldCount(org = null) {
  const [r] = await sql`SELECT COUNT(*)::int AS n FROM posts WHERE status = 'published' AND meta->>'world' = 'true'
                        AND (${!org}::boolean OR club_id = ${org || 0})`;
  return r.n;
}

// Админ > Ботууд: «Дэлхий хаана» мэдээний картууд (зураг + гарчиг). status: pending | published | rejected | all
export async function listWorldNews({ status = "pending", limit = 60 } = {}) {
  const all = status === "all";
  return sql`
    SELECT p.id, p.title, p.subtitle, p.status, p.image_id, p.created_at, c.id AS org_id, c.name AS org_name, c.logo_id AS org_logo
    FROM posts p LEFT JOIN clubs c ON c.id = p.club_id
    WHERE p.meta->>'world' = 'true' AND p.status <> 'removed' AND (${all}::boolean OR p.status = ${status})
    ORDER BY p.created_at DESC LIMIT ${limit}`;
}

export async function worldNewsCounts() {
  const rows = await sql`SELECT status, COUNT(*)::int AS n FROM posts WHERE meta->>'world' = 'true' AND status <> 'removed' GROUP BY status`;
  const out = { pending: 0, published: 0, rejected: 0, all: 0, noimg: 0 };
  for (const r of rows) { out[r.status] = r.n; out.all += r.n; }
  const [x] = await sql`SELECT COUNT(*)::int AS n FROM posts WHERE meta->>'world' = 'true' AND status IN ('pending', 'rejected') AND image_id IS NULL`;
  out.noimg = x.n;
  return out;
}

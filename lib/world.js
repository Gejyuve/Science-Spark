import { sql } from "./db";

export * from "./world-shared";

export async function listWorldOrgs() {
  return sql`
    SELECT c.id, c.name, c.logo_id AS logo, c.website, c.leader_id AS bot_id, c.created_at,
      (SELECT COUNT(*) FROM club_follows f WHERE f.club_id = c.id)::int AS followers,
      (SELECT COUNT(*) FROM posts p WHERE p.club_id = c.id AND p.status = 'published')::int AS posts,
      (SELECT COUNT(*) FROM posts p WHERE p.club_id = c.id AND p.status = 'pending')::int AS pending,
      (SELECT COUNT(*) FROM notifications n WHERE n.user_id = c.leader_id AND n.read_at IS NULL)::int AS unread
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

import { sql } from "./db";
import { notify, notifyClubFollowers } from "./notify";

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

// Админ > Ботууд: «Дэлхий хаана» мэдээний картууд (зураг + гарчиг).
// status: pending (ботын бэлдсэн, хянагдаагүй) | ready (хянасан, нийтлэхэд бэлэн, цаг товлож болно)
export async function listWorldNews({ status = "pending", limit = 60 } = {}) {
  return sql`
    SELECT p.id, p.title, p.status, p.image_id, p.created_at, p.reviewed_at, p.meta->>'publish_at' AS publish_at,
           c.id AS org_id, c.name AS org_name, c.logo_id AS org_logo
    FROM posts p LEFT JOIN clubs c ON c.id = p.club_id
    WHERE p.meta->>'world' = 'true' AND p.status = ${status}
    ORDER BY CASE WHEN ${status} = 'ready' THEN COALESCE((p.meta->>'publish_at')::timestamptz, 'infinity') END ASC,
             COALESCE(p.reviewed_at, p.created_at) DESC
    LIMIT ${limit}`;
}

export async function worldNewsCounts() {
  const [r] = await sql`SELECT COUNT(*) FILTER (WHERE status = 'pending')::int AS pending, COUNT(*) FILTER (WHERE status = 'ready')::int AS ready
                        FROM posts WHERE meta->>'world' = 'true' AND status IN ('pending', 'ready')`;
  return r;
}

// Цаг нь болсон товлосон мэдээг нийтэлнэ. Хуудас ачаалах бүрт (минутад нэг удаа) дуудагдана.
let lastRun = 0;
export async function publishDueWorld({ force = false } = {}) {
  if (!force && Date.now() - lastRun < 60000) return [];
  lastRun = Date.now();
  try {
    const rows = await sql`
      UPDATE posts SET status = 'published', created_at = (meta->>'publish_at')::timestamptz
      WHERE status = 'ready' AND meta->>'world' = 'true' AND meta->>'publish_at' IS NOT NULL
        AND (meta->>'publish_at')::timestamptz <= now()
      RETURNING id, club_id, reviewer_id, title`;
    for (const r of rows) {
      if (r.club_id) await notifyClubFollowers({ clubId: r.club_id, kind: "world_post", postId: r.id });
      if (r.reviewer_id) await notify({ userId: r.reviewer_id, kind: "world_live", postId: r.id, clubId: r.club_id });
    }
    return rows;
  } catch {
    lastRun = 0;
    return [];
  }
}

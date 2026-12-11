import crypto from "node:crypto";
import { sql, ensureSchema } from "@/lib/db";
import { WORLD_DAILY, WORLD_QUEUE, WORLD_MIN_WORDS, WORLD_BAD_CHARS, WORLD_BAD_LABELS } from "@/lib/world-shared";
import { NODES, syncTree, validCategory } from "@/lib/tree";
import { cleanSources, bodyRule, titleRule } from "@/lib/md";
import { storeImageOptions, storeInfographic } from "@/lib/world-image";
import { cleanInfographic } from "@/lib/infographic";

export const dynamic = "force-dynamic";

// Бот API: супер админы тохируулсан автомат даалгавар ботын нэрээр нийтлэл бичиж редакц руу илгээнэ.
// Нэг л түлхүүрээр (BOT_API_KEY) ажиллана. Энэ түлхүүрээр зөвхөн ботын нэрээр нийтлэл хянуулахаар илгээж болно:
// нийтлэх, мөнгө, хэрэглэгч, тохиргоонд хүрэхгүй. Нийтлэл редакц батлах хүртэл нийтлэгдэхгүй.
const DAILY_MAX = 6;

function authorized(req) {
  const key = process.env.BOT_API_KEY || "";
  if (key.length < 24) return false;
  const got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const h = (s) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(h(got), h(key));
}

const fail = (error, status = 400) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

// Ботууд, ангиллууд, сүүлийн нийтлэлүүдийн гарчиг (давхардуулахгүйн тулд)
export async function GET(req) {
  if (!authorized(req)) return fail("unauthorized", 401);
  await ensureSchema();
  await syncTree(sql);
  const bots = await sql`
    SELECT u.id, u.initial, u.first_name, u.surname,
      (SELECT COUNT(*) FROM posts p WHERE p.author_id = u.id AND p.status <> 'removed')::int AS posts
    FROM users u WHERE u.is_bot AND u.restricted_at IS NULL ORDER BY u.id`;
  const titles = await sql`SELECT id, title, category, status FROM posts
                           WHERE kind = 'Нийтлэл' AND status <> 'removed' ORDER BY id DESC LIMIT 500`;
  const categories = [...NODES.values()].filter((n) => n.depth >= 2).map((n) => ({ path: n.path, name: n.name }));
  // «Дэлхий хаана»: олон улсын байгууллагын албан бус мэдээний хаягууд, сүүлийн мэдээ (эх сурвалжийн холбоосоор давхардуулахгүйн тулд)
  const world_orgs = await sql`SELECT c.id, c.name, c.website, c.logo_id FROM clubs c
                               WHERE c.kind = 'org' AND c.world AND c.status = 'active' ORDER BY c.id`;
  const world_recent = await sql`SELECT id, club_id AS org_id, title, status, created_at, image_id,
                                   ARRAY(SELECT s->>'url' FROM jsonb_array_elements(COALESCE(meta->'sources', '[]'::jsonb)) s WHERE s->>'url' IS NOT NULL) AS urls
                                 FROM posts WHERE meta->>'world' = 'true' AND status <> 'removed' ORDER BY id DESC LIMIT 300`;
  // Редакцын шийдвэр: хянасан, буцаасан, устгасан сүүлийн 30 мэдээ. Бот эндээс суралцана.
  const fb = await sql`SELECT id, club_id AS org_id, status, review_note, reviewed_at, title, subtitle, body, image_id,
                              meta->'bot_original' AS original, meta->'image_options' AS opts
                       FROM posts WHERE meta->>'world' = 'true' AND reviewed_at IS NOT NULL AND status IN ('ready', 'published', 'rejected', 'removed') AND (status <> 'removed' OR reviewer_id IS NOT NULL)
                       ORDER BY reviewed_at DESC LIMIT 30`;
  const world_feedback = fb.map((r) => {
    const o = r.original || null;
    const opts = Array.isArray(r.opts) ? r.opts : [];
    const ci = opts.findIndex((x) => x.id === r.image_id);
    const edited = o ? ["title", "subtitle", "body"].filter((k) => (o[k] || "") !== (r[k] || "")) : null;
    return {
      id: r.id, org_id: r.org_id, decision: { ready: "approved", published: "approved", rejected: "rejected", removed: "deleted" }[r.status],
      note: r.review_note || null, at: r.reviewed_at,
      edited, original: o && edited.length ? o : null, final: o && edited.length ? { title: r.title, subtitle: r.subtitle, body: r.body } : null,
      cover: ci < 0 ? "uploaded" : opts[ci]?.info ? "infographic" : `photo ${ci + 1}`,
    };
  });
  const [{ pending }] = await sql`SELECT COUNT(*)::int AS pending FROM posts WHERE meta->>'world' = 'true' AND status = 'pending'`;
  const world_queue = { pending, target: WORLD_QUEUE, need: Math.max(0, WORLD_QUEUE - pending) };
  return Response.json({ bots, categories, articles: titles, world_orgs, world_recent, world_queue, world_feedback }, { headers: { "Cache-Control": "no-store" } });
}

// Ботын нэрээр нийтлэл редакц руу илгээнэ: { bot_id, title, subtitle?, body, category, sources[] }
// «Дэлхий хаана» мэдээ: { org_id, title, subtitle?, body (300-500 үг, «Сэтгүүлчийн дүгнэлт:», «Эх сурвалж:» шошгогүй), category, sources[] (эх мэдээний холбоостой),
//   images: [{ url? (https зураг), page? (url-гүй бол энэ хуудасны og:image), source (зохиогч, лиценз) }] 1-3 ширхэг }
//   (хуучин хэлбэр image: {...} ч болно). Эхний амжилттай татагдсан нь ковер, бүгд редакторт санал болгоно.
//   infographic (заавал биш): { type: "steps" (3-5 алхам) | "stats" (2-4 тоо), title, items: [{ value?, label }], note? }
//   сайтын өнгөөр зурагдаж, зургийн саналуудын сүүлд нэмэгдэнэ.
// Хянуулж буй мэдээний зургийн саналыг солих: { post_id, images: [...], infographic? }
// Хянуулж буй мэдээнд инфографик нэмэх/солих: { post_id, infographic }
// Хянуулж буй мэдээг устгах: { post_id, delete: true }
export async function POST(req) {
  if (!authorized(req)) return fail("unauthorized", 401);
  let d;
  try { d = await req.json(); } catch (e) { return fail("Invalid JSON"); }
  await ensureSchema();
  await syncTree(sql);
  if (d?.org_id != null) return worldPost(d);
  if (d?.post_id != null) return worldImage(d);
  const [bot] = await sql`SELECT id, bot_by FROM users WHERE id = ${Number(d?.bot_id) || 0} AND is_bot AND restricted_at IS NULL`;
  if (!bot) return fail("Бот олдсонгүй", 404);
  const title = String(d.title || "").trim().slice(0, 200);
  const subtitle = String(d.subtitle || "").trim().slice(0, 250) || null;
  const body = String(d.body || "").trim().slice(0, 40000);
  const category = String(d.category || "");
  if (!title || !body) return fail("Гарчиг болон агуулгаа бөглөнө үү");
  if (!validCategory(category)) return fail("Ангилал буруу байна (дор хаяж салбар хүртэл)");
  const rule = titleRule("Нийтлэл", title).error ? titleRule("Нийтлэл", title) : bodyRule("Нийтлэл", body);
  if (rule.error) return fail(rule.error);
  const sources = cleanSources(JSON.stringify(Array.isArray(d.sources) ? d.sources : []));
  if (!sources.length) return fail("Дор хаяж нэг эх сурвалж оруулна уу");
  const [dup] = await sql`SELECT id FROM posts WHERE kind = 'Нийтлэл' AND status <> 'removed' AND lower(title) = lower(${title}) LIMIT 1`;
  if (dup) return fail(`Ийм гарчигтай нийтлэл байна (#${dup.id})`, 409);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM posts WHERE meta->>'via' = 'bot_api' AND created_at > now() - interval '24 hours'`;
  if (n >= DAILY_MAX) return fail(`Өдөрт ${DAILY_MAX}-аас илүү нийтлэл илгээхгүй`, 429);
  const meta = { sources, cover: null, via: "bot_api" };
  const [p] = await sql`
    INSERT INTO posts (author_id, kind, title, subtitle, body, status, category, meta)
    VALUES (${bot.id}, 'Нийтлэл', ${title}, ${subtitle}, ${body}, 'pending', ${category}, ${JSON.stringify(meta)}::jsonb)
    RETURNING id`;
  // Автомат тул мэдэгдэл явуулахгүй: редакц хянах дарааллаас (Админ > Контент) хардаг.
  return Response.json({ id: p.id, url: `/post/${p.id}` }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

// «Дэлхий хаана»: олон улсын байгууллагын албан бус хаягаар мэдээний товчлол редакц руу илгээнэ.
// Бот хаяг байхгүй: бичээч нь редакцыг удирддаг супер админ (зөвхөн редакцад харагдана), мэдээ байгууллагын нэрээр (posts.club_id) харагдана.
// Редакц хянаж нийтэлнэ.
async function worldPost(d) {
  const [org] = await sql`
    SELECT c.id, c.name, (SELECT id FROM users WHERE role = 'superadmin' AND NOT is_bot ORDER BY id LIMIT 1) AS author_id
    FROM clubs c WHERE c.id = ${Number(d.org_id) || 0} AND c.kind = 'org' AND c.world AND c.status = 'active'`;
  if (!org) return fail("«Дэлхий хаана» байгууллага олдсонгүй", 404);
  if (!org.author_id) return fail("Супер админ олдсонгүй", 500);
  const title = String(d.title || "").trim().slice(0, 200);
  const subtitle = String(d.subtitle || "").trim().slice(0, 250) || null;
  const body = String(d.body || "").trim().slice(0, 40000);
  const category = String(d.category || "");
  if (!title || !body) return fail("Гарчиг болон агуулгаа бөглөнө үү");
  if (!validCategory(category)) return fail("Ангилал буруу байна (дор хаяж салбар хүртэл)");
  const rule = titleRule("Мэдээ", title).error ? titleRule("Мэдээ", title) : bodyRule("Мэдээ", body);
  if (rule.error) return fail(rule.error);
  if (rule.n < WORLD_MIN_WORDS) return fail(`Ботын мэдээ дор хаяж ${WORLD_MIN_WORDS} үгтэй байна. Одоо ${rule.n} үг.`);
  if (WORLD_BAD_LABELS.test(body)) return fail("Текстэд «Сэтгүүлчийн дүгнэлт:», «Эх сурвалж:» шошго бичихгүй. Дүгнэлтийг шошгогүй догол мөрөөр бичиж, эх сурвалжийг sources[]-ээр өгнө.");
  if (WORLD_BAD_CHARS.test(title + (subtitle || "") + body)) return fail("Гарчиг, текстэд хашилт, «», <> тэмдэг хэрэглэхгүй");
  const sources = cleanSources(JSON.stringify(Array.isArray(d.sources) ? d.sources : []));
  const urls = sources.map((s) => s.url).filter(Boolean);
  if (!urls.length) return fail("Эх мэдээний холбоос (url) бүхий эх сурвалж заавал оруулна");
  const [dup] = await sql`
    SELECT id FROM posts WHERE meta->>'world' = 'true' AND status <> 'removed'
      AND (lower(title) = lower(${title}) OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(meta->'sources', '[]'::jsonb)) s WHERE s->>'url' = ANY(${urls})))
    LIMIT 1`;
  if (dup) return fail(`Энэ мэдээг аль хэдийн илгээсэн байна (#${dup.id})`, 409);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM posts WHERE club_id = ${org.id} AND meta->>'world' = 'true' AND created_at > now() - interval '24 hours'`;
  if (n >= WORLD_DAILY) return fail(`Нэг байгууллагаас өдөрт ${WORLD_DAILY}-өөс илүү мэдээ илгээхгүй`, 429);
  // Хянагдаагүй дараалал дүүрсэн бол шинэ мэдээ авахгүй (давхар ажилласан бот хэтрүүлэхгүй)
  const [{ q }] = await sql`SELECT COUNT(*)::int AS q FROM posts WHERE meta->>'world' = 'true' AND status = 'pending'`;
  if (q >= WORLD_QUEUE) return fail(`Хянагдаагүй мэдээ ${WORLD_QUEUE} болсон тул шинэ мэдээ хүлээж авахгүй`, 409);
  if (d.infographic != null) {
    const bad = cleanInfographic(d.infographic).error;
    if (bad) return fail(bad);
  }
  // Мэдээ бүр зурагтай: 1-3 санал, эхнийх нь ковер. Эх сурвалж (зохиогч, лиценз) нь ковер зургийн эх сурвалж болно.
  // Инфографик (заавал биш) нь сүүлийн санал болж нэмэгдэнэ.
  const { options, error } = await storeImageOptions(org.author_id, imageList(d));
  if (d.infographic != null) {
    const ig = await storeInfographic(org.author_id, d.infographic);
    if (ig.option) options.push(ig.option);
  }
  if (!options.length) return fail(error, 422);
  const got = options[0];
  // bot_original: ботын анхны хувилбар. Редакцын засвартай харьцуулж бот суралцана (GET world_feedback)
  const meta = { sources, cover: { source: got.source, url: got.url }, image_options: options, via: "bot_api", world: true, bot_original: { title, subtitle, body } };
  const [p] = await sql`
    INSERT INTO posts (author_id, kind, title, subtitle, body, status, image_id, category, club_id, meta)
    VALUES (${org.author_id}, 'Мэдээ', ${title}, ${subtitle}, ${body}, 'pending', ${got.id}, ${category}, ${org.id}, ${JSON.stringify(meta)}::jsonb)
    RETURNING id`;
  // Автомат тул редакцад мэдэгдэл явуулахгүй: хянах дарааллаас (Админ > Контент) хардаг.
  return Response.json({ id: p.id, url: `/post/${p.id}` }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

const imageList = (d) => (Array.isArray(d.images) ? d.images : d.image ? [d.image] : []);

// Хянуулж буй «Дэлхий хаана» мэдээ: зургийн саналыг солих, инфографик нэмэх эсвэл устгах (редакц нийтлэхээс өмнө)
async function worldImage(d) {
  const [p] = await sql`SELECT id, author_id, image_id, meta FROM posts WHERE id = ${Number(d.post_id) || 0} AND meta->>'world' = 'true' AND status IN ('pending', 'rejected', 'ready')`;
  if (!p) return fail("Хянуулж буй «Дэлхий хаана» мэдээ олдсонгүй", 404);
  if (d.infographic != null && !imageList(d).length) {
    // Зөвхөн инфографик: одоогийн зургийн саналуудыг хэвээр үлдээж, хуучин инфографикийг шинээр солино. Ковер өөрчлөгдөхгүй.
    const ig = await storeInfographic(p.author_id, d.infographic);
    if (ig.error) return fail(ig.error);
    const opts = (Array.isArray(p.meta?.image_options) ? p.meta.image_options : []).filter((o) => !o.info || o.id === p.image_id);
    opts.push(ig.option);
    await sql`UPDATE posts SET meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('image_options', ${JSON.stringify(opts)}::jsonb) WHERE id = ${p.id}`;
    return Response.json({ id: p.id, infographic_id: ig.option.id, options: opts.length }, { headers: { "Cache-Control": "no-store" } });
  }
  if (d.delete === true) {
    await sql`UPDATE posts SET status = 'removed', reviewed_at = now() WHERE id = ${p.id}`;
    return Response.json({ id: p.id, removed: true }, { headers: { "Cache-Control": "no-store" } });
  }
  const { options, error } = await storeImageOptions(p.author_id, imageList(d));
  if (d.infographic != null) {
    const ig = await storeInfographic(p.author_id, d.infographic);
    if (ig.option) options.push(ig.option);
  }
  if (!options.length) return fail(error, 422);
  await sql`UPDATE posts SET image_id = ${options[0].id},
            meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('cover', ${JSON.stringify({ source: options[0].source, url: options[0].url })}::jsonb,
                                                                     'image_options', ${JSON.stringify(options)}::jsonb)
            WHERE id = ${p.id}`;
  return Response.json({ id: p.id, image_id: options[0].id, options: options.length }, { headers: { "Cache-Control": "no-store" } });
}

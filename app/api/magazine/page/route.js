import { getUser, isSuperAdmin, realUser, displayName } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { canSeeMagazine, visibleStatuses, hasIssueAccess, freePages, readPage } from "@/lib/magazine";
import { stampPage, blurPage } from "@/lib/magazine-stamp";
import sharp from "sharp";
import { SITE_DOMAIN } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Нүүр, ар хавтасны жижигрүүлсэн WEBP (&w=). Хавтас нийтэд нээлттэй тул хэрэглэгчээс үл хамааран CDN-д кэшлэнэ.
// Нийтлэгдсэн/удахгүй гарах дугаарынх л; &v= нь дугаар шинэчлэгдсэн хугацаа (кэшийг шинэчилнэ).
const THUMB_W = [160, 360, 640];
const thumbs = new Map();
async function thumb(issueId, page, w) {
  const key = `${issueId}:${page}:${w}`;
  const hit = thumbs.get(key);
  if (hit && Date.now() - hit.t < 3600000) return hit.buf;
  const [issue] = await sql`SELECT pages FROM magazine_issues WHERE id = ${issueId} AND status IN ('published', 'soon')`;
  if (!issue || !(page === 1 || page === issue.pages)) return null;
  const r = await readPage(issueId, page).catch(() => null);
  if (!r) return null;
  const src = Buffer.isBuffer(r.body) ? r.body : Buffer.from(await new Response(r.body).arrayBuffer());
  const buf = await sharp(src).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  if (thumbs.size > 200) thumbs.clear();
  thumbs.set(key, { t: Date.now(), buf });
  return buf;
}

const no = (msg, status) => new Response(msg, { status, headers: { "Cache-Control": "no-store" } });

// Сэтгүүлийн нэг хуудасны зураг. Эхний үнэгүй хуудсууд, арын хавтас (сүүлийн хуудас)-аас бусдыг зөвхөн худалдаж авсан хүн (эсвэл редакц) үзнэ.
// Нүүр, ар хавтаснаас бусад хуудсанд уншигчийн нэртэй усан тэмдэг зурагт нь шингэнэ (зочинд sciencespark.mn).
// &l=1: түгжээтэй хуудасны бүдгэрүүлсэн жижиг хувилбар (хүн бүр үзнэ). Тод зургийг эрхгүй хүнд хэзээ ч өгөхгүй.
// Зургийг шинэ цонхонд шууд нээж хадгалахаас сэргийлж, зөвхөн хуудсан доторх <img>-ээр ачаалахыг зөвшөөрнө.
export async function GET(req) {
  const u = new URL(req.url);
  const issueId = Number(u.searchParams.get("i"));
  const page = Number(u.searchParams.get("p"));
  if (!Number.isInteger(issueId) || !Number.isInteger(page) || issueId <= 0 || page <= 0) return no("Олдсонгүй", 404);
  const w = Number(u.searchParams.get("w"));
  if (THUMB_W.includes(w)) {
    await ensureSchema();
    const buf = await thumb(issueId, page, w).catch((e) => (console.error("magazine thumb failed", issueId, page, e), null));
    if (!buf) return no("Олдсонгүй", 404);
    return new Response(buf, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    });
  }
  if (req.headers.get("sec-fetch-dest") === "document") return no("Сэтгүүлийг сайт дээрээс уншина уу", 403);
  const user = await getUser();
  if (!canSeeMagazine(user)) return no("Олдсонгүй", 404);
  await ensureSchema();
  const [issue] = await sql`
    SELECT i.id, i.number, i.price_mnt, i.preview_pages, i.pages, un.user_id IS NOT NULL AS unlocked
    FROM magazine_issues i
    LEFT JOIN magazine_unlocks un ON un.issue_id = i.id AND un.user_id = ${user?.id || 0}
    WHERE i.id = ${issueId} AND i.status = ANY(${isSuperAdmin(user?.operator || user) ? ["published", "soon", "draft", "archived"] : visibleStatuses(user)})`;
  if (!issue || page > Math.max(issue.pages, 1)) return no("Олдсонгүй", 404);
  const cover = page === 1 || page === issue.pages;
  const blur = u.searchParams.get("l") === "1" && !cover;
  const open = cover || page <= freePages(issue) || hasIssueAccess(user, issue, issue.unlocked);
  if (!open && !blur) return no("Энэ хуудсыг унших эрх алга", 403);
  let r = await readPage(issueId, page).catch((e) => (console.error("magazine page read failed", issueId, page, e), null));
  if (!r) return no("Хуудас ачаалж чадсангүй", 404);
  if (!cover) {
    const me = realUser(user);
    const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).replaceAll("-", ".");
    try {
      const out = blur
        ? await blurPage(r.body)
        : await stampPage(r.body, { name: me ? `${displayName(me)} #${me.id}` : SITE_DOMAIN, issue: issue.number, date: day });
      r = { body: out.body, mime: out.mime || r.mime };
    } catch (e) {
      console.error("magazine page stamp failed", issueId, page, e);
      // Бүдгэрүүлж чадаагүй бол тод зургийг өгөхгүй
      if (!open) return no("Хуудас ачаалж чадсангүй", 500);
      if (blur) return no("Хуудас ачаалж чадсангүй", 500);
      r = await readPage(issueId, page);
    }
  }
  return new Response(r.body, {
    headers: {
      "Content-Type": r.mime,
      "Cache-Control": "private, max-age=3600",
      "Content-Disposition": "inline",
      // Шинэ цонхонд нээх (document) хүсэлт хөтчийн кэшээс зураг авахгүй
      Vary: "Sec-Fetch-Dest, Cookie",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}

// Уншигч хаана хүртэл уншсаныг хадгална (дараа нь тэр хуудаснаас үргэлжлүүлнэ). Урьдчилж ачаалсан хуудсыг тооцохгүй.
export async function POST(req) {
  const user = await getUser();
  if (!user) return no("", 401);
  const b = await req.json().catch(() => ({}));
  const issueId = Number(b.i);
  const page = Number(b.p);
  if (!Number.isInteger(issueId) || !Number.isInteger(page) || page < 1) return no("", 400);
  await ensureSchema();
  await sql`UPDATE magazine_unlocks u SET last_page = LEAST(${page}, i.pages) FROM magazine_issues i
            WHERE i.id = u.issue_id AND u.user_id = ${user.id} AND u.issue_id = ${issueId}`.catch(() => {});
  return new Response(null, { status: 204 });
}

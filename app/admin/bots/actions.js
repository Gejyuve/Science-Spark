"use server";

import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, isSuperAdmin, isStaff, realUser, BOT_COOKIE } from "@/lib/auth";
import { ownImage, coverCrop } from "@/lib/images";
import { audit } from "@/lib/admin";
import { validCategory } from "@/lib/tree";
import { cleanSources, bodyRule, titleRule } from "@/lib/md";
import { recordRevision } from "@/lib/revisions";
import { notifyClubFollowers } from "@/lib/notify";
import { fromUbInput } from "@/lib/world-shared";
import { SITE_NAME } from "@/lib/brand";

const COOKIE_OPTS = { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", httpOnly: true, secure: true };

async function superOnly() {
  const me = realUser(await getUser());
  if (!isSuperAdmin(me)) redirect("/");
  await ensureSchema();
  return me;
}

// Шинэ бот: шинэ хэрэглэгч бүртгүүлсэнтэй адил хоосон хаяг үүсч, супер админ шууд түүгээр профайлаа бөглөнө.
// Имэйлгүй, ашиглах боломжгүй нууц үгтэй тул хэн ч нэвтэрч чадахгүй.
export async function createBot() {
  const me = await superOnly();
  const [b] = await sql`
    INSERT INTO users (email, password_hash, initial, first_name, is_bot, bot_by)
    VALUES (NULL, ${"bot:" + crypto.randomBytes(24).toString("hex")}, '', '', true, ${me.id})
    RETURNING id`;
  (await cookies()).set(BOT_COOKIE, String(b.id), COOKIE_OPTS);
  revalidatePath("/", "layout");
  redirect("/profile/edit");
}

// Бот руу шилжих (to = ботын id) эсвэл өөрийн хаяг руу буцах (to хоосон)
export async function switchBot(fd) {
  await superOnly();
  const to = Number(fd.get("to"));
  const jar = await cookies();
  const [b] = Number.isInteger(to) && to > 0 ? await sql`SELECT id FROM users WHERE id = ${to} AND is_bot` : [];
  if (b) jar.set(BOT_COOKIE, String(b.id), COOKIE_OPTS);
  else jar.delete(BOT_COOKIE);
  jar.delete("ss-as");
  revalidatePath("/", "layout");
  const next = String(fd.get("next") || "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : b ? "/" : "/admin/bots");
}

// «Дэлхий хаана»: олон улсын байгууллагын (NASA, CERN г.м) албан бус мэдээний хаяг.
// Байгууллагын профайл (clubs.world) үүснэ. Бот хаяг, хүн админгүй (leader_id NULL): мэдээг Bot API илгээнэ.
// Дараа нь супер админ өөрөө (бот руу шилжилгүй) лого, ковер, танилцуулгаа бөглөнө.
export async function createWorldOrg(fd) {
  await superOnly();
  const name = String(fd.get("name") || "").trim().replace(/\s+/g, " ").slice(0, 80);
  let website = String(fd.get("website") || "").trim().slice(0, 300);
  if (website && !/^https?:\/\//i.test(website)) website = "https://" + website;
  if (website && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(website)) redirect("/admin/bots?error=" + encodeURIComponent("Вэбсайтын хаяг буруу байна"));
  if (name.length < 2) redirect("/admin/bots?error=" + encodeURIComponent("Байгууллагын нэрээ бичнэ үү"));
  const [taken] = await sql`SELECT id FROM clubs WHERE lower(name) = lower(${name})`;
  if (taken) redirect("/admin/bots?error=" + encodeURIComponent("Ийм нэртэй клуб, байгууллага бүртгэлтэй байна"));
  const about = `Тус байгууллагын нээлттэй мэдээг ${SITE_NAME} редакц монгол хэлээр товчлон хүргэдэг албан бус хаяг. Энэ нь байгууллагын албан ёсны хаяг биш.`;
  const [c] = await sql`
    INSERT INTO clubs (kind, name, about, website, field, leader_id, world)
    VALUES ('org', ${name}, ${about}, ${website || null}, 'Шинжлэх ухааны сэтгүүл зүй', NULL, true)
    RETURNING id`;
  revalidatePath("/", "layout");
  redirect(`/org/${c.id}/edit`);
}

// «Дэлхий хаана» мэдээ хянах (редакц): засвар хадгалах, хянаж дуусгах (decision=ready -> «Бэлэн»),
// бэлэн мэдээг цаг товлох (schedule), товлолт цуцлах (unschedule), одоо нийтлэх (approve), буцаах (reject).
// «Хадгалах» төлөвийг өөрчлөхгүй; нийтлэгдсэн мэдээний засвар түүхэнд үлдэнэ.
export async function saveWorldNews(formData) {
  const acting = await getUser();
  const me = realUser(acting);
  if (!isStaff(me)) redirect("/");
  await ensureSchema();
  const id = Number(formData.get("post_id"));
  const back = `/world/news/${Number.isInteger(id) ? id : 0}/edit`;
  const fail = (m) => redirect(`${back}?error=${encodeURIComponent(m)}`);
  const [p] = await sql`SELECT * FROM posts WHERE id = ${Number.isInteger(id) ? id : 0} AND meta->>'world' = 'true' AND status <> 'removed'`;
  if (!p) redirect("/admin/bots?error=" + encodeURIComponent("Мэдээ олдсонгүй"));
  const pick = Number(formData.get("pick"));
  if (pick) {
    // Ботын санал болгосон зургуудаас ковер сонгох
    const o = (Array.isArray(p.meta?.image_options) ? p.meta.image_options : []).find((x) => x.id === pick);
    if (!o) fail("Зураг олдсонгүй");
    await sql`UPDATE posts SET image_id = ${o.id},
              meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('cover', ${JSON.stringify({ source: o.source, url: o.url || null })}::jsonb)
              WHERE id = ${p.id}`;
    revalidatePath("/admin/bots");
    redirect(`${back}?ok=${encodeURIComponent("Ковер солигдлоо")}`);
  }
  const decision = String(formData.get("decision") || "");
  const note = String(formData.get("note") || "").trim().slice(0, 1000) || null;
  let when = null;
  if (decision === "schedule") {
    // Улаанбаатарын цагаар; хамгийн багадаа 2 минутын дараа, 60 хоногоос хэтрэхгүй
    when = fromUbInput(formData.get("publish_at"));
    if (!when) fail("Нийтлэх огноо, цагаа сонгоно уу");
    if (when.getTime() < Date.now() + 60000) fail("Нийтлэх цаг одооноос хойш байна");
    if (when.getTime() > Date.now() + 60 * 86400000) fail("60 хоногоос хол цаг товлох боломжгүй");
    if (p.status !== "ready") fail("Эхлээд мэдээгээ хянаж «Бэлэн» болгоно уу");
  }
  if (decision === "unschedule") {
    await sql`UPDATE posts SET meta = meta - 'publish_at' WHERE id = ${p.id} AND status = 'ready'`;
    await audit({ actorId: me.id, category: "content", action: "«Дэлхий хаана» мэдээний товлолт цуцалсан", targetType: "post", targetId: p.id, targetLabel: p.title });
    revalidatePath("/admin/bots");
    redirect("/admin/bots?wn=ready&ok=" + encodeURIComponent("Товлолт цуцлагдлаа") + "#news");
  }
  if (decision === "delete") {
    // Устгах: сайтаас хасна (status removed). Бүрмөсөн устгах нь Контент хэсгээс супер админд
    await sql`UPDATE posts SET status = 'removed', reviewer_id = ${me.id}, reviewed_at = now() WHERE id = ${p.id} AND status <> 'removed'`;
    await audit({ actorId: me.id, category: "content", action: "«Дэлхий хаана» мэдээ устгасан", targetType: "post", targetId: p.id, targetLabel: p.title });
    revalidatePath("/admin/bots");
    revalidatePath(`/post/${p.id}`);
    revalidatePath("/world");
    revalidatePath("/");
    revalidatePath("/review", "layout");
    redirect("/admin/bots?ok=" + encodeURIComponent("Устгалаа") + "#news");
  }
  if (decision === "reject") {
    // Буцаах: засварыг хадгалахгүй, зөвхөн шалтгаантайгаар буцаана
    if (!note) fail("Буцаахдаа шалтгаанаа бичнэ үү");
    const d = await sql`UPDATE posts SET status = 'rejected', reviewer_id = ${me.id}, reviewed_at = now(), review_note = ${note}, meta = meta - 'publish_at'
                        WHERE id = ${p.id} AND status IN ('pending', 'ready') RETURNING id`;
    if (d.length) await audit({ actorId: me.id, category: "content", action: `Мэдээ буцаасан («Дэлхий хаана», ${note})`, targetType: "post", targetId: p.id, targetLabel: p.title });
    revalidatePath("/admin/bots");
    revalidatePath("/review", "layout");
    redirect("/admin/bots?ok=" + encodeURIComponent("Буцаалаа") + "#news");
  }
  const t = (k, n) => String(formData.get(k) || "").trim().replace(/\s+/g, " ").slice(0, n);
  const title = String(formData.get("title") || "").trim().slice(0, 200);
  const subtitle = String(formData.get("subtitle") || "").trim().slice(0, 250) || null;
  const body = String(formData.get("body") || "").trim().slice(0, 40000);
  const category = String(formData.get("category") || "");
  if (!title || !body) fail("Гарчиг, агуулгаа бичнэ үү");
  if (!validCategory(category)) fail("Ангиллаа (дор хаяж салбар хүртэл) сонгоно уу");
  const rule = titleRule("Мэдээ", title).error ? titleRule("Мэдээ", title) : bodyRule("Мэдээ", body);
  if (rule.error) fail(rule.error);
  const sources = cleanSources(formData.get("sources"));
  if (!sources.some((s) => s.url)) fail("Эх мэдээний холбоос бүхий эх сурвалж заавал байна");
  const raw = Number(formData.get("image"));
  const imageId = (await ownImage(me.id, raw)) ?? (acting?.id !== me.id ? await ownImage(acting.id, raw) : null) ?? (raw === p.image_id ? p.image_id : null);
  const source = t("cover_source", 150), url = t("cover_url", 300);
  if (!imageId || !source) fail("Зураг болон түүний эх сурвалжийг заавал оруулна уу");
  const meta = { sources, cover: { source, url: /^https?:\/\/\S+$/i.test(url) ? url : null, ...coverCrop(formData, imageId) } };
  const changed = title !== p.title || (subtitle || null) !== (p.subtitle || null) || body !== p.body;
  if (changed && p.status === "published") {
    await recordRevision(p, { editorId: me.id, role: "editor", note: t("edit_note", 300) || null, title, subtitle, body });
  }
  await sql`UPDATE posts SET title = ${title}, subtitle = ${subtitle}, body = ${body}, category = ${category}, image_id = ${imageId},
            meta = COALESCE(meta, '{}'::jsonb) || ${JSON.stringify(meta)}::jsonb WHERE id = ${p.id}`;
  let ok = "Мэдээ хадгалагдлаа", tab = p.status === "ready" ? "ready" : "";
  if (decision === "ready" && ["pending", "rejected"].includes(p.status)) {
    // Хянаж дууссан: «Бэлэн» хэсэг рүү шилжинэ, тэндээс нийтлэх цагийг товлоно
    const d = await sql`UPDATE posts SET status = 'ready', reviewer_id = ${me.id}, reviewed_at = now(), review_note = ${note}
                        WHERE id = ${p.id} AND status IN ('pending', 'rejected') RETURNING id`;
    if (d.length) await audit({ actorId: me.id, category: "content", action: "«Дэлхий хаана» мэдээг хянаж бэлэн болгосон", targetType: "post", targetId: p.id, targetLabel: title });
    ok = "Хянаж дууслаа. Мэдээ «Бэлэн» хэсэгт орлоо";
    tab = "";
  } else if (decision === "schedule") {
    await sql`UPDATE posts SET meta = meta || jsonb_build_object('publish_at', ${when.toISOString()}::text) WHERE id = ${p.id} AND status = 'ready'`;
    await audit({ actorId: me.id, category: "content", action: `«Дэлхий хаана» мэдээ нийтлэх цаг товлосон (${when.toISOString()})`, targetType: "post", targetId: p.id, targetLabel: title });
    ok = "Нийтлэх цаг товлогдлоо";
    tab = "ready";
  } else if (decision === "approve" && p.status !== "published") {
    // Одоо нийтлэх: бичээч нь техникийн (супер админ) тул оч өгөхгүй; байгууллагын дагагчдад мэдэгдэнэ
    const d = await sql`UPDATE posts SET status = 'published', reviewer_id = COALESCE(reviewer_id, ${me.id}), reviewed_at = COALESCE(reviewed_at, now()),
                        review_note = COALESCE(${note}, review_note), created_at = now(), meta = meta - 'publish_at'
                        WHERE id = ${p.id} AND status IN ('pending', 'rejected', 'ready') RETURNING id`;
    if (d.length) {
      await audit({ actorId: me.id, category: "content", action: "Мэдээ нийтэлсэн («Дэлхий хаана»)", targetType: "post", targetId: p.id, targetLabel: title });
      if (p.club_id) await notifyClubFollowers({ clubId: p.club_id, kind: "world_post", postId: p.id });
    }
    ok = "Нийтлэгдлээ";
    tab = "ready";
  } else {
    await audit({ actorId: me.id, category: "content", action: "«Дэлхий хаана» мэдээ засварласан", targetType: "post", targetId: p.id, targetLabel: title });
  }
  revalidatePath("/admin/bots");
  revalidatePath(`/post/${p.id}`);
  revalidatePath("/world");
  revalidatePath("/");
  revalidatePath("/review", "layout");
  redirect(`/admin/bots?${tab ? `wn=${tab}&` : ""}ok=` + encodeURIComponent(ok) + "#news");
}

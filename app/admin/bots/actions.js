"use server";

import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, isSuperAdmin, isStaff, realUser, BOT_COOKIE } from "@/lib/auth";
import { ownImage } from "@/lib/images";
import { audit } from "@/lib/admin";
import { validCategory } from "@/lib/tree";
import { cleanSources, bodyRule } from "@/lib/md";
import { recordRevision } from "@/lib/revisions";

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
  const about = "Тус байгууллагын нээлттэй мэдээг Science Spark редакц монгол хэлээр товчлон хүргэдэг албан бус хаяг. Энэ нь байгууллагын албан ёсны хаяг биш.";
  const [c] = await sql`
    INSERT INTO clubs (kind, name, about, website, field, leader_id, world)
    VALUES ('org', ${name}, ${about}, ${website || null}, 'Шинжлэх ухааны сэтгүүл зүй', NULL, true)
    RETURNING id`;
  revalidatePath("/", "layout");
  redirect(`/org/${c.id}/edit`);
}

// «Дэлхий хаана» мэдээний зураг нэмэх, солих (редакц: админ, супер админ)
export async function setWorldImage(formData) {
  const acting = await getUser();
  const me = realUser(acting);
  if (!isStaff(me)) redirect("/");
  await ensureSchema();
  const back = "/admin/bots" + (formData.get("tab") ? `?wn=${encodeURIComponent(String(formData.get("tab")))}` : "");
  const go = (k, m) => redirect(`${back}${back.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}#news`);
  const id = Number(formData.get("post_id"));
  const [p] = await sql`SELECT id, image_id, title FROM posts WHERE id = ${Number.isInteger(id) ? id : 0} AND meta->>'world' = 'true' AND status <> 'removed'`;
  if (!p) go("error", "Мэдээ олдсонгүй");
  const raw = Number(formData.get("image"));
  const imageId = (await ownImage(me.id, raw)) ?? (acting?.id !== me.id ? await ownImage(acting.id, raw) : null) ?? (raw === p.image_id ? p.image_id : null);
  const source = String(formData.get("cover_source") || "").trim().replace(/\s+/g, " ").slice(0, 150);
  if (!imageId) go("error", "Зураг сонгоно уу");
  if (!source) go("error", "Зургийн эх сурвалжийг бичнэ үү");
  await sql`UPDATE posts SET image_id = ${imageId},
            meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('cover', jsonb_build_object('source', ${source}::text, 'url', COALESCE(meta->'cover'->'url', 'null'::jsonb)))
            WHERE id = ${p.id}`;
  await audit({ actorId: me.id, category: "content", action: "«Дэлхий хаана» мэдээний зураг", targetType: "post", targetId: p.id, targetLabel: p.title });
  revalidatePath("/admin/bots");
  revalidatePath(`/post/${p.id}`);
  go("ok", "Зураг хадгалагдлаа");
}

// «Дэлхий хаана» мэдээг бүтнээр нь засах (редакц). Төлөв өөрчлөгдөхгүй; нийтлэгдсэн бол засварын түүхэнд үлдэнэ.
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
  const t = (k, n) => String(formData.get(k) || "").trim().replace(/\s+/g, " ").slice(0, n);
  const title = String(formData.get("title") || "").trim().slice(0, 200);
  const subtitle = String(formData.get("subtitle") || "").trim().slice(0, 250) || null;
  const body = String(formData.get("body") || "").trim().slice(0, 40000);
  const category = String(formData.get("category") || "");
  if (!title || !body) fail("Гарчиг, агуулгаа бичнэ үү");
  if (!validCategory(category)) fail("Ангиллаа (дор хаяж салбар хүртэл) сонгоно уу");
  const rule = bodyRule("Мэдээ", body);
  if (rule.error) fail(rule.error);
  const sources = cleanSources(formData.get("sources"));
  if (!sources.some((s) => s.url)) fail("Эх мэдээний холбоос бүхий эх сурвалж заавал байна");
  const raw = Number(formData.get("image"));
  const imageId = (await ownImage(me.id, raw)) ?? (acting?.id !== me.id ? await ownImage(acting.id, raw) : null) ?? (raw === p.image_id ? p.image_id : null);
  const source = t("cover_source", 150), url = t("cover_url", 300);
  if (!imageId || !source) fail("Зураг болон түүний эх сурвалжийг заавал оруулна уу");
  const meta = { sources, cover: { source, url: /^https?:\/\/\S+$/i.test(url) ? url : null } };
  const changed = title !== p.title || (subtitle || null) !== (p.subtitle || null) || body !== p.body;
  if (changed && p.status === "published") {
    await recordRevision(p, { editorId: me.id, role: "editor", note: t("edit_note", 300) || null, title, subtitle, body });
  }
  await sql`UPDATE posts SET title = ${title}, subtitle = ${subtitle}, body = ${body}, category = ${category}, image_id = ${imageId},
            meta = COALESCE(meta, '{}'::jsonb) || ${JSON.stringify(meta)}::jsonb WHERE id = ${p.id}`;
  await audit({ actorId: me.id, category: "content", action: "«Дэлхий хаана» мэдээ засварласан", targetType: "post", targetId: p.id, targetLabel: title });
  revalidatePath("/admin/bots");
  revalidatePath(`/post/${p.id}`);
  revalidatePath("/world");
  redirect("/admin/bots?ok=" + encodeURIComponent("Мэдээ хадгалагдлаа") + "#news");
}

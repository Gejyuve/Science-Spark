"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, isStaff, isAdmin, needsName, canWrite } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { validLocal, toMin, spanText, nowLocal } from "@/lib/events";
import { audit } from "@/lib/admin";
import { SPARK_GET_WRITING, SPARK_GET_OTHER, WRITING_KINDS, APPROVE_REWARD, writeLevel } from "@/lib/levels";
import { sparkWeight, dailyLimit, givenToday, rewardFirstSpark } from "@/lib/spark";
import { ownImage, coverCrop } from "@/lib/images";
import { validCategory } from "@/lib/tree";
import { cleanSources, bodyRule, titleRule } from "@/lib/md";
import { walletBalance, fmtMnt } from "@/lib/money";
import { BOUNTY_MIN, BOUNTY_MAX, REFUND_AFTER_ANSWERS, lockBounty, payBounty, refundStatement } from "@/lib/bounty";
import { KINDS, QUICK_KINDS, INSTANT_KINDS, EVENT_TYPES, EVENT_FORMATS, latinShare, LATIN_LIMIT, LATIN_MSG, EVENT_BODY_MIN, ANNOUNCE_TYPES } from "@/lib/format";
import { leaderClub, leaderOrg, CLUB_KINDS, TASK_KIND, LEADER_WAIT, LEADER_NO } from "@/lib/tasks";
import { recordRevision, addCredit } from "@/lib/revisions";
import { ACT_KEY, ACT_REWARD, checkPostLimit, grantPostReward, undoPostReward, grantAnswerReward, undoAnswerReward } from "@/lib/limits";
import { celebrate, firstReward, hadFirst, FIRST_KEYS, FIRST_REWARD } from "@/lib/celebrate";

// Нийтлэл, мэдээний нэмэлт мэдээлэл: эх сурвалжууд, ковер зургийн эх сурвалж
function articleMeta(fd, imageId) {
  const t = (k, n) => String(fd.get(k) || "").trim().replace(/\s+/g, " ").slice(0, n);
  const url = t("cover_url", 300);
  const source = t("cover_source", 150);
  return {
    sources: cleanSources(fd.get("sources")),
    cover: source ? { source, url: /^https?:\/\/\S+$/i.test(url) ? url : null, ...coverCrop(fd, imageId) } : null,
  };
}

export async function createPost(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.restricted_at) redirect(`/?error=${encodeURIComponent("Таны эрх хязгаарлагдсан байна")}`);
  if (needsName(user)) redirect("/profile/edit");
  const kind = KINDS.includes(formData.get("kind")) ? formData.get("kind") : "Нийтлэл";
  const title = String(formData.get("title") || "").trim().slice(0, 200);
  const body = String(formData.get("body") || "").trim().slice(0, 40000);
  const subtitle = String(formData.get("subtitle") || "").trim().slice(0, 250) || null;
  const category = String(formData.get("category") || "");
  if (!canWrite(user, kind)) redirect(`/write?error=${encodeURIComponent(`${kind} бичих эрх Түвшин ${writeLevel(kind)}-д хүрэхэд нээгдэнэ`)}`);
  if (!title || !body) {
    redirect(`/write?error=${encodeURIComponent("Гарчиг болон агуулгаа бөглөнө үү")}`);
  }
  if (!validCategory(category)) redirect(`/write?error=${encodeURIComponent("Ангиллаа (дор хаяж салбар хүртэл) сонгоно уу")}`);
  const rule = titleRule(kind, title).error ? titleRule(kind, title) : bodyRule(kind, body);
  if (rule.error) redirect(`/write?error=${encodeURIComponent(rule.error)}`);
  if (!formData.get("image") || !String(formData.get("cover_source") || "").trim()) redirect(`/write?error=${encodeURIComponent("Ковер зураг болон түүний эх сурвалжийг заавал оруулна уу")}`);
  await ensureSchema();
  const imageId = await ownImage(user.id, formData.get("image"));
  // Хэн бичсэн ч (хянагч, админ, супер админ ч) өөр хянагч батлах хүртэл нийтлэгдэхгүй.
  const rows = await sql`
    INSERT INTO posts (author_id, kind, title, subtitle, body, status, image_id, category, meta)
    VALUES (${user.id}, ${kind}, ${title}, ${subtitle}, ${body}, 'draft', ${imageId}, ${category}, ${JSON.stringify(articleMeta(formData, imageId))}::jsonb)
    RETURNING id`;
  revalidatePath("/");
  redirect(`/post/${rows[0].id}/preview`);
}

export async function addComment(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.restricted_at) redirect(`/?error=${encodeURIComponent("Таны эрх хязгаарлагдсан байна")}`);
  if (needsName(user)) redirect("/profile/edit");
  const postId = Number(formData.get("post_id"));
  const body = String(formData.get("body") || "").trim().slice(0, 2000);
  if (!Number.isInteger(postId) || !body) return;
  await ensureSchema();
  const ok = await sql`SELECT author_id, kind FROM posts WHERE id = ${postId} AND status IN ('published', 'discussion')`;
  if (!ok.length) return;
  // Редакцын хяналтгүй орох тул өдрийн хязгаартай
  await checkPostLimit(user, "comment");
  // Хариулт: эцэг сэтгэгдэл мөн нийтлэлд байх ёстой. 3-аас гүн бол 2-р түвшинд залгана.
  let parent = Number(formData.get("parent_id")) || null;
  let parentAuthor = null;
  if (parent) {
    const [pc] = await sql`SELECT c.id, c.author_id, c.parent_id, pp.parent_id AS grand
                           FROM comments c LEFT JOIN comments pp ON pp.id = c.parent_id
                           WHERE c.id = ${parent} AND c.post_id = ${postId}`;
    if (!pc) parent = null;
    else {
      parentAuthor = pc.author_id;
      if (pc.parent_id && pc.grand) parent = pc.parent_id;
    }
  }
  const [c] = await sql`INSERT INTO comments (post_id, author_id, body, parent_id) VALUES (${postId}, ${user.id}, ${body}, ${parent}) RETURNING id`;
  if (parentAuthor) await notify({ userId: parentAuthor, kind: "reply", actorId: user.id, postId });
  if (ok[0].author_id !== parentAuthor) await notify({ userId: ok[0].author_id, kind: "comment", actorId: user.id, postId });
  // Бусдын асуултад өгсөн анхны хариултад нэг удаа урамшуулал, баярын цонх
  // Бусдын асуултад хариулахад нэг асуултад нэг удаа оч
  if (ok[0].kind === "Асуулт" && !parent && ok[0].author_id !== user.id) {
    const first = await firstReward(user.id, "answer");
    const got = await grantAnswerReward(user.id, postId);
    const earned = [first && [FIRST_KEYS.answer, first], got && ["Асуултад хариулсан", got]].filter(Boolean);
    if (earned.length) await celebrate(user, { kind: "Хариулт", status: "published", href: `/post/${postId}`, earned, later: [["Хариултад тань өгөх оч бүр", SPARK_GET_OTHER]] });
  }
  revalidatePath(`/post/${postId}`);
  revalidatePath("/");
  redirect(`/post/${postId}#c${c.id}`);
  revalidatePath(`/post/${postId}`);
  revalidatePath("/");
}

// Өдрийн очны хязгаар дууссан бол буцаана (хуудас бүр error-г харуулдаггүй тул очны хуудас руу)
async function checkDaily(user) {
  const limit = dailyLimit(user);
  if ((await givenToday(user.id)) >= limit) {
    redirect(`/och?error=${encodeURIComponent(`Өнөөдрийн ${limit} оч дууслаа. Маргааш дахин өгөх боломжтой. Оч цөөн байх тусам илүү үнэ цэнэтэй.`)}#daily`);
  }
}

// Оч өгөх: нэг хүн нэг нийтлэлд нэг л удаа, өөртөө өгөх боломжгүй, өдрийн хязгаартай.
// Оч өгсөн хүнд оноо өгөхгүй (анхны очоос бусад). Зохиогч нийтлэл, мэдээнд +10, бусдад +5 авна; премиум оч 2 дахин.
export async function sparkPost(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.restricted_at) redirect(`/?error=${encodeURIComponent("Таны эрх хязгаарлагдсан байна")}`);
  const postId = Number(formData.get("post_id"));
  if (!Number.isInteger(postId)) return;
  await ensureSchema();
  const post = await sql`SELECT author_id, kind, club_id FROM posts WHERE id = ${postId} AND status IN ('published', 'discussion')`;
  if (!post.length || post[0].author_id === user.id) return;
  // Клубийн даалгаварт өөрийн клубийн гишүүд оч өгөхгүй (клубийн оч өөрөө өсгөхгүй)
  if (post[0].club_id && (await sql`SELECT 1 FROM club_members WHERE club_id = ${post[0].club_id} AND user_id = ${user.id}`).length) return;
  if ((await sql`SELECT 1 FROM sparks WHERE post_id = ${postId} AND user_id = ${user.id}`).length) return;
  await checkDaily(user);
  const w = sparkWeight(user);
  const ins = await sql`
    INSERT INTO sparks (post_id, user_id, weight) VALUES (${postId}, ${user.id}, ${w})
    ON CONFLICT DO NOTHING RETURNING post_id`;
  if (ins.length) {
    const get = (WRITING_KINDS.includes(post[0].kind) || CLUB_KINDS.includes(post[0].kind) ? SPARK_GET_WRITING : SPARK_GET_OTHER) * w;
    // Клубийн даалгаварт ирсэн оч бичсэн хүнд биш, клубт очно
    if (post[0].club_id) await sql`INSERT INTO club_points (club_id, delta, reason) VALUES (${post[0].club_id}, ${get}, ${"spark:post:" + postId + ":from:" + user.id})`;
    else await sql`INSERT INTO points_ledger (user_id, delta, reason)
              VALUES (${post[0].author_id}, ${get}, ${"spark:post:" + postId + ":from:" + user.id})`;
    await rewardFirstSpark(user.id);
    await notify({ userId: post[0].author_id, kind: "spark", actorId: user.id, postId, once: true });
  }
  revalidatePath(`/post/${postId}`);
  revalidatePath("/");
}

export async function updatePost(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const postId = Number(formData.get("post_id"));
  const kind = KINDS.includes(formData.get("kind")) ? formData.get("kind") : "Нийтлэл";
  const title = String(formData.get("title") || "").trim().slice(0, 200);
  const body = String(formData.get("body") || "").trim().slice(0, 40000);
  const subtitle = String(formData.get("subtitle") || "").trim().slice(0, 250) || null;
  const note = String(formData.get("edit_note") || "").trim().slice(0, 300) || null;
  if (!Number.isInteger(postId) || !title || !body) redirect("/");
  const [cur] = await sql`SELECT * FROM posts WHERE id = ${postId}`;
  // Бичээч өөрийнхөө, редакц (админ, супер админ) хэний ч контентыг засна
  const staffEdit = !!cur && cur.author_id !== user.id && isStaff(user);
  if (!cur || (cur.author_id !== user.id && !staffEdit)) redirect("/");
  if (!staffEdit && user.restricted_at) redirect(`/post/${postId}?error=${encodeURIComponent("Таны эрх хязгаарлагдсан байна")}`);
  // Өөр төрөл рүү шилжүүлэхэд тухайн төрлийн түвшин шаардана
  if (cur.kind !== kind && !canWrite(user, kind)) redirect(`/post/${postId}/edit?error=${encodeURIComponent(`${kind} бичих эрх Түвшин ${writeLevel(kind)}-д хүрэхэд нээгдэнэ`)}`);
  const category = String(formData.get("category") || "");
  if (!validCategory(category)) redirect(`/post/${postId}/edit?error=${encodeURIComponent("Ангиллаа (дор хаяж салбар хүртэл) сонгоно уу")}`);
  const rule = titleRule(kind, title).error ? titleRule(kind, title) : bodyRule(kind, body);
  if (rule.error) redirect(`/post/${postId}/edit?error=${encodeURIComponent(rule.error)}`);
  if (!formData.get("image") || !String(formData.get("cover_source") || "").trim()) redirect(`/post/${postId}/edit?error=${encodeURIComponent("Ковер зураг болон түүний эх сурвалжийг заавал оруулна уу")}`);
  await ensureSchema();
  // Редакц бичээчийн ковер зургийг хэвээр үлдээж болно
  const imageId = (await ownImage(user.id, formData.get("image"))) ?? (Number(formData.get("image")) === cur.image_id ? cur.image_id : null);
  const meta = JSON.stringify(articleMeta(formData, imageId));
  // Админ, супер админ өөрийн нийтлэгдсэн нийтлэлээ засахад ч хяналтад буцахгүй, шууд хэрэгжинэ
  const selfDirect = cur.author_id === user.id && isStaff(user) && cur.status === "published";
  if (staffEdit || selfDirect) {
    // Редакцын засвар: нийтлэгдсэн хэвээр, түүхэнд үлдэнэ.
    await sql`UPDATE posts SET kind = ${kind}, title = ${title}, subtitle = ${subtitle}, body = ${body}, image_id = ${imageId}, category = ${category},
              meta = COALESCE(meta, '{}'::jsonb) || ${meta}::jsonb WHERE id = ${postId}`;
    await afterEdit(cur, user, staffEdit, { title, subtitle, body, note });
    redirect(`/post/${postId}?ok=${encodeURIComponent("Засвар хадгалагдлаа")}`);
  }
  // Бичээчийн засвар (нийтлэгдсэн ч) дахин редакцын шалгалтад орно. Нийтлэгдсэн нийтлэлийн засвар түүхэнд үлдэнэ.
  if (cur.status === "published") {
    await recordRevision(cur, { editorId: user.id, role: "author", note, title, subtitle, body, checked: true });
    await audit({ actorId: user.id, category: "content", action: `${cur.kind} засварлаж дахин хяналтад илгээх (бичээч)`, targetType: "post", targetId: cur.id, targetLabel: title });
  }
  await sql`UPDATE posts SET kind = ${kind}, title = ${title}, subtitle = ${subtitle}, body = ${body}, image_id = ${imageId}, category = ${category},
            meta = COALESCE(meta, '{}'::jsonb) || ${meta}::jsonb,
            status = 'draft', reviewer_id = NULL, reviewed_at = NULL, review_note = NULL
            WHERE id = ${postId} AND author_id = ${user.id}`;
  revalidatePath(`/post/${postId}`);
  revalidatePath("/");
  redirect(`/post/${postId}/preview`);
}

// Засварын түүх, оролцогч, мэдэгдэл, аудит
async function afterEdit(cur, user, staffEdit, { title, subtitle, body, note }) {
  await recordRevision(cur, { editorId: user.id, role: staffEdit ? "editor" : "author", note, title, subtitle, body });
  if (staffEdit) {
    await addCredit(cur.id, user.id, "reviewer");
    await notify({ userId: cur.author_id, kind: "edited", actorId: user.id, postId: cur.id, note });
  }
  await audit({ actorId: user.id, category: "content", action: `${cur.kind} засварласан${staffEdit ? " (редакц)" : " (бичээч)"}${note ? ` (${note})` : ""}`, targetType: "post", targetId: cur.id, targetLabel: title || cur.title });
  revalidatePath(`/post/${cur.id}`);
  revalidatePath("/");
  revalidatePath("/admin", "layout");
}

// Асуулт, бодрол, эвент, зарлал, даалгавар, тайлан зэрэг бусад контентыг засах
export async function editContent(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const postId = Number(formData.get("post_id"));
  if (!Number.isInteger(postId)) redirect("/");
  await ensureSchema();
  const [cur] = await sql`SELECT * FROM posts WHERE id = ${postId}`;
  const staffEdit = !!cur && cur.author_id !== user.id && isStaff(user);
  if (!cur || (cur.author_id !== user.id && !staffEdit) || KINDS.includes(cur.kind) || cur.kind === "Үг") redirect("/");
  const fail = (msg) => redirect(`/post/${postId}/edit?error=${encodeURIComponent(msg)}`);
  if (!staffEdit && user.restricted_at) fail("Таны эрх хязгаарлагдсан байна");
  const t = (k, max) => String(formData.get(k) ?? "").trim().slice(0, max);
  const url = (v) => (v && !/^https?:\/\/\S+$/i.test(v) ? fail("Холбоос https:// -ээр эхэлнэ") : v || null);
  const note = t("edit_note", 300) || null;
  const short = (s) => (s.length > 90 ? s.slice(0, 90).replace(/\s+\S*$/, "") + "…" : s);
  const m = { ...(cur.meta || {}) };
  let title = cur.title, body, subtitle = cur.subtitle;
  if (cur.kind === "Асуулт" || cur.kind === "Бодрол") {
    body = t("body", 300);
    if (!body) fail("Агуулгаа бичнэ үү");
    title = short(body.split("\n")[0]);
    if (cur.kind === "Бодрол") m.source = url(t("source", 300));
  } else {
    title = t("title", 200);
    body = t("body", ["Эвент"].includes(cur.kind) ? 1000 : cur.kind === "Зарлал" ? 500 : 40000);
    if (formData.has("subtitle")) subtitle = t("subtitle", 250) || null;
    if (!title || !body) fail("Гарчиг, агуулгаа бичнэ үү");
    if (cur.kind === "Эвент") {
      for (const [k, n] of [["location", 200], ["price", 60], ["capacity", 10], ["register", 500]]) m[k] = t(k, n) || null;
      m.link = url(t("link", 300));
      const s = t("starts_at", 20), e = t("ends_at", 20);
      if (!validLocal(s) || !validLocal(e) || toMin(e) <= toMin(s)) fail("Эхлэх, дуусах огноо цагийг зөв оруулна уу");
      m.starts_at = s;
      m.ends_at = e;
      m.duration = spanText(s, e);
    } else if (cur.kind === "Зарлал") {
      m.valid_until = /^\d{4}-\d{2}-\d{2}$/.test(t("valid_until", 10)) ? t("valid_until", 10) : m.valid_until;
      m.contact = t("contact", 120) || m.contact;
      m.location = t("location", 200) || null;
      m.link = url(t("link", 300));
    }
  }
  if (["Бодрол", "Эвент", "Зарлал"].includes(cur.kind) && latinShare(body) > LATIN_LIMIT) fail(LATIN_MSG);
  // Эвент, зарлалын төрөл, хэлбэр, ковер зураг, хөтөлбөрийн зураг (талбар ирсэн үед л солино)
  let imageId = cur.image_id;
  if (cur.kind === "Эвент" || cur.kind === "Зарлал") {
    const types = cur.kind === "Эвент" ? EVENT_TYPES : ANNOUNCE_TYPES;
    if (types.includes(formData.get("type"))) m.type = formData.get("type");
    if (cur.kind === "Эвент" && EVENT_FORMATS.includes(formData.get("format"))) m.format = formData.get("format");
    const keep = (raw, old) => (old && Number(raw) === Number(old) ? old : null);
    if (formData.has("image")) {
      imageId = (await ownImage(user.id, formData.get("image"))) ?? keep(formData.get("image"), cur.image_id);
      if (!imageId) fail("Ковер зураг оруулна уу");
    }
    if (cur.kind === "Эвент" && formData.has("program")) {
      m.program = (await ownImage(user.id, formData.get("program"))) ?? keep(formData.get("program"), m.program);
    }
  }
  await sql`UPDATE posts SET title = ${title}, subtitle = ${subtitle}, body = ${body}, image_id = ${imageId}, meta = ${JSON.stringify(m)}::jsonb WHERE id = ${postId}`;
  await afterEdit(cur, user, staffEdit, { title, subtitle, body, note });
  // Клубийн удирдагч буцаасан даалгаврыг гишүүн засвал дахин удирдагчийн зөвшөөрөлд очно
  if (!staffEdit && cur.kind === TASK_KIND && cur.status === LEADER_NO) {
    const [back] = await sql`UPDATE posts p SET status = ${LEADER_WAIT}, review_note = NULL FROM clubs c
                             WHERE p.id = ${postId} AND p.status = ${LEADER_NO} AND c.id = p.club_id RETURNING c.leader_id, c.id`;
    if (back?.leader_id) await notify({ userId: back.leader_id, kind: "task_club", actorId: user.id, postId, clubId: back.id });
    redirect(`/post/${postId}?ok=${encodeURIComponent("Засвар хадгалагдаж, клубийн удирдагч руу дахин илгээгдлээ")}`);
  }
  redirect(`/post/${postId}?ok=${encodeURIComponent("Засвар хадгалагдлаа")}`);
}

// Урьдчилж харсны дараа редакц руу илгээх (Figma 454:272)
export async function submitDraft(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const postId = Number(formData.get("post_id"));
  if (!Number.isInteger(postId)) redirect("/");
  if (!formData.get("agree")) redirect(`/post/${postId}/preview?error=${encodeURIComponent("Дүрэм ба зарчмыг зөвшөөрнө үү")}`);
  await ensureSchema();
  const [dr] = await sql`SELECT kind, title, body FROM posts WHERE id = ${postId} AND author_id = ${user.id} AND status = 'draft'`;
  if (dr && bodyRule(dr.kind, dr.body).error) redirect(`/post/${postId}/edit?error=${encodeURIComponent(bodyRule(dr.kind, dr.body).error)}`);
  const d = await sql`UPDATE posts SET status = 'pending', created_at = now() WHERE id = ${postId} AND author_id = ${user.id} AND status = 'draft' RETURNING id`;
  revalidatePath("/review", "layout");
  revalidatePath(`/u/${user.id}`);
  if (d.length) {
    const later = APPROVE_REWARD[dr.kind] ? [["Редакц батлахад", APPROVE_REWARD[dr.kind]]] : [];
    if (dr.kind === "Нийтлэл" && !(await hadFirst(user.id, "article"))) later.push([FIRST_KEYS.article, FIRST_REWARD]);
    if (WRITING_KINDS.includes(dr.kind)) later.push(["Уншигч бүрээс авах оч", SPARK_GET_WRITING]);
    await celebrate(user, { kind: dr.kind, status: "pending", title: dr.title, href: `/post/${postId}`, later });
  }
  redirect(d.length ? `/post/${postId}?ok=${encodeURIComponent("Редакц руу илгээлээ. Хянагдсаны дараа танд мэдэгдэл ирнэ.")}` : `/post/${postId}`);
}

export async function deletePost(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const postId = Number(formData.get("post_id"));
  if (!Number.isInteger(postId)) redirect("/");
  await ensureSchema();
  const [b] = await sql`SELECT id FROM bounties WHERE post_id = ${postId} AND user_id = ${user.id} AND status = 'open'`;
  if (b && !REFUND_AFTER_ANSWERS) {
    const [a] = await sql`SELECT COUNT(*)::int AS n FROM comments WHERE post_id = ${postId} AND parent_id IS NULL AND author_id <> ${user.id}`;
    if (a.n > 0) redirect(`/post/${postId}?error=${encodeURIComponent("Хариулт ирсэн шагналтай асуултыг устгах боломжгүй. Хамгийн зөв хариултыг сонгож шагналаа олгоно уу.")}`);
  }
  // Шагнал байвал түгжээг тайлж хэтэвч рүү буцаагаад асуултыг устгана (нэг гүйлгээнд)
  const gone = await sql.transaction([
    refundStatement(postId, user.id),
    sql`DELETE FROM posts WHERE id = ${postId} AND author_id = ${user.id} RETURNING id`,
  ]);
  if (gone[1]?.length) await undoPostReward(postId);
  revalidatePath("/");
  revalidatePath("/wallet");
  redirect(b ? `/wallet?ok=${encodeURIComponent("Асуултыг устгаж, түгжсэн шагналын мөнгийг хэтэвчинд тань буцаалаа")}` : "/");
}

// Асуулт асуухад, эсвэл дараа нь асуугч өөрөө нэмэх шагналын дүн
function bountyAmount(formData) {
  const raw = String(formData.get("bounty") || "").replace(/[\s,₮]/g, "");
  if (!raw) return 0;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < BOUNTY_MIN || n > BOUNTY_MAX) return -1;
  return n;
}

export async function addBounty(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const postId = Number(formData.get("post_id"));
  if (!Number.isInteger(postId)) redirect("/");
  const back = (q) => redirect(`/post/${postId}?${q}`);
  const amount = bountyAmount(formData);
  if (amount <= 0) back(`error=${encodeURIComponent(`Шагналын дүнг ${fmtMnt(BOUNTY_MIN)}-${fmtMnt(BOUNTY_MAX)} хооронд оруулна уу`)}`);
  await ensureSchema();
  const [p] = await sql`SELECT id, title FROM posts WHERE id = ${postId} AND author_id = ${user.id} AND kind = 'Асуулт' AND status = 'published'`;
  if (!p) redirect(`/post/${postId}`);
  if ((await walletBalance(user.id)) < amount) back(`error=${encodeURIComponent("Хэтэвчинд тань хүрэлцэх мөнгө алга. Хэтэвчээ цэнэглээд дахин оролдоно уу.")}`);
  if (!(await lockBounty(user.id, postId, p.title, amount))) back(`error=${encodeURIComponent("Шагнал тавьж чадсангүй. Хэтэвчээ шалгана уу, эсвэл энэ асуулт аль хэдийн шагналтай байна.")}`);
  revalidatePath("/");
  revalidatePath(`/post/${postId}`);
  back(`ok=${encodeURIComponent(`${fmtMnt(amount)}-ийн шагнал тавилаа. Мэдлэгээ хуваалцах хүмүүсийг урамшуулсанд баярлалаа!`)}`);
}

// Асуугч зөв гэж үзсэн хариултаа сонгоход шагнал хариулагчийн хэтэвч рүү орно
export async function awardBounty(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const commentId = Number(formData.get("comment_id"));
  if (!Number.isInteger(commentId)) redirect("/");
  await ensureSchema();
  const [c] = await sql`
    SELECT c.id, c.post_id, c.author_id, b.id AS bounty_id, b.amount, b.title
    FROM comments c JOIN bounties b ON b.post_id = c.post_id AND b.status = 'open' AND b.user_id = ${user.id}
    WHERE c.id = ${commentId} AND c.parent_id IS NULL`;
  if (!c) redirect("/");
  if (!c.author_id || c.author_id === user.id) redirect(`/post/${c.post_id}`);
  const ok = await payBounty({ id: c.bounty_id, amount: c.amount, title: c.title }, c.author_id, c.id);
  if (ok) await notify({ userId: c.author_id, kind: "bounty_won", actorId: user.id, postId: c.post_id });
  revalidatePath("/");
  revalidatePath(`/post/${c.post_id}`);
  redirect(`/post/${c.post_id}?ok=${encodeURIComponent(ok ? "Шагналыг олголоо. Мэдлэгээ хуваалцсан хүнийг урамшуулсанд баярлалаа!" : "Энэ асуултын шагнал аль хэдийн олгогдсон байна")}#c${c.id}`);
}

export async function toggleFollow(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const target = Number(formData.get("user_id"));
  if (!Number.isInteger(target) || target === user.id) return;
  await ensureSchema();
  const del = await sql`DELETE FROM follows WHERE follower_id = ${user.id} AND followee_id = ${target} RETURNING 1`;
  if (!del.length) {
    const ins = await sql`INSERT INTO follows (follower_id, followee_id) VALUES (${user.id}, ${target})
                          ON CONFLICT DO NOTHING RETURNING 1`;
    if (ins.length) await notify({ userId: target, kind: "follow", actorId: user.id });
  }
  revalidatePath("/", "layout");
}

// Админ / супер админ: нийтлэгдсэн нийтлэлийг нийтээс хасна (устгахгүй, зохиогч засаад дахин илгээж болно).
export async function removePost(formData) {
  const user = await getUser();
  if (!isAdmin(user)) redirect("/");
  const postId = Number(formData.get("post_id"));
  const note = String(formData.get("note") || "").trim().slice(0, 1000);
  if (!Number.isInteger(postId)) redirect("/");
  if (!note) redirect(`/post/${postId}?error=${encodeURIComponent("Нуух шалтгаанаа бичнэ үү")}`);
  await ensureSchema();
  const done = await sql`UPDATE posts SET status = 'removed', reviewer_id = ${user.id},
            reviewed_at = now(), review_note = ${note}
            WHERE id = ${postId} AND status = 'published' RETURNING author_id, title`;
  if (done.length) {
    await undoPostReward(postId);
    await audit({ actorId: user.id, category: "content", action: `Контент нуусан (${note})`, targetType: "post", targetId: postId, targetLabel: done[0].title });
    await notify({ userId: done[0].author_id, kind: "removed", actorId: user.id, postId, note });
  }
  revalidatePath(`/post/${postId}`);
  revalidatePath("/");
  redirect(`/post/${postId}`);
}

// Сэтгэгдэл устгах: өөрийнхөө сэтгэгдлийг, эсвэл админ бол хэнийх ч.
export async function deleteComment(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const id = Number(formData.get("comment_id"));
  if (!Number.isInteger(id)) return;
  await ensureSchema();
  const rows = isAdmin(user)
    ? await sql`DELETE FROM comments WHERE id = ${id} RETURNING post_id, author_id, body`
    : await sql`DELETE FROM comments WHERE id = ${id} AND author_id = ${user.id} RETURNING post_id, author_id, body`;
  if (rows.length) {
    await undoAnswerReward(rows[0].author_id, rows[0].post_id);
    // Редакц бусдын сэтгэгдлийг устгавал эзэнд нь мэдэгдэнэ
    const b = rows[0].body || "";
    await notify({ userId: rows[0].author_id, kind: "comment_removed", actorId: user.id, postId: rows[0].post_id, note: b.length > 80 ? b.slice(0, 80) + "…" : b });
    revalidatePath(`/post/${rows[0].post_id}`);
    revalidatePath("/");
  }
}

export async function markAllRead() {
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  await sql`UPDATE notifications SET read_at = now() WHERE user_id = ${user.id} AND read_at IS NULL`;
  revalidatePath("/notifications");
  revalidatePath("/");
}

// Нүүрний дээд хэсгээс: Асуулт, Бодрол (шууд нийтлэгдэнэ), Эвент, Зарлал (редакц батална)
export async function quickPost(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.restricted_at) redirect(`/?error=${encodeURIComponent("Таны эрх хязгаарлагдсан байна")}`);
  if (needsName(user)) redirect("/profile/edit");
  const kind = String(formData.get("kind"));
  if (!QUICK_KINDS.includes(kind)) redirect("/");
  const t = (k, max) => String(formData.get(k) || "").trim().slice(0, max);
  const fail = (msg) => redirect(`/?compose=${encodeURIComponent(kind)}&error=${encodeURIComponent(msg)}`);
  const url = (v) => (v && !/^https?:\/\/\S+$/i.test(v) ? fail("Холбоос https:// -ээр эхэлнэ") : v || null);
  const short = (s) => (s.length > 90 ? s.slice(0, 90).replace(/\s+\S*$/, "") + "…" : s);

  let title, body, meta = {}, bounty = 0;
  // Шууд нийтлэгдэх асуулт, бодрол өдрийн хязгаартай (эвент, зарлалыг редакц хянадаг)
  if (INSTANT_KINDS.includes(kind)) await checkPostLimit(user, ACT_KEY[kind]);
  if (kind === "Асуулт" || kind === "Бодрол") {
    body = t("body", 300);
    if (!body) fail("Агуулгаа бичнэ үү");
    title = short(body.split("\n")[0]);
    if (kind === "Асуулт") bounty = bountyAmount(formData);
    if (bounty < 0) fail(`Шагналын дүнг ${fmtMnt(BOUNTY_MIN)}-${fmtMnt(BOUNTY_MAX)} хооронд оруулна уу`);
    if (bounty > 0 && (await walletBalance(user.id)) < bounty) fail("Хэтэвчинд тань хүрэлцэх мөнгө алга. Хэтэвчээ цэнэглээд дахин оролдоно уу.");
    if (kind === "Бодрол") meta.source = url(t("source", 300));
  } else if (kind === "Эвент") {
    title = t("title", 200);
    body = t("body", 1000);
    meta = {
      type: EVENT_TYPES.includes(formData.get("type")) ? formData.get("type") : null,
      starts_at: t("starts_at", 20) || null,
      format: EVENT_FORMATS.includes(formData.get("format")) ? formData.get("format") : null,
      location: t("location", 200) || null,
      ends_at: t("ends_at", 20) || null,
      price: t("price", 60) || null,
      capacity: t("capacity", 10) || null,
      register: t("register", 500) || null,
      link: url(t("link", 300)),
    };
    if (!title || !body || !meta.type || !meta.starts_at || !meta.ends_at || !meta.format || !meta.location || !meta.price || !meta.register) {
      fail("Одтой (*) бүх талбарыг бөглөнө үү");
    }
    if (body.length < EVENT_BODY_MIN) fail(`Эвентийн тайлбарыг дор хаяж ${EVENT_BODY_MIN} тэмдэгтээр бичнэ үү`);
    if (!validLocal(meta.starts_at) || !validLocal(meta.ends_at)) fail("Эхлэх, дуусах огноо цагийг зөв оруулна уу");
    const span = toMin(meta.ends_at) - toMin(meta.starts_at);
    if (span <= 0) fail("Дуусах цаг эхлэх цагаас хойш байх ёстой");
    if (span > 60 * 1440) fail("Эвент 60 хоногоос урт байж болохгүй");
    if (meta.starts_at <= nowLocal().iso) fail("Эхлэх огноо, цаг өнгөрсөн байна. Ирээдүйн цаг сонгоно уу");
    meta.duration = spanText(meta.starts_at, meta.ends_at);
  } else {
    title = t("title", 200);
    body = t("body", 500);
    meta = {
      type: ANNOUNCE_TYPES.includes(formData.get("type")) ? formData.get("type") : null,
      valid_until: t("valid_until", 10) || null,
      contact: t("contact", 120) || null,
      location: t("location", 200) || null,
      link: url(t("link", 300)),
    };
    if (!title || !body || !meta.type || !meta.valid_until || !meta.contact) fail("Одтой (*) бүх талбарыг бөглөнө үү");
    if (body.length < EVENT_BODY_MIN) fail(`Зарлалын агуулгыг дор хаяж ${EVENT_BODY_MIN} тэмдэгтээр бичнэ үү`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.valid_until)) fail("Хүчинтэй хугацааг зөв сонгоно уу");
    if (meta.valid_until < nowLocal().iso.slice(0, 10)) fail("Хүчинтэй хугацаа өнгөрсөн байна. Өнөөдрөөс хойшхи өдөр сонгоно уу");
  }
  // Тайлбар текстүүд: 30%-аас илүү латин бол хүлээж авахгүй (гарчиг, нэрэнд хамаарахгүй)
  if (latinShare(body) > LATIN_LIMIT || (meta.register && latinShare(meta.register) > LATIN_LIMIT)) fail(LATIN_MSG);
  await ensureSchema();
  if (kind === "Эвент") meta.program = await ownImage(user.id, formData.get("program"));
  // Клубийн удирдагч, байгууллагын админ бодрол, эвент, зарлалыг клуб, байгууллагынхаа нэрээр хуваалцаж болно
  let clubId = null;
  if (formData.get("as_club") && kind !== "Асуулт") {
    const club = await leaderClub(user.id);
    if (!club) fail("Клубийн нэрээр зөвхөн клубийн удирдагч хуваалцана");
    clubId = club.id;
  } else if (formData.get("as_org") && kind !== "Асуулт") {
    const org = await leaderOrg(user.id);
    if (!org) fail("Байгууллагын нэрээр зөвхөн байгууллагын админ хуваалцана");
    clubId = org.id;
  }
  const imageId = kind === "Асуулт" ? null : await ownImage(user.id, formData.get("image"));
  // Эвент, зарлалд ковер зураг заавал
  if ((kind === "Эвент" || kind === "Зарлал") && !imageId) fail("Ковер зураг оруулна уу");
  const status = INSTANT_KINDS.includes(kind) ? "published" : "pending";
  const rows = await sql`
    INSERT INTO posts (author_id, club_id, kind, title, body, status, meta, image_id)
    VALUES (${user.id}, ${clubId}, ${kind}, ${title}, ${body}, ${status}, ${JSON.stringify(meta)}::jsonb, ${imageId})
    RETURNING id`;
  revalidatePath("/");
  // Асуулт, бодрол шууд оч авна, эвент, зарлал редакц батлахад. Клубийн нэрээр хуваалцсан бүтээлийн оч клубт очно.
  const got = status === "published" ? await grantPostReward({ id: rows[0].id, author_id: user.id, club_id: clubId, kind }) : 0;
  const label = { "Асуулт": "Асуулт асуусан", "Бодрол": "Бодрол хуваалцсан" }[kind];
  await celebrate(user, {
    kind, status, title: kind === "Асуулт" || kind === "Бодрол" ? "" : title, href: `/post/${rows[0].id}`,
    earned: got && !clubId ? [[label, got]] : [],
    later: clubId ? [] : status === "published" ? [["Уншигч бүрээс авах оч", SPARK_GET_OTHER]] : ACT_REWARD[ACT_KEY[kind]] ? [["Редакц батлахад", ACT_REWARD[ACT_KEY[kind]]]] : [],
  });
  if (bounty > 0) {
    const ok = await lockBounty(user.id, rows[0].id, title, bounty);
    redirect(`/post/${rows[0].id}?${ok ? "ok" : "error"}=${encodeURIComponent(ok ? `Асуулт ${fmtMnt(bounty)}-ийн шагналтай нийтлэгдлээ. Мэдлэгээ хуваалцах хүмүүсийг урамшуулсанд баярлалаа!` : "Асуулт нийтлэгдсэн ч шагнал тавьж чадсангүй. Хэтэвчээ шалгаад доороос дахин тавина уу.")}`);
  }
  redirect(status === "published" ? "/" : `/post/${rows[0].id}`);
}

// Хариултад лайк дарах / буцаах. Өөрийн хариултад дарах боломжгүй.
export async function likeComment(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.restricted_at) redirect(`/?error=${encodeURIComponent("Таны эрх хязгаарлагдсан байна")}`);
  const id = Number(formData.get("comment_id"));
  if (!Number.isInteger(id)) return;
  await ensureSchema();
  const [c] = await sql`SELECT c.author_id, c.post_id, c.body FROM comments c JOIN posts p ON p.id = c.post_id
                        WHERE c.id = ${id} AND p.status IN ('published', 'discussion')`;
  if (!c || c.author_id === user.id) return;
  // Хариултад оч: хариултын эзэнд +5 (премиум оч 2 дахин). Буцаавал олгосон очийг (хуучин дүрмийн
  // өгсөн хүний +5-ыг ч) бүртгэлээс үлдэгдлээр нь тооцож буцаана.
  const del = await sql`DELETE FROM comment_likes WHERE comment_id = ${id} AND user_id = ${user.id} RETURNING 1`;
  if (del.length) {
    const got = `spark:comment:${id}:from:${user.id}`, gotBack = `unspark:comment:${id}:from:${user.id}`;
    const gave = `spark_give:comment:${id}`, gaveBack = `unspark_give:comment:${id}`;
    await sql`INSERT INTO points_ledger (user_id, delta, reason)
              SELECT ${c.author_id}, -s, ${gotBack} FROM (SELECT COALESCE(SUM(delta), 0)::int AS s FROM points_ledger
                WHERE user_id = ${c.author_id} AND reason IN (${got}, ${gotBack})) t WHERE s > 0`;
    await sql`INSERT INTO points_ledger (user_id, delta, reason)
              SELECT ${user.id}, -s, ${gaveBack} FROM (SELECT COALESCE(SUM(delta), 0)::int AS s FROM points_ledger
                WHERE user_id = ${user.id} AND reason IN (${gave}, ${gaveBack})) t WHERE s > 0`;
  } else {
    await checkDaily(user);
    const w = sparkWeight(user);
    const ins = await sql`INSERT INTO comment_likes (comment_id, user_id, weight) VALUES (${id}, ${user.id}, ${w}) ON CONFLICT DO NOTHING RETURNING 1`;
    if (ins.length) {
      await sql`INSERT INTO points_ledger (user_id, delta, reason)
                VALUES (${c.author_id}, ${SPARK_GET_OTHER * w}, ${"spark:comment:" + id + ":from:" + user.id})`;
      await rewardFirstSpark(user.id);
      // Буцаагаад дахин өгвөл давхар мэдэгдэхгүй
      await notify({ userId: c.author_id, kind: "comment_spark", actorId: user.id, postId: c.post_id, note: c.body.length > 80 ? c.body.slice(0, 80) + "…" : c.body, once: true });
    }
  }
  revalidatePath(`/post/${c.post_id}`);
  revalidatePath("/");
}

// Хадгалах / хадгалснаас хасах
export async function toggleSave(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const postId = Number(formData.get("post_id"));
  if (!Number.isInteger(postId)) return;
  await ensureSchema();
  const del = await sql`DELETE FROM saves WHERE post_id = ${postId} AND user_id = ${user.id} RETURNING 1`;
  if (!del.length) {
    const ok = await sql`SELECT 1 FROM posts WHERE id = ${postId} AND status IN ('published', 'discussion')`;
    if (ok.length) await sql`INSERT INTO saves (post_id, user_id) VALUES (${postId}, ${user.id}) ON CONFLICT DO NOTHING`;
  }
  revalidatePath(`/post/${postId}`);
  revalidatePath("/");
  revalidatePath(`/u/${user.id}`);
}

// Логик алдаа мэдэгдэх: редакцад очно. Нэг хүн нэг нийтлэлд нэг нээлттэй мэдэгдэлтэй.
export async function reportLogic(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  const postId = Number(formData.get("post_id"));
  if (!Number.isInteger(postId)) redirect("/");
  const back = (k, m) => redirect(`/post/${postId}?${k}=${encodeURIComponent(m)}`);
  if (user.restricted_at) back("error", "Таны эрх хязгаарлагдсан байна");
  const body = String(formData.get("body") || "").trim().slice(0, 200);
  if (body.length < 10) back("error", "Алдааны тайлбараа дор хаяж 10 тэмдэгтээр бичнэ үү");
  await ensureSchema();
  const [p] = await sql`SELECT author_id, title FROM posts WHERE id = ${postId} AND status = 'published'`;
  if (!p) back("error", "Нийтлэл олдсонгүй");
  if (p.author_id === user.id) back("error", "Өөрийн нийтлэлийг засах боломжтой");
  const r = await sql`INSERT INTO logic_reports (post_id, user_id, body) VALUES (${postId}, ${user.id}, ${body})
                      ON CONFLICT (post_id, user_id) WHERE status = 'open' DO NOTHING RETURNING id`;
  if (!r.length) back("error", "Та энэ нийтлэлд мэдэгдэл илгээсэн байна. Шийдвэрлэгдэхийг хүлээнэ үү");
  await audit({ actorId: user.id, category: "content", action: "Логик алдаа мэдэгдсэн", targetType: "post", targetId: postId, targetLabel: p.title });
  back("ok", "Баярлалаа! Таны мэдэгдэл редакцад очлоо. Шийдвэрлэгдэхэд мэдэгдэл ирнэ.");
}

// Төстэй агуулгатай хоёр нийтлэлийг нэгтгэх (редакц). B-ийн агуулга A-гийн төгсгөлөөс үргэлжилж,
// сэтгэгдэл, бичээч, хянагч A руу шилжинэ. B-ийн холбоос A руу чиглэнэ. Редакцын тайлбар нийтлэлийн доор харагдана.
export async function mergePosts(formData) {
  const me = await getUser();
  if (!isStaff(me)) redirect("/");
  const a = Number(formData.get("post_id"));
  const b = Number(formData.get("b"));
  const back = `/post/${a}/merge?b=${b}`;
  const fail = (m) => redirect(`${back}&error=${encodeURIComponent(m)}`);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) redirect("/admin/content/merge");
  const title = String(formData.get("title") || "").trim().slice(0, 200);
  const subtitle = String(formData.get("subtitle") || "").trim().slice(0, 250) || null;
  const body = String(formData.get("body") || "").trim().slice(0, 40000);
  const note = String(formData.get("merge_note") || "").trim().slice(0, 500);
  const category = String(formData.get("category") || "");
  if (!title || !body) fail("Гарчиг, агуулгаа бичнэ үү");
  if (!note) fail("Нэгтгэсэн тухай редакцын тайлбараа бичнэ үү");
  if (!validCategory(category)) fail("Ангиллаа (дор хаяж салбар хүртэл) сонгоно уу");
  const rule = titleRule("Нийтлэл", title).error ? titleRule("Нийтлэл", title) : bodyRule("Нийтлэл", body);
  if (rule.error) fail(rule.error);
  if (!formData.get("image") || !String(formData.get("cover_source") || "").trim()) fail("Ковер зураг болон түүний эх сурвалжийг заавал оруулна уу");
  await ensureSchema();
  const rows = await sql`SELECT * FROM posts WHERE id IN (${a}, ${b})`;
  const A = rows.find((r) => r.id === a);
  const B = rows.find((r) => r.id === b);
  if (!A || !B || A.kind !== "Нийтлэл" || B.kind !== "Нийтлэл" || A.status !== "published" || B.status !== "published") fail("Нийтлэгдсэн хоёр нийтлэлийг л нэгтгэнэ");
  const raw = Number(formData.get("image"));
  const imageId = (await ownImage(me.id, raw)) ?? ([A.image_id, B.image_id].includes(raw) ? raw : null);
  // Бичээчдийн дараалал: редакцын сонгосноор
  const order = [...formData.entries()].filter(([k]) => k.startsWith("order_"))
    .map(([k, v]) => [Number(k.slice(6)), Number(v)]).filter(([u, n]) => Number.isInteger(u) && Number.isFinite(n))
    .sort((x, y) => x[1] - y[1]).map(([u]) => u);
  const notes = [...(A.meta?.merge_notes || []), { text: note, at: new Date().toISOString(), by: me.id, from: b }];
  const meta = { ...articleMeta(formData, imageId), merge_notes: notes, ...(order.length ? { author_order: order } : {}) };
  await sql`UPDATE posts SET title = ${title}, subtitle = ${subtitle}, body = ${body}, category = ${category}, image_id = ${imageId},
            meta = COALESCE(meta, '{}'::jsonb) || ${JSON.stringify(meta)}::jsonb WHERE id = ${a}`;
  await recordRevision(A, { editorId: me.id, role: "merge", note: `«${B.title}» нийтлэлтэй нэгтгэсэн: ${note}`, title, subtitle, body });
  await addCredit(a, B.author_id, "author", B.created_at);
  if (B.reviewer_id) await addCredit(a, B.reviewer_id, "reviewer", B.reviewed_at || B.created_at);
  await sql`INSERT INTO post_credits (post_id, user_id, role, at) SELECT ${a}, user_id, role, at FROM post_credits WHERE post_id = ${b}
            ON CONFLICT (post_id, user_id, role) DO NOTHING`;
  await addCredit(a, me.id, "reviewer");
  await sql`UPDATE comments SET post_id = ${a} WHERE post_id = ${b}`;
  await sql`UPDATE posts SET status = 'merged', reviewed_at = now(), meta = COALESCE(meta, '{}'::jsonb) || ${JSON.stringify({ merged_into: a })}::jsonb WHERE id = ${b}`;
  await audit({ actorId: me.id, category: "content", action: `Нийтлэл нэгтгэсэн: #${b} «${B.title}» → #${a}`, targetType: "post", targetId: a, targetLabel: title });
  await notify({ userId: B.author_id, kind: "merged", actorId: me.id, postId: a });
  if (A.author_id !== B.author_id) await notify({ userId: A.author_id, kind: "merged", actorId: me.id, postId: a });
  revalidatePath("/");
  revalidatePath(`/post/${a}`);
  revalidatePath(`/post/${b}`);
  revalidatePath("/admin", "layout");
  redirect(`/post/${a}?ok=${encodeURIComponent("Нэгтгэлээ")}`);
}

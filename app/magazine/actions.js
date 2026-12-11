"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, displayName, realUser } from "@/lib/auth";
import { canSeeMagazine, getIssue, hasIssueAccess, payIssue, notifySupers, joinEditorIds, canReviewJoin, courierOn, createCheckout, directPayOn, getCheckout, payCheckoutWallet, giftBundle, getWish, issueSoldOut, anySoldOut } from "@/lib/magazine";
import { REQUEST_KIND, BANNER_SIZES, MAX_ORDER_QTY, UB_DISTRICTS, AIMAG_CENTERS, magDeliveryFee, unitPrice, MEMBER_DISCOUNT, PREORDER_NOTE } from "@/lib/magazine-shared";
import { loadSettings } from "@/lib/settings";
import { inMongolia } from "@/lib/geo";
import { reverseAddress } from "@/lib/ubcab";
import { MN_CITIES } from "@/lib/profile";
import { walletBalance, fmtMnt } from "@/lib/money";
import { JOIN_SECTION } from "@/lib/magazine-join";
import { notify } from "@/lib/notify";
import { currentPeriod } from "@/lib/spark";

const clean = (v, n) => String(v || "").trim().replace(/\s+/g, " ").slice(0, n);
const text = (v, n) => String(v || "").trim().slice(0, n);
const go = (path, key, msg, hash = path.startsWith("/market/") ? "#order" : "") => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}${hash}`);
// Монгол утасны дугаар: 8 оронтой (зай, зураас, +976-ийг хасна)
const phoneOf = (v) => {
  const d = String(v || "").replace(/[\s\-()]/g, "").replace(/^\+?976/, "");
  return /^[5-9]\d{7}$/.test(d) ? d : null;
};
const emailOf = (v) => {
  const e = clean(v, 120);
  return !e ? "" : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};

async function viewer() {
  const user = await getUser();
  if (!user) redirect("/login");
  if (!canSeeMagazine(user)) redirect("/");
  await ensureSchema();
  return user;
}

// Дугаарыг хэтэвчнээс төлж онлайнаар уншина
export async function unlockIssue(formData) {
  const user = await viewer();
  const issue = await getIssue(formData.get("iid"), user);
  if (!issue || issue.status !== "published") redirect("/");
  const back = (key, msg) => go(`/magazine/${issue.id}`, key, msg, "#read");
  if (hasIssueAccess(user, issue, issue.unlocked)) back("ok", "Та энэ дугаарыг унших эрхтэй. Сайхан уншаарай!");
  if (user.restricted_at) back("error", "Таны эрх хязгаарлагдсан байна");
  const bal = Number(await walletBalance(user.id));
  if (bal < issue.price_mnt) back("error", `Хэтэвчинд ${fmtMnt(issue.price_mnt)} хэрэгтэй, танд ${fmtMnt(bal)} байна. Хэтэвчээ цэнэглээд дахин оролдоорой`);
  const ok = await payIssue(user.id, issue, currentPeriod());
  if (!ok) back("error", "Төлж чадсангүй. Үлдэгдлээ шалгаад дахин оролдоно уу");
  revalidatePath(`/magazine/${issue.id}`);
  back("ok", `${fmtMnt(issue.price_mnt)}-өөр №${issue.number} дугаарыг нээлээ. Шинжлэх ухааны сэтгүүлийг дэмжсэнд баярлалаа!`);
}

// Биет хувь захиалах. Бүртгэлтэй гишүүн 10% хөнгөлөлттэй, хэтэвчнээс эсвэл QPay-ээр шууд төлнө.
// Зочин (нэвтрээгүй) бүртгэлгүйгээр зөвхөн QPay-ээр төлнө. Төлбөр ормогц захиалга UBCab руу очно.
export async function orderPrint(formData) {
  const user = await getUser();
  await ensureSchema();
  // Багц: доторх бүх дугаарыг нэг илгээмжээр (issue = эхний дугаар)
  const bundle = formData.get("bundle") ? await giftBundle() : null;
  if (formData.get("bundle") && (!bundle || bundle.id !== Number(formData.get("bundle")))) redirect("/market/gift");
  const issue = await getIssue(bundle ? bundle.issueIds[0] : formData.get("iid"), user);
  if (!issue || issue.status !== "published" || !issue.print_price) redirect("/");
  // Маркетын бүтээгдэхүүний хуудаснаас захиалсан бол алдааг тэнд нь харуулна
  const back = String(formData.get("back") || "");
  // Бэлэглэх: хүлээн авагч (газар) өөр тул нэр, утсыг маягтаас авна
  const gift = formData.get("gift") === "1";
  const pick = bundle ? "b" : issue.id;
  let path = gift ? `/market/gift?i=${pick}` : /^\/market\/\d+$/.test(back) ? back : `/magazine/${issue.id}/order`;
  if (user?.restricted_at) go(path, "error", "Таны эрх хязгаарлагдсан байна");
  const qty = Math.round(Number(formData.get("qty")));
  // Бэлгэнд авах хүсэлтэд бэлэглэх: хүлээн авагчийн нэр, утас, хаягийг хүсэлтээс авна (бэлэглэгчид харагдахгүй)
  const wish = gift && formData.get("wish") ? await getWish(formData.get("wish")) : null;
  if (gift && formData.get("wish")) {
    if (!wish || wish.status !== "open") go("/market/gift", "error", "Энэ хүсэлтэд аль хэдийн бэлэглэсэн эсвэл хаагдсан байна", "#wishes");
    if (user && wish.user_id === user.id) go("/market/gift", "error", "Өөрийн хүсэлтэд бэлэглэх боломжгүй", "#wishes");
  }
  const wpath = wish ? `/market/gift?w=${wish.id}&i=${pick}` : path;
  // Гишүүний нэрийг профайлаас авна (маягтад асуухгүй)
  // Зочин овог нэрээ нэг талбарт бичнэ: эхний үг овог, үлдсэн нь нэр
  const full = clean(formData.get("fullname"), 120).split(" ");
  const fromProfile = user && !gift;
  const name = wish ? wish.name : fromProfile ? clean(user.first_name, 60) : clean(full.length > 1 ? full.slice(1).join(" ") : full[0], 60);
  const lastName = wish ? wish.last_name || "" : fromProfile ? clean(user.surname || user.initial, 60) : full.length > 1 ? clean(full[0], 60) : "";
  const phone = wish ? wish.phone : phoneOf(formData.get("phone"));
  const phone2 = wish ? wish.phone2 : phoneOf(formData.get("phone2"));
  const city = wish ? wish.city : clean(formData.get("city"), 40);
  // Аймагт: дүүргийн оронд аймгийн төв (сум руу хүргэхгүй)
  const district = wish ? wish.district || "" : city === "Улаанбаатар" ? clean(formData.get("district"), 60) : AIMAG_CENTERS[city] || "";
  const khoroo = wish ? wish.khoroo || "" : clean(formData.get("khoroo"), 60);
  const address = wish ? wish.address : text(formData.get("address"), 400);
  const pt = wish ? { lat: Number(wish.lat), lng: Number(wish.lng) } : { lat: Number(formData.get("lat")), lng: Number(formData.get("lng")) };
  const note = text(formData.get("note"), 300);
  if (wish) path = wpath;
  if (!(qty >= 1 && qty <= MAX_ORDER_QTY)) go(path, "error", `Тоо ширхэг 1-${MAX_ORDER_QTY} хооронд байна`);
  const giftTo = wish ? wish.place : gift ? clean(formData.get("gift_to"), 120) : "";
  const giftNote = gift ? text(formData.get("gift_note"), 300) : "";
  if (gift && giftTo.length < 2) go(path, "error", "Бэлэглэх газрын нэрийг бичнэ үү (жишээ: 5-р сургуулийн номын сан)");
  if (!fromProfile && (name.length < 2 || lastName.length < 1)) go(path, "error", "Хүлээн авах хүний овог, нэрийг бичнэ үү (жишээ: Батын Болд)");
  if (!phone || !phone2) go(path, "error", "Хоёр утасны дугаараа 8 оронтойгоор бичнэ үү");
  // Бүртгэлгүй захиалагч: захиалгын явцыг мэдэгдэхийн тулд өөрийн утас, имэйлийг авна.
  // Бэлэг бол утас (хүлээн авагчийнхаас тусдаа) эсвэл имэйлийн ядаж нэгийг заавал, энгийн захиалгад имэйл заавал биш.
  const buyerEmail = user ? "" : emailOf(formData.get("buyer_email"));
  const buyerPhone = user ? null : gift ? (String(formData.get("buyer_phone") || "").trim() ? phoneOf(formData.get("buyer_phone")) : "") : phone;
  if (buyerEmail === null) go(path, "error", "Таны имэйл хаяг буруу байна");
  if (buyerPhone === null) go(path, "error", "Таны утасны дугаарыг 8 оронтойгоор бичнэ үү");
  if (!user && gift && !buyerPhone && !buyerEmail) go(path, "error", "Бэлгийн явцыг танд мэдэгдэхийн тулд өөрийн утас эсвэл имэйлээ бичнэ үү");
  if (phone === phone2) go(path, "error", "Хоёр өөр утасны дугаар бичнэ үү");
  if (!MN_CITIES.includes(city)) go(path, "error", "Хот, аймгаа сонгоно уу");
  if (city === "Улаанбаатар" && !UB_DISTRICTS.includes(district)) go(path, "error", "Дүүргээ сонгоно уу");
  if (khoroo.length < 1) go(path, "error", city === "Улаанбаатар" ? "Хороогоо бичнэ үү" : "Аймгийн төвийн багаа бичнэ үү");
  if (address.length < 8) go(path, "error", "Байр, орц, давхар, тоот зэргийг дэлгэрэнгүй бичнэ үү");
  if (!Number.isFinite(pt.lat) || !Number.isFinite(pt.lng) || !inMongolia(pt)) go(path, "error", "Газрын зураг дээр хүргүүлэх байршлаа тэмдэглэнэ үү");
  // Багцын үнэ: гишүүнд мөн 10% хөнгөлөлт; хүргэлтийн жин = хувь × багц дахь дугаарын тоо
  const unit = bundle ? (user ? Math.round(bundle.price * (1 - MEMBER_DISCOUNT)) : bundle.price) : unitPrice(issue, !!user);
  const fee = magDeliveryFee((await loadSettings()).ubcab, city, qty * (bundle ? bundle.issueIds.length : 1), issue.delivery_fee);
  const total = qty * unit + fee;
  // Хуудсанд харуулсан дүнгээс өөр бол (тариф шинэчлэгдсэн г.м.) төлөхгүй, дахин харуулна
  if (Number(formData.get("expect")) !== total) go(path, "error", `Үнэ шинэчлэгдсэн байна. Нийт дүн ${fmtMnt(total)} боллоо, шалгаад дахин захиална уу`);
  if (!user && !directPayOn()) go(path, "error", "QPay-ээр төлөх боломж түр алга байна. Удахгүй дахин оролдоорой");
  // UBCab-ийн хаягийн API холбогдсон бол цэгээс хаягийн нэр, шуудангийн кодыг авна (алдаа гарвал алгасна)
  const ua = await reverseAddress(pt.lat, pt.lng);
  // Дууссан дугаар (маркетын үлдэгдэл 0): урьдчилсан захиалга болно, дахин хэвлэгдмэгц хүргэнэ.
  // Багц: аль нэг дугаар нь дууссан бол бүхэлдээ урьдчилсан захиалга (хэвлэгдмэгц бүх дугаарыг хамт илгээнэ)
  const pre = bundle ? await anySoldOut(bundle.issueIds) : await issueSoldOut(issue.id);
  const o = {
    qty, unit, fee, name, lastName, phone, phone2, city, district: district || null, khoroo, address, note: note || null,
    giftTo: giftTo || null, giftNote: giftNote || null, wishId: wish?.id || null,
    buyerPhone: buyerPhone || null, buyerEmail: buyerEmail || null,
    issueIds: bundle ? bundle.issueIds : null, bundleId: bundle?.id || null,
    pre: pre || undefined,
    lat: pt.lat, lng: pt.lng, addrId: ua?.id || null, addrLabel: ua?.label || null, zip: ua?.zip || null,
  };
  // Төлөгдөөгүй нэхэмжлэх хэт олон үүсгэхгүй (нэг утсанд цагт 5)
  const [p] = await sql`SELECT COUNT(*)::int AS n FROM magazine_checkouts WHERE data->>'phone' = ${phone} AND status = 'pending' AND created_at > now() - interval '1 hour'`;
  if (p.n >= 5) go(path, "error", "Төлөгдөөгүй захиалга олон байна. Өмнөх төлбөрөө төлөх эсвэл түр хүлээгээд дахин оролдоно уу");
  // Захиалах дармагц төлбөрийн хуудас (QPay QR, гишүүнд хэтэвчээр төлөх товч)
  const code = await createCheckout(user?.id || null, issue, o);
  if (!code) go(path, "error", "QPay нэхэмжлэх үүсгэж чадсангүй. Түр хүлээгээд дахин оролдоно уу");
  redirect(`/magazine/pay/${code}`);
}

// Төлбөрийн хуудаснаас гишүүн хэтэвчээрээ төлнө
export async function payWithWallet(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  await ensureSchema();
  const c = await getCheckout(String(formData.get("code") || ""));
  if (!c || c.user_id !== user.id) redirect("/");
  const path = `/magazine/pay/${c.code}`;
  if (c.status !== "pending") redirect(path);
  const bal = Number(await walletBalance(user.id));
  if (bal < c.amount) go(path, "error", `Хэтэвчинд ${fmtMnt(c.amount)} хэрэгтэй, танд ${fmtMnt(bal)} байна`);
  const id = await payCheckoutWallet(c, user.id);
  if (!id) go(path, "error", "Төлж чадсангүй. Үлдэгдлээ шалгаад дахин оролдоно уу");
  revalidatePath("/magazine/mine");
  go("/magazine/mine", "ok", c.data.pre
    ? `Урьдчилсан захиалга №${id} хүлээн авлаа. ${PREORDER_NOTE}`
    : courierOn()
    ? `Захиалга №${id} UBCab Express-ийн хүргэлтэд бүртгэгдлээ. Хүргэгч гарахад танд мэдэгдэл очно`
    : `Захиалга №${id} хүлээн авлаа. Редакц хүргэлтэд өгөхөд танд мэдэгдэл очно`, "#orders");
}

// Дараагийн дугаарт нийтлэл, баннер байршуулах хүсэлт
export async function sendRequest(formData) {
  const user = await viewer();
  const path = "/magazine/request";
  if (user.restricted_at) go(path, "error", "Таны эрх хязгаарлагдсан байна");
  const kind = formData.get("kind") === "banner" ? "banner" : "article";
  const size = kind === "banner" && BANNER_SIZES.includes(formData.get("size")) ? formData.get("size") : null;
  const name = clean(formData.get("name"), 80);
  const org = clean(formData.get("org"), 120);
  const phone = phoneOf(formData.get("phone"));
  const email = emailOf(formData.get("email"));
  const message = text(formData.get("message"), 3000);
  if (name.length < 2) go(path, "error", "Нэрээ бичнэ үү");
  if (!phone) go(path, "error", "Утасны дугаараа 8 оронтойгоор бичнэ үү");
  if (email === null) go(path, "error", "Имэйл хаяг буруу байна");
  if (message.length < 20) go(path, "error", kind === "banner" ? "Зарынхаа тухай товч бичнэ үү (20-оос дээш тэмдэгт)" : "Нийтлэлийнхээ сэдэв, агуулгыг товч бичнэ үү (20-оос дээш тэмдэгт)");
  if (kind === "banner" && !size) go(path, "error", "Баннерын хэмжээг сонгоно уу");
  const [open] = await sql`SELECT COUNT(*)::int AS n FROM magazine_requests WHERE user_id = ${user.id} AND status = 'new'`;
  if (open.n >= 3) go(path, "error", "Танд хариу хүлээж буй 3 хүсэлт байна. Хариу ирсний дараа дахин илгээнэ үү");
  const iid = Number(formData.get("issue")) || null;
  const [target] = iid ? await sql`SELECT id, number FROM magazine_issues WHERE id = ${iid} AND status IN ('soon', 'draft')` : [null];
  await sql`INSERT INTO magazine_requests (user_id, issue_id, kind, size, name, org, phone, email, message)
            VALUES (${user.id}, ${target?.id || null}, ${kind}, ${size}, ${name}, ${org || null}, ${phone}, ${email || null}, ${message})`;
  await notifySupers({ kind: "mag_req", actorId: user.id, note: `${REQUEST_KIND[kind]}${target ? `, №${target.number}` : ""}, ${org || name || displayName(user)}`, magId: target?.id || null });
  revalidatePath("/magazine/request");
  go("/magazine/request", "ok", "Хүсэлтийг тань хүлээн авлаа. Редакц шийдвэрлээд танд мэдэгдэнэ", "#mine");
}

// «Оролцох»: дараагийн дугаарт хувь нэмэр оруулах хүсэлт (нээгдэх цонхноос). Хариуг цонхондоо харуулна.
export async function sendJoin(prev, formData) {
  const user = await getUser();
  if (!user) return { error: "Хүсэлт илгээхийн тулд нэвтэрнэ үү" };
  await ensureSchema();
  if (user.restricted_at) return { error: "Таны эрх хязгаарлагдсан байна" };
  const sec = JOIN_SECTION[formData.get("section")];
  if (!sec) return { error: "Оролцох буланг сонгоно уу" };
  const rubric = sec.rubrics.map((r) => r[0]).includes(formData.get("rubric")) ? formData.get("rubric") : "Бусад";
  const title = clean(formData.get("title"), 160);
  const message = text(formData.get("message"), 3000);
  const name = clean(formData.get("name"), 80);
  const job = clean(formData.get("job"), 120);
  const org = clean(formData.get("org"), 120);
  const phone = phoneOf(formData.get("phone"));
  const email = emailOf(formData.get("email"));
  const rawLink = clean(formData.get("link"), 400);
  const link = /^(https:\/\/)?docs\.google\.com\/\S+$/i.test(rawLink) ? rawLink.replace(/^(?!https:\/\/)/i, "https://") : null;
  if (title.length < 4) return { error: "Санал болгох сэдэв, ажлын гарчгаа бичнэ үү" };
  if (message.length < 40) return { error: "Бүтээлийнхээ агуулгыг товч бичнэ үү (40-өөс дээш тэмдэгт)" };
  if (name.length < 2) return { error: "Нэрээ бичнэ үү" };
  if (job.length < 2) return { error: "Мэргэжил, ажил эсвэл сургуулиа бичнэ үү" };
  if (!phone) return { error: "Утасны дугаараа 8 оронтойгоор бичнэ үү" };
  if (email === null) return { error: "Имэйл хаяг буруу байна" };
  if (!link) return { error: "Бичвэрийнхээ засах эрхтэй Google Doc холбоосыг (https://docs.google.com/...) оруулна уу" };
  if (formData.get("agree") !== "on") return { error: "Сэтгүүлийн бичих дүрмийг зөвшөөрнө үү" };
  const [open] = await sql`SELECT COUNT(*)::int AS n FROM magazine_requests WHERE user_id = ${user.id} AND kind = 'join' AND status = 'new'`;
  if (open.n >= 3) return { error: "Танд хариу хүлээж буй 3 санал байна. Редакцын хариуг аваад дахин илгээнэ үү" };
  const [target] = await sql`SELECT id, number FROM magazine_issues WHERE status = 'soon' ORDER BY number, id LIMIT 1`;
  const [r] = await sql`INSERT INTO magazine_requests (user_id, issue_id, kind, section, rubric, title, name, job, org, phone, email, link, message)
            VALUES (${user.id}, ${target?.id || null}, 'join', ${sec.key}, ${rubric}, ${title}, ${name}, ${job}, ${org || null}, ${phone}, ${email || null}, ${link}, ${message})
            RETURNING id`;
  const note = `${sec.name}, ${rubric}, «${title}»`;
  for (const id of await joinEditorIds()) {
    if (id !== user.id) await notify({ userId: id, kind: "mag_join", actorId: user.id, note, magId: target?.id || null });
  }
  revalidatePath("/magazine/request");
  revalidatePath("/magazine/join");
  return { ok: true, id: r.id, section: sec.name };
}

// Оролцох хүсэлтэд хариулах: супер админ эсвэл сэтгүүл эрхлэгч байгууллагын удирдагч
export async function joinAction(formData) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (!(await canReviewJoin(user))) redirect("/");
  const me = realUser(user);
  const id = Number(formData.get("rid"));
  const next = { accept: "accepted", decline: "declined", done: "done" }[String(formData.get("act"))];
  const reply = text(formData.get("reply"), 1000) || null;
  const st = String(formData.get("st") || "");
  const path = `/magazine/join${st ? `?st=${st}` : ""}`;
  if (!next) go(path, "error", "Үйлдэл буруу");
  const [r] = await sql`UPDATE magazine_requests SET status = ${next}, reply = COALESCE(${reply}, reply), updated_at = now()
                        WHERE id = ${id} AND kind = 'join' AND status <> ${next} RETURNING user_id, issue_id`;
  if (!r) go(path, "error", "Санал олдсонгүй эсвэл аль хэдийн шийдсэн");
  if (r.user_id) await notify({ userId: r.user_id, kind: next === "accepted" ? "mag_req_ok" : next === "declined" ? "mag_req_no" : "mag_req_done", actorId: me.id, note: reply, magId: r.issue_id });
  revalidatePath("/magazine/join");
  revalidatePath("/admin/magazine", "layout");
  go(path, "ok", "Хариуг илгээлээ");
}

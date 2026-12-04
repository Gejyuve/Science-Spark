"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, needsName, isSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/admin";
import { loadSettings, saveSettings } from "@/lib/settings";
import { ownImage } from "@/lib/images";
import { notifyProduct } from "@/lib/notify";
import { merchantOpenFor, loadMerchant } from "@/lib/merchant";
import { loadProduct, merchantStage, canEditProduct } from "@/lib/market";
import {
  typesOf, PRODUCT_EDITABLE, MAX_IMAGES, PRICE_MIN, PRICE_MAX, PARCEL_SIZES, POST_FROM, needsPost,
} from "@/lib/market-shared";

async function me() {
  const user = await getUser();
  if (!user) redirect("/login?next=/market/new");
  if (needsName(user)) redirect("/profile/edit");
  if (user.is_bot || !(await merchantOpenFor(user))) redirect("/");
  await ensureSchema();
  return user;
}

const txt = (f, k, n) => String(f.get(k) || "").replace(/\r/g, "").trim().slice(0, n);
const int = (f, k) => {
  const v = String(f.get(k) || "").replace(/[\s,'’]/g, "");
  return /^\d+$/.test(v) ? Number(v) : null;
};

// Маягтыг уншиж, талбар бүрийн алдааг цуглуулна. strict: редакц руу илгээх үед бүгд заавал.
async function readProduct(f, userId, strict, p = null) {
  const e = {};
  const title = txt(f, "title", 120);
  const types = typesOf(await loadSettings());
  const rawType = String(f.get("type") || "");
  // Одоогийн ангилал эсвэл бүтээгдэхүүний хуучин (устгагдсан) ангилал
  const type = types.some((t) => t.name === rawType) || (p?.type && p.type === rawType) ? rawType : null;
  const description = txt(f, "description", 3000);
  const ids = [];
  for (const raw of f.getAll("image_ids").slice(0, MAX_IMAGES)) {
    // Өмнө нь хавсаргасан зураг хэвээр үлдэнэ (сэтгүүлийн бүтээгдэхүүнийг өөр хүн оруулсан байж болно)
    const id = p?.image_ids?.includes(Number(raw)) ? Number(raw) : await ownImage(userId, raw);
    if (id && !ids.includes(id)) ids.push(id);
  }
  const price = int(f, "price");
  const stock = int(f, "stock");
  const wRaw = String(f.get("weight") || "").replace(",", ".").trim();
  const weight = /^\d+(\.\d+)?$/.test(wRaw) ? Math.round(Number(wRaw) * 1000) / 1000 : null;
  const size = PARCEL_SIZES.some(([k]) => k === f.get("size")) ? String(f.get("size")) : null;
  const from = POST_FROM.includes(String(f.get("from"))) ? String(f.get("from")) : null;
  const returnPolicy = txt(f, "return_policy", 1000) || null;
  // Сэтгүүлийн дугаар: онлайн унших үнэ (0 = үнэгүй)
  const online = p?.magazine && p.kind === "item" && p.issue_id ? int(f, "online_price") : null;
  if (online !== null && online > PRICE_MAX) e.online = `Үнэ ${PRICE_MAX.toLocaleString("en-US")}₮-өөс ихгүй байна`;
  const post = needsPost(type, types);

  if (title && title.length < 3) e.title = "Нэр хэт богино байна";
  if (price !== null && (price < PRICE_MIN || price > PRICE_MAX)) e.price = `Үнэ ${PRICE_MIN.toLocaleString("en-US")}–${PRICE_MAX.toLocaleString("en-US")}₮ хооронд байна`;
  if (stock !== null && stock > 100000) e.stock = "Тоо ширхэг хэт их байна";
  if (weight !== null && (weight < 0.01 || weight > 30)) e.weight = "Жин 0.01–30 кг хооронд байна";
  if (strict) {
    if (!title) e.title = "Бүтээгдэхүүний нэрээ бичнэ үү";
    if (!type) e.type = "Төрлөө сонгоно уу";
    if (description.length < 30) e.description = "Тайлбараа дор хаяж 30 тэмдэгтээр бичнэ үү";
    // Сэтгүүлийн дугаар, багц нь нүүр зурагтай, гишүүнчлэл «12 сар» тэмдэгтэй тул зураг заавал биш
    if (!ids.length && !p?.issue_id && !["bundle", "membership"].includes(p?.kind)) e.images = "Дор хаяж 1 зураг оруулна уу";
    if (price === null) e.price = e.price || "Үнээ бичнэ үү";
    // Багцын үлдэгдлийг доторх бүтээгдэхүүнээс тооцно; гишүүнчлэлд хоосон = хязгааргүй
    if ((!p || p.kind === "item") && (stock === null || stock < 1)) e.stock = e.stock || "Борлуулах тоо ширхэгээ бичнэ үү";
    if (post) {
      if (weight === null) e.weight = e.weight || "Илгээмжийн жинг бичнэ үү";
      if (!size) e.size = "Хайрцгийн хэмжээг сонгоно уу";
      if (!from) e.from = "Илгээх аймаг, хотоо сонгоно уу";
    }
  }
  const delivery = post ? { method: "ubcab", weight, size, from } : { method: "digital" };
  return { e, row: { title, type, description, ids, price, stock, delivery, returnPolicy, online: e.online ? null : online } };
}

// Хадгалах (ноорог) эсвэл редакц руу илгээх. Илгээхийн өмнө мерчантын гэрээ баталгаажсан байх ёстой.
export async function saveProduct(prev, f) {
  const user = await me();
  const pid = Number(f.get("pid")) || 0;
  const submit = f.get("intent") === "submit";
  let p = null;
  if (pid) {
    p = await loadProduct(pid);
    const mine = canEditProduct(user, p);
    if (!mine) return { error: "Бүтээгдэхүүн олдсонгүй" };
    if (!PRODUCT_EDITABLE.includes(p.status)) return { error: "Редакц шалгаж байх үед засах боломжгүй" };
  }
  const { e, row: r } = await readProduct(f, user.id, submit, p);
  if (p?.kind === "bundle") r.stock = null;
  if (Object.keys(e).length && submit) return { error: "Улаанаар тэмдэглэсэн талбарыг засна уу", errors: e };
  // Ноорогт буруу утгыг хадгалахгүй
  if (e.price) r.price = null;
  if (e.stock) r.stock = null;
  if (e.weight) r.delivery.weight = null;
  // Нийтлэгдсэн бүтээгдэхүүнийг засвал дахин шалгуулна (ноорог болж маркетаас түр алга болно)
  const status = p?.status === "revision_required" ? "revision_required" : "draft";
  let id = pid;
  // Сэтгүүлийн бүтээгдэхүүн: эзэн мерчант эсвэл супер админ хадгалахад нийтлэгдсэн хэвээр, «Нийтлэх»-д шууд нийтлэгдэнэ
  if (p?.magazine) {
    const st = submit ? "published" : p.status === "published" ? "published" : "draft";
    await sql`UPDATE products SET title = ${r.title}, type = ${r.type}, description = ${r.description}, image_ids = ${r.ids}, price = ${r.price}, stock = ${r.stock},
                delivery = ${JSON.stringify(r.delivery)}::jsonb, return_policy = ${r.returnPolicy}, status = ${st},
                published_at = CASE WHEN ${st} = 'published' THEN COALESCE(published_at, now()) ELSE published_at END, reviewed_by = ${user.id}, updated_at = now()
              WHERE id = ${pid}`;
    // Сэтгүүлийн үнэ, тайлбарын цорын ганц эх сурвалж нь Маркет: дугаарын хэвлэмэл, онлайн үнэ, тайлбарыг энд шинэчилнэ
    if (p.kind === "item" && p.issue_id) {
      await sql`UPDATE magazine_issues SET print_price = COALESCE(${r.price}::int, print_price), price_mnt = COALESCE(${r.online}::int, price_mnt),
                  body = ${r.description || null}, updated_at = now() WHERE id = ${p.issue_id}`;
      revalidatePath("/magazine", "layout");
      revalidatePath("/admin/magazine", "layout");
      revalidatePath("/");
    }
    await audit({ actorId: user.id, category: "merchant", action: `Сэтгүүлийн бүтээгдэхүүн ${submit ? "нийтэлсэн" : "хадгалсан"}: ${r.title}`, targetType: "product", targetId: pid });
    // Сэтгүүлийн мерчант үнэ, үлдэгдэл зэргийг өөрчилбөл супер админд мэдэгдэнэ
    if (!isSuperAdmin(user)) {
      const was = [p.price, p.stock].join("/"), now = [r.price, r.stock].join("/");
      const onl = r.online !== null && r.online !== p.onlinePrice ? `, онлайн ${r.online.toLocaleString("en-US")}₮` : "";
      await notifyProduct({ to: "super", kind: "product_edit", actorId: user.id, productId: pid,
        note: `${r.title}${was !== now ? ` · үнэ ${(r.price ?? 0).toLocaleString("en-US")}₮${r.stock != null ? `, үлдэгдэл ${r.stock}` : ""}` : ""}${onl}` });
    }
    revalidatePath("/market", "layout");
    if (submit) redirect(`/market/${pid}?ok=${encodeURIComponent("Маркетад нийтэллээ")}`);
    return { ok: "Хадгалагдлаа", errors: e };
  }
  if (p) {
    await sql`UPDATE products SET title = ${r.title}, type = ${r.type}, description = ${r.description}, image_ids = ${r.ids}, price = ${r.price}, stock = ${r.stock},
                delivery = ${JSON.stringify(r.delivery)}::jsonb, return_policy = ${r.returnPolicy}, status = ${status}, updated_at = now()
              WHERE id = ${pid} AND user_id = ${user.id}`;
  } else {
    const [n] = await sql`INSERT INTO products (user_id, title, type, description, image_ids, price, stock, delivery, return_policy)
                          VALUES (${user.id}, ${r.title}, ${r.type}, ${r.description}, ${r.ids}, ${r.price}, ${r.stock}, ${JSON.stringify(r.delivery)}::jsonb, ${r.returnPolicy})
                          RETURNING id`;
    id = n.id;
  }
  const edit = `/market/${id}/edit`;
  revalidatePath("/market");
  if (!submit) {
    if (!pid) redirect(`${edit}?ok=${encodeURIComponent("Ноорог хадгалагдлаа")}`);
    return { ok: `Ноорог хадгалагдлаа${Object.keys(e).length ? ". Улаанаар тэмдэглэсэн талбарыг засна уу" : ""}`, errors: e };
  }

  // Мерчантын гэрээ: бөглөөгүй бол гэрээний алхам руу
  const m = await loadMerchant({ userId: user.id });
  const stage = merchantStage(m);
  if (stage === "blocked") return { error: "Таны борлуулах эрх түдгэлзсэн байна. Мерчант хэсгээс дэлгэрэнгүйг харна уу" };
  if (stage !== "ready") redirect(`${edit}?step=agreement#agreement`);

  const [done] = await sql`UPDATE products SET status = 'pending_review', merchant_id = ${m.id}, submitted_at = now(), review_note = NULL, updated_at = now()
                           WHERE id = ${id} AND user_id = ${user.id} AND status = ANY(${PRODUCT_EDITABLE}) RETURNING id`;
  if (!done) return { error: "Одоогийн төлөвт илгээх боломжгүй" };
  await notifyProduct({ to: "staff", kind: "product_new", actorId: user.id, productId: id, note: r.title });
  await audit({ actorId: user.id, category: "merchant", action: `Бүтээгдэхүүн редакц руу илгээсэн: ${r.title}`, targetType: "product", targetId: id });
  revalidatePath("/admin/products");
  redirect(`/market/${id}?ok=${encodeURIComponent("Редакц руу илгээлээ. Шалгаж нийтлэхэд мэдэгдэл очно")}`);
}

// Эзэн нь бүтээгдэхүүнээ маркетаас авах (нуух) эсвэл ноорог устгах
export async function ownerProduct(f) {
  const user = await me();
  const id = Number(f.get("pid")) || 0;
  const act = String(f.get("act"));
  const p = await loadProduct(id);
  if (!canEditProduct(user, p)) redirect("/market?tab=mine");
  if (act === "hide" && p.status === "published") {
    await sql`UPDATE products SET status = 'hidden', updated_at = now() WHERE id = ${id}`;
    revalidatePath("/market");
    redirect(`/market/${id}/edit?ok=${encodeURIComponent("Маркетаас авлаа. Засаад дахин илгээж болно")}`);
  }
  // Сэтгүүлийн бүтээгдэхүүнийг зөвхөн супер админ устгана
  if (act === "delete" && ["draft", "rejected", "hidden", "revision_required"].includes(p.status) && (!p.magazine || isSuperAdmin(user))) {
    await sql`DELETE FROM products WHERE id = ${id}`;
    if (p.magazine) await sql`UPDATE products SET bundle_ids = array_remove(bundle_ids, ${id}) WHERE kind = 'bundle'`;
    revalidatePath("/market");
    redirect(`/market?tab=mine&ok=${encodeURIComponent("Устгалаа")}`);
  }
  redirect(`/market/${id}/edit`);
}

// Супер админ: сэтгүүлийн шинэ дугааруудаас бүтээгдэхүүн үүсгэнэ (сэтгүүлийн мерчантад харьяална)
export async function seedPlatform() {
  const user = await me();
  if (!isSuperAdmin(user)) redirect("/market");
  const { seedPlatformProducts } = await import("@/lib/market");
  const n = await seedPlatformProducts();
  await audit({ actorId: user.id, category: "merchant", action: `Сэтгүүлийн бүтээгдэхүүн үүсгэсэн: ${n}` });
  revalidatePath("/admin/products");
  redirect(`/admin/products?st=published&ok=${encodeURIComponent(n ? `${n} бүтээгдэхүүнийг маркетад нийтэллээ` : "Шинээр нийтлэх дугаар алга")}`);
}

// Мерчант: тохирох ангилал байхгүй бол шинэ ангилал нэмэх хүсэлт илгээнэ (супер админ Админ > Маркет > Ангилал дээр шийднэ)
export async function requestProductType(f) {
  const user = await me();
  const back = String(f.get("back") || "/market/new").startsWith("/market") ? String(f.get("back")) : "/market/new";
  const name = String(f.get("name") || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const note = String(f.get("note") || "").replace(/\s+/g, " ").trim().slice(0, 300) || null;
  const go = (k, m) => redirect(`${back}${back.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);
  if (name.length < 2) go("error", "Ангиллын нэрээ бичнэ үү");
  const s = await loadSettings();
  const reqs = s.typeRequests || [];
  if (typesOf(s).some((t) => t.name.toLowerCase() === name.toLowerCase())) go("error", `«${name}» ангилал аль хэдийн байна`);
  if (reqs.filter((r) => r.userId === user.id).length >= 3) go("error", "Таны илгээсэн 3 хүсэлт шийдэгдэхийг хүлээж байна");
  if (reqs.some((r) => r.name.toLowerCase() === name.toLowerCase())) go("ok", "Ийм ангилал нэмэх хүсэлт аль хэдийн ирсэн байна");
  const r = { id: `${Date.now()}${user.id}`, name, note, userId: user.id, who: `${user.initial}.${user.first_name}`, at: new Date().toISOString() };
  await saveSettings({ ...s, typeRequests: [...reqs, r].slice(-50) });
  await notifyProduct({ to: "super", kind: "product_type_req", actorId: user.id, productId: null, note: name });
  go("ok", "Ангилал нэмэх хүсэлт илгээлээ. Шийдвэрлэмэгц мэдэгдэл очно");
}

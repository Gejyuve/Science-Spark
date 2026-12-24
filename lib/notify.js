import { sql } from "./db";
import { SITE_OF } from "@/lib/brand";

// Хэрэглэгчид мэдэгдэл үүсгэнэ. Өөрөө өөртөө мэдэгдэл явуулахгүй.
// once: ижил хүнээс ижил контентод ирэх ижил мэдэгдлийг давтахгүй (оч буцааж дахин өгөх гэх мэт)
export async function notify({ userId, kind, actorId = null, postId = null, note = null, clubId = null, videoId = null, magId = null, once = false }) {
  if (!userId || userId === actorId) return;
  try {
    if (once) {
      await sql`INSERT INTO notifications (user_id, kind, actor_id, post_id, note, club_id)
                SELECT ${userId}, ${kind}, ${actorId}, ${postId}, ${note}, ${clubId}
                WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = ${userId} AND kind = ${kind}
                  AND actor_id IS NOT DISTINCT FROM ${actorId}::int AND post_id IS NOT DISTINCT FROM ${postId}::int AND note IS NOT DISTINCT FROM ${note}::text)`;
    } else {
      await sql`INSERT INTO notifications (user_id, kind, actor_id, post_id, note, club_id, video_id, mag_id)
                VALUES (${userId}, ${kind}, ${actorId}, ${postId}, ${note}, ${clubId}, ${videoId}, ${magId})`;
    }
  } catch (e) {
    // Мэдэгдэл бүтэлгүйтсэн ч үндсэн үйлдлийг зогсоохгүй
  }
}

// Идэвхтэй бүх клубийн удирдагчид нэг дор мэдэгдэнэ (exceptClub - өөрийн клубт явуулахгүй)
// Шинэ даалгаврыг биелүүлэх эрхтэй ЕБС-ийн клубийн удирдагчдад л мэдэгдэнэ (Клубүүдийн код)
export async function notifyClubLeaders({ kind, actorId = null, postId = null, exceptClub = null }) {
  try {
    await sql`INSERT INTO notifications (user_id, kind, actor_id, post_id, club_id)
              SELECT c.leader_id, ${kind}, ${actorId}, ${postId}, c.id FROM clubs c
              WHERE c.kind = 'club' AND c.status = 'active' AND c.leader_id IS NOT NULL AND c.club_type = 'ЕБС'
                AND c.id IS DISTINCT FROM ${exceptClub}::int AND c.leader_id IS DISTINCT FROM ${actorId}::int`;
  } catch (e) {}
}

// Клуб, байгууллагыг дагагч бүрт нэг дор мэдэгдэнэ (ботуудад биш)
export async function notifyClubFollowers({ clubId, kind, postId = null }) {
  try {
    await sql`INSERT INTO notifications (user_id, kind, post_id, club_id)
              SELECT f.user_id, ${kind}, ${postId}, ${clubId} FROM club_follows f JOIN users u ON u.id = f.user_id
              WHERE f.club_id = ${clubId} AND NOT u.is_bot`;
  } catch (e) {}
}

// Редакцын бүх гишүүнд (админ, супер админ) нэг дор мэдэгдэнэ
export async function notifyStaff({ kind, actorId = null, note = null, clubId = null, postId = null }) {
  try {
    await sql`INSERT INTO notifications (user_id, kind, actor_id, note, club_id, post_id)
              SELECT u.id, ${kind}, ${actorId}, ${note}, ${clubId}, ${postId} FROM users u
              WHERE u.role IN ('admin', 'superadmin') AND NOT u.is_bot AND u.id IS DISTINCT FROM ${actorId}::int`;
  } catch (e) {}
}

export async function unreadCount(userId) {
  if (!userId) return 0;
  try {
    const r = await sql`SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = ${userId} AND read_at IS NULL`;
    return r[0].n;
  } catch (e) {
    return 0;
  }
}

export const NOTIFY_TEXT = {
  welcome: "-д тавтай морил! Профайлаа бүрэн бөглөж оч цуглуулаад, анхны асуулт, бодролоо хуваалцаарай",
  email_ok: ": таны и-мэйл хаяг баталгаажиж, бүртгэл идэвхжлээ. Одоо профайлаа бөглөөд эхлээрэй",
  pw_changed: ": таны нууц үг солигдлоо. Та өөрөө солиогүй бол «Нууц үгээ мартсан уу?» хэсгээр даруй шинэчилнэ үү",
  approved: "таны нийтлэлийг баталлаа",
  rejected: "таны нийтлэлийг засвар хийхээр буцаалаа",
  approved_edited: "таны нийтлэлийг засварлаж нийтэллээ. Засварыг профайлын «Редакцаас хариу ирсэн» хэсгээс харж, санал нийлэхгүй бол гомдол гаргаж болно",
  complaint_ok: "таны гомдлыг хүлээн авч шийдвэрлэлээ",
  complaint_no: "таны гомдлыг шалгаад өөрчлөлт хийх шаардлагагүй гэж үзлээ",
  help_new: "Тусламж хэсгээс редакцад хандлаа",
  help_ok: "таны Тусламж хэсгээс илгээсэн хүсэлтийг хүлээн авч шийдвэрлэлээ. Баярлалаа!",
  help_no: "таны Тусламж хэсгээс илгээсэн хүсэлтийг шалгаад хариу өглөө",
  removed: "таны нийтлэлийг нуулаа",
  deleted: "таны контентыг нэг мөсөн устгалаа",
  comment: "таны нийтлэлд сэтгэгдэл бичлээ",
  reply: "таны сэтгэгдэлд хариулт бичлээ",
  logic_ok: "таны мэдэгдсэн логик алдааг шийдвэрлэлээ. Баярлалаа!",
  logic_no: "таны логик алдааны мэдэгдлийг шалгаад алдаа олдсонгүй гэж үзлээ",
  follow: "таныг дагаж эхэллээ",
  term_ok: "таны нэмсэн үгийг баталж Толь-д орууллаа 🎉",
  term_no: "таны нэмсэн үгийг энэ удаад батлаагүй",
  term_edit: "таны нэмсэн үгийн тайлбарыг засварлалаа",
  cat_ok: "таны санал болгосон ангиллыг Мод-нд нэмлээ 🎉",
  cat_no: "таны ангиллын саналыг энэ удаад хүлээж аваагүй",
  catrep_ok: "таны мэдэгдсэн ангиллын алдааг шийдвэрлэлээ. Баярлалаа!",
  restored: "таны нуусан нийтлэлийг сэргээж дахин нийтэллээ",
  comment_removed: "таны сэтгэгдлийг сайтын дүрэмд нийцээгүй тул устгалаа",
  spark: "таны нийтлэлд оч өглөө ⚡",
  comment_spark: "таны сэтгэгдэлд оч өглөө ⚡",
  admin_on: "танд редакцын админы эрх нээлээ. Шинжлэх ухааны контентыг хамтдаа чанартай байлгацгаая!",
  admin_off: "таны редакцын админы эрхийг хаалаа. Хамтран ажилласанд баярлалаа",
  restricted: "таны эрхийг хязгаарлалаа. Одоогоор нийтлэл, сэтгэгдэл бичих, оч өгөх боломжгүй",
  unrestricted: "таны эрхийн хязгаарлалтыг цуцаллаа. Дахин тавтай морил!",
  unflagged: "таны профайлыг устгах дарааллаас гаргаж, эрхийг тань сэргээлээ",
  points_adj: "таны очийг өөрчиллөө",
  task_new: "клубүүдэд шинэ даалгавар нэмлээ. Клубээрээ биелүүлж, оч цуглуулаарай",
  task_done: "таны клубийн нэмсэн даалгаврыг биелүүлж тайлагналаа. Даалгаврын очны хувь танай клубт орлоо 🎉",
  task_club: "клубийн нэрээр даалгавар нэмлээ. Таны зөвшөөрлийг хүлээж байна, зөвшөөрвөл редакц руу илгээгдэнэ",
  task_club_ok: "таны нэмсэн даалгаврыг зөвшөөрч редакц руу илгээлээ",
  task_club_no: "таны нэмсэн даалгаврыг засвар хийхээр буцаалаа",
  club_invite: "таныг клубийн удирдах зөвлөлд урилаа",
  club_join: "таны клубт нэгдлээ",
  club_request: "таны клубт нэгдэх хүсэлт илгээлээ",
  club_ok: "таны клубт нэгдэх хүсэлтийг зөвшөөрлөө 🎉",
  club_no: "таны клубт нэгдэх хүсэлтийг энэ удаад зөвшөөрсөнгүй",
  club_removed: "таныг клубийн гишүүнчлэлээс хаслаа",
  club_left: "таны клубээс гарлаа",
  club_lead_offer: "таныг клубийн шинэ удирдагч болгох санал илгээлээ",
  club_lead_ok: "клубийн удирдагчийн эрхийг хүлээн авлаа. Та одоо удирдах зөвлөлийн гишүүн",
  club_lead_no: "клубийн удирдагч болох саналаас татгалзлаа",
  tip: "таныг урамшууллаа. Таны бичсэн зүйл хэн нэгэнд урам өгчээ 🎉",
  prize: "та сарын шилдэг бичээчдийн тоонд орж шагнал хүртлээ 🎉",
  pay_no: "таны төлбөрийн хүсэлтийг цуцаллаа. Төлбөр шилжүүлсэн бол Санхүүгийн хэсэгт хандана уу",
  pay_in: "QPay-ээр төлбөр төллөө. Автоматаар баталгаажсан",
  pay_ok: "таны дэмжлэгийг хүлээн авлаа. Шинжлэх ухааныг дэмжсэнд баярлалаа!",
  premium_ok: "та Дэмжигч боллоо. Шинжлэх ухааны бичээчид, залуу судлаачдыг дэмжсэнд баярлалаа!",
  topup_ok: "таны хэтэвчийг цэнэглэлээ. Одоо асуултдаа шагнал тавьж, мэдлэгээ хуваалцсан хүмүүсийг урамшуулах боломжтой 🏆",
  withdraw_ok: "таны хэтэвчээс татах хүсэлтийг шилжүүллээ",
  withdraw_no: "таны хэтэвчээс татах хүсэлтийг буцаалаа",
  edited: "таны контентыг засварлалаа. Засвар бүр контентын түүхэнд харагдана",
  merged: "таны контентыг төстэй агуулгатай контенттой нэгтгэлээ. Таны нэр бичээчдийн жагсаалтад үлдэнэ",
  warning: "танд сануулга өглөө. Дахин сануулга авбал профайл устгагдана",
  bounty_won: "таны хариултыг сонгож, асуултын шагналыг олголоо 🎉",
  referral: `${SITE_OF} тухай танаас сонсоод нэгдлээ. Мэдлэг түгээсэнд баярлалаа, танд урамшууллын оч олгогдлоо 🎉`,
  bot_post: "нэрээр автомат даалгавар нийтлэл бичиж редакц руу илгээлээ. Уншиж засаад, ковер зургийг нь нэмнэ үү",
  earned: ": таны хуваалцсан контент нийтлэгдэж оч авлаа ✦",
  limit: ": өнөөдрийн хуваалцах хязгаартаа хүрлээ. Маргааш дахин нээгдэнэ, эсвэл Дэмжигч болж илүү ихийг хуваалцаарай ⚡",
  video_ready: ": таны оруулсан видео боловсруулагдаж, үзэхэд бэлэн боллоо 🎬",
  video_error: ": таны оруулсан видеог боловсруулж чадсангүй. Устгаад дахин оруулна уу",
  video_new: ": шинэ видео нэмэгдлээ. Дэмжигчийн сарын эрхээрээ нээж үзэх боломжтой 🎬",
  mag_new: ": сэтгүүлийн шинэ дугаар гарлаа. Эхний хуудсуудыг үнэгүй уншаад, бүтнээр нь онлайнаар уншаарай 📖",
  mag_order: "сэтгүүлийн биет хувь захиаллаа. Хүргэлтэд өгнө үү",
  mag_req: "дараагийн дугаарт байршуулах хүсэлт илгээлээ",
  mag_join: "сэтгүүлийн дараагийн дугаарт оролцох санал илгээлээ",
  mag_order_sent: "таны захиалсан сэтгүүл хүргэлтэд гарлаа 🚚",
  mag_order_done: "таны захиалсан сэтгүүл хүргэгдлээ. Сайхан уншаарай!",
  mag_gift_done: "таны бэлэглэсэн сэтгүүл хүргэгдлээ. Шинжлэх ухааныг түгээсэнд баярлалаа! 🎁",
  mag_wish_new: "сэтгүүл бэлгэнд авах хүсэлт бүртгүүллээ",
  mag_wish_gifted: ": таны сэтгүүл бэлгэнд авах хүсэлтэд хэн нэгэн бэлэг илгээлээ. Удахгүй хүргэгдэнэ 🎁",
  mag_wish_done: ": таны хүсэлтээр бэлэглэсэн сэтгүүл хүргэгдлээ. Сайхан уншаарай! 📖",
  mag_wish_hidden: "таны сэтгүүл бэлгэнд авах хүсэлтийг нийтээс нууллаа",
  mag_order_paid: ": сэтгүүлийн захиалгын төлбөр орлоо. Захиалга хүргэлтэд бүртгэгдлээ",
  mag_order_pre: ": урьдчилсан захиалгын төлбөр орлоо. Сэтгүүл хэвлэгдсэн даруйд хамгийн түрүүнд таны гарт хүргэнэ 📦",
  mag_order_ready: "таны урьдчилан захиалсан сэтгүүл хэвлэгдэж, хүргэлтэд бүртгэгдлээ 🚚",
  mag_spark: ": сэтгүүл захиалж шинжлэх ухааныг дэмжсэнд +250 оч ✦",
  mag_order_cancel: "таны сэтгүүлийн захиалгыг цуцалж, төлсөн мөнгийг хэтэвчинд тань буцаалаа",
  mag_order_fail: "UBCab Express таны сэтгүүлийг хүргэж чадсангүй. UBCab Express тантай холбогдож дахин хүргэнэ",
  mag_ship_fail: "UBCab Express сэтгүүлийн захиалгыг хүргэж чадсангүй. UBCab Express хүлээн авагчтай холбогдож дахин хүргэнэ",
  mag_req_ok: "таны сэтгүүлд байршуулах хүсэлтийг хүлээн авлаа. Удахгүй тантай холбогдоно",
  mag_req_no: "таны сэтгүүлд байршуулах хүсэлтийг энэ удаад хүлээн авах боломжгүй боллоо",
  mag_req_done: "таны хүсэлтээр бэлтгэсэн нийтлэл, зар сэтгүүлд нийтлэгдлээ 🎉",
  merchant_new: "мерчант болох хүсэлт илгээлээ. Шалгаж шийдвэрлэнэ үү",
  merchant_bank: "мерчантын шинэ банкны данс баталгаажуулахаар илгээлээ",
  merchant_ok: "таны мерчантын бүртгэлийг баталгаажууллаа. Дараагийн алхамд мерчантын гэрээ байгуулна 🎉",
  merchant_fix: "таны мерчантын бүртгэлд засвар хийхийг хүслээ",
  merchant_no: "таны мерчант болох хүсэлтийг энэ удаад хүлээн авах боломжгүй боллоо",
  merchant_suspended: "таны борлуулах эрхийг түр түдгэлзүүллээ",
  merchant_reinstated: "таны борлуулах эрхийг сэргээлээ",
  merchant_terminated: "таны мерчантын гэрээг дуусгавар болголоо",
  merchant_bank_ok: "таны шинэ банкны дансыг баталгаажууллаа",
  merchant_bank_no: "таны шинэ банкны данснаас татгалзлаа",
  agreement_signed: "мерчантын гэрээг баталгаажууллаа. Платформын нэрийн өмнөөс баталгаажуулна уу",
  agreement_ready: "мерчантын гэрээ бэлэн боллоо. Уншаад баталгаажуулна уу",
  agreement_active: "таны мерчантын гэрээг баталгаажууллаа. Гэрээ хүчин төгөлдөр боллоо",
  product_new: "маркетад бүтээгдэхүүн байршуулахаар илгээлээ",
  club_new: "шинэ клуб бүртгүүллээ",
  org_new: "шинэ байгууллага бүртгүүллээ",
  product_ok: "таны бүтээгдэхүүнийг маркетад нийтэллээ 🎉",
  product_fix: "таны бүтээгдэхүүнд засвар хийхийг хүслээ",
  product_no: "таны бүтээгдэхүүнийг нийтлэх боломжгүй боллоо",
  product_hidden: "таны бүтээгдэхүүнийг маркетаас түр нууллаа",
  product_edit: "сэтгүүлийн бүтээгдэхүүнийг заслаа",
  product_soldout: ": сэтгүүлийн үлдэгдэл дууслаа. Цаашдын захиалга урьдчилсан захиалга болно. Үлдэгдлийг Маркетаас нэмнэ үү",
  product_price: "сэтгүүлийн шинэ дугаарыг нийтэлж, маркетад ноорог бүтээгдэхүүн үүслээ. Үнэ, тайлбарыг нь оруулж нийтэлнэ үү",
  product_type_req: "маркетад шинэ ангилал нэмэх хүсэлт илгээлээ",
  product_type_ok: "таны хүссэн ангиллыг маркетад нэмлээ",
  product_type_no: "таны ангилал нэмэх хүсэлтээс татгалзлаа",
  ticket_ok: ": тасалбар тань баталгаажлаа. Орохдоо «Миний тасалбар» хэсгээс QR кодоо үзүүлнэ үү 🎟️",
  ticket_sold: "таны эвентийн тасалбар авлаа",
  ticket_soldout: ": таны эвентийн тасалбар дууслаа",
  ticket_cancel: ": эвент цуцлагдсан тул тасалбарыг тань цуцаллаа. Төлсөн мөнгө хэтэвчинд тань буцаж орлоо",
  ticket_cancel_staff: "эвентээ цуцалж, тасалбарын мөнгийг худалдан авагчдын хэтэвчинд буцаалаа",
  world_new: "мэдээний товчлолыг хянуулахаар илгээлээ. Эх мэдээтэй тулгаж шалгаад нийтэлнэ үү",
  world_post: "шинэ мэдээ нийтлэгдлээ",
  world_live: "мэдээ таны товлосон цагт нийтлэгдлээ",
  ticket_soon: ": маргааш таны тасалбартай эвент болно. QR кодоо бэлэн байлгаарай 🎟️",
  referral_club: `${SITE_OF} тухай танай клуб, байгууллагаас сонсоод нэгдлээ. Урамшууллын оч нь дансанд тань орлоо 🎉`,
};

// Мэдэгдлийн ангилал (хуудасны табууд)
export const NOTIF_TABS = [
  ["", "Бүгд"],
  ["unread", "Уншаагүй"],
  ["posts", "Нийтлэл"],
  ["questions", "Асуулт"],
  ["review", "Хяналт"],
  ["system", "Систем"],
];
// Сайтаас автоматаар ирэх мэдэгдэлд сайтын нэрийг (SITE_NAME) гэж харуулна
export const FROM_SITE = ["welcome", "product_soldout", "email_ok", "pw_changed", "limit", "earned", "video_ready", "video_error", "video_new", "mag_new", "mag_order_fail", "mag_ship_fail", "mag_order_paid", "mag_order_pre", "mag_spark", "mag_wish_gifted", "mag_wish_done", "ticket_ok", "ticket_soldout", "ticket_cancel", "ticket_soon"];
// Редакцаас ирэх мэдэгдэлд хүний нэр биш "Редакц" гэж харуулна
export const FROM_EDITORS = ["prize", "pay_ok", "pay_no", "restored", "comment_removed", "admin_on", "admin_off", "restricted", "unrestricted", "unflagged", "points_adj", "premium_ok", "topup_ok", "withdraw_ok", "withdraw_no", "cat_ok", "cat_no", "catrep_ok", "term_ok", "term_no", "term_edit", "removed", "deleted", "logic_ok", "logic_no", "complaint_ok", "complaint_no", "help_ok", "help_no", "warning", "edited", "merged", "mag_order_sent", "mag_order_ready", "mag_order_done", "mag_gift_done", "mag_order_cancel", "mag_wish_hidden", "mag_req_ok", "mag_req_no", "mag_req_done", "merchant_ok", "merchant_fix", "merchant_no", "merchant_suspended", "merchant_reinstated", "merchant_terminated", "merchant_bank_ok", "merchant_bank_no", "agreement_ready", "agreement_active", "product_ok", "product_fix", "product_no", "product_hidden", "product_type_ok", "product_type_no"];

export async function listNotifications(userId, { tab = "", before = null, limit = 30 } = {}) {
  const b = Number(before) || 2147483647;
  return sql`
    SELECT n.id, n.kind, n.note, n.read_at, n.created_at, n.post_id, n.actor_id, n.club_id, n.video_id, n.mag_id, n.merchant_id, n.product_id,
           a.initial, a.first_name, a.avatar_id AS avatar, p.title, p.kind AS post_kind, nc.name AS club_name, nc.logo_id AS club_logo,
           EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${userId} AND f.followee_id = n.actor_id) AS following_back
    FROM notifications n
    LEFT JOIN users a ON a.id = n.actor_id
    LEFT JOIN posts p ON p.id = n.post_id
    LEFT JOIN clubs nc ON nc.id = n.club_id
    WHERE n.user_id = ${userId} AND n.id < ${b}
      AND (
        ${tab} = ''
        OR (${tab} = 'unread' AND n.read_at IS NULL)
        OR (${tab} = 'posts' AND p.kind IS NOT NULL AND p.kind <> 'Асуулт')
        OR (${tab} = 'questions' AND p.kind = 'Асуулт')
        OR (${tab} = 'review' AND n.kind IN ('approved', 'approved_edited', 'rejected', 'restored', 'task_club', 'task_club_ok', 'task_club_no'))
        OR (${tab} = 'system' AND n.kind IN ('removed', 'deleted', 'comment_removed', 'warning', 'restricted', 'unrestricted', 'unflagged', 'admin_on', 'admin_off', 'points_adj', 'pay_no', 'pay_in', 'edited', 'merged', 'logic_ok', 'logic_no', 'complaint_ok', 'complaint_no', 'help_new', 'help_ok', 'help_no', 'tip', 'prize', 'pay_ok', 'premium_ok', 'topup_ok', 'withdraw_ok', 'withdraw_no', 'bounty_won', 'referral', 'referral_club', 'bot_post', 'welcome', 'email_ok', 'pw_changed', 'earned', 'limit', 'video_ready', 'video_error', 'video_new', 'mag_new', 'mag_order', 'mag_req', 'mag_join', 'mag_order_sent', 'mag_order_done', 'mag_gift_done', 'mag_wish_new', 'mag_wish_gifted', 'mag_wish_done', 'mag_wish_hidden', 'mag_order_paid', 'mag_order_pre', 'mag_order_ready', 'mag_spark', 'mag_order_cancel', 'mag_order_fail', 'mag_ship_fail', 'mag_req_ok', 'mag_req_no', 'mag_req_done', 'merchant_new', 'merchant_bank', 'merchant_ok', 'merchant_fix', 'merchant_no', 'merchant_suspended', 'merchant_reinstated', 'merchant_terminated', 'merchant_bank_ok', 'merchant_bank_no', 'agreement_signed', 'agreement_ready', 'agreement_active', 'club_new', 'org_new', 'product_new', 'product_ok', 'product_fix', 'product_no', 'product_hidden', 'product_edit', 'product_price', 'product_soldout', 'product_type_req', 'product_type_ok', 'product_type_no', 'ticket_ok', 'ticket_sold', 'ticket_soldout', 'ticket_cancel', 'ticket_cancel_staff', 'ticket_soon', 'world_new', 'world_live'))
      )
    ORDER BY n.id DESC LIMIT ${limit}`;
}

// Мэдэгдэл дээр дарахад очих хаяг
export function notifTarget(n) {
  // Урилгын мэдэгдэл «Нөлөөлөл» жагсаалт руу очно (шинэ гишүүн нь хамгийн дээр)
  if (n.kind === "referral" && n.user_id) return `/u/${n.user_id}/influence`;
  if (n.kind === "referral_club" && n.club_id) return `/club/${n.club_id}/influence`;
  if (n.kind === "follow" || n.kind === "referral" || n.kind === "referral_club") return `/u/${n.actor_id}`;
  // Редакцын засвар, сануулгыг профайлын «Редакцаас хариу ирсэн» хэсэгт харж, гомдол, хариу бичнэ
  // Гомдлын хариу ч мөн тэнд гомдолтойгоо хамт харагдана
  if (n.user_id && ["approved_edited", "warning", "complaint_ok", "complaint_no", "restricted"].includes(n.kind)) return `/u/${n.user_id}?tab=replied`;
  if (n.user_id && ["unrestricted", "unflagged", "points_adj", "admin_off", "deleted"].includes(n.kind)) return `/u/${n.user_id}`;
  if (n.kind === "admin_on") return "/admin";
  if (n.kind === "welcome" || n.kind === "email_ok") return "/profile/edit";
  if (n.kind === "pw_changed") return "/profile/edit#password";
  // Тусламж хэсгийн хүсэлт: редакц «Гомдол» хэсэгт шийдвэрлэж, бичсэн хүн «Миний хүсэлтүүд»-ээс хариугаа харна
  if (n.kind === "help_new") return "/admin/logic";
  if (n.kind === "help_ok" || n.kind === "help_no") return "/help#mine";
  if (n.kind === "limit") return "/och#limits";
  // Видео: бэлэн болсон, шинэ видео үзэх хуудас руу; алдаатай бол админы видео хэсэг рүү
  if (n.kind === "video_error") return "/admin/videos";
  if (n.kind === "video_ready" || n.kind === "video_new") return n.video_id ? `/video/${n.video_id}` : "/video";
  // Сэтгүүл: шинэ дугаар уншигчийн хуудас руу; захиалга, хүсэлт супер админд Админ > Сэтгүүл, хэрэглэгчид «Миний захиалга»
  if (n.kind === "mag_new") return n.mag_id ? `/magazine/${n.mag_id}` : "/";
  if (n.kind === "mag_order" || n.kind === "mag_ship_fail") return "/admin/magazine?tab=orders";
  if (n.kind === "mag_req") return "/admin/magazine?tab=requests";
  if (n.kind === "mag_join") return "/magazine/join";
  if (n.kind.startsWith("mag_order_")) return "/magazine/mine";
  if (n.kind === "mag_spark") return "/och";
  if (n.kind === "mag_gift_done") return "/market/gift#map";
  if (n.kind.startsWith("mag_wish_")) return "/market/gift#wishes";
  if (n.kind.startsWith("mag_req_")) return "/magazine/request#mine";
  // Мерчант: супер админд шалгах хуудас, мерчантад өөрийн мерчантын хуудас
  if (n.kind === "merchant_new" || n.kind === "merchant_bank") return n.merchant_id ? `/admin/merchants/${n.merchant_id}` : "/admin/products?st=merchants";
  if (n.kind === "merchant_bank_ok" || n.kind === "merchant_bank_no") return "/merchant#bank";
  if (n.kind.startsWith("merchant_")) return "/merchant";
  if (n.kind === "agreement_signed") return n.merchant_id ? `/admin/merchants/${n.merchant_id}` : "/admin/products?st=merchants";
  if (n.kind === "agreement_active" || n.kind === "agreement_ready") return "/merchant/agreement";
  if (n.kind === "product_new") return n.product_id ? `/admin/products/${n.product_id}` : "/admin/products";
  if (n.kind === "product_type_req") return "/admin/products?st=setup";
  if (n.kind === "product_type_ok" || n.kind === "product_type_no") return "/market/new";
  if (n.kind === "product_edit") return n.product_id ? `/market/${n.product_id}` : "/admin/products?st=published";
  if (n.kind === "product_ok") return n.product_id ? `/market/${n.product_id}` : "/market";
  if (n.kind.startsWith("product_")) return n.product_id ? `/market/${n.product_id}/edit` : "/market?tab=mine";
  // Тасалбар: худалдан авагчид «Миний тасалбар», зохион байгуулагчид тасалбарын удирдлага
  if (["ticket_ok", "ticket_cancel", "ticket_soon"].includes(n.kind)) return "/tickets";
  if (["ticket_sold", "ticket_soldout", "ticket_cancel_staff"].includes(n.kind)) return n.post_id ? `/post/${n.post_id}/tickets` : "/tickets";
  if (n.kind === "pay_in") return "/admin/finance?t=tx";
  if (["tip", "prize", "pay_ok", "pay_no", "premium_ok", "topup_ok", "withdraw_ok", "withdraw_no"].includes(n.kind)) return "/wallet";
  if (["task_new", "task_done", "task_club", "task_club_ok", "task_club_no"].includes(n.kind) && n.post_id) return `/post/${n.post_id}`;
  // «Дэлхий хаана»: редакцад хянах хуудас, дагагчдад мэдээ өөрөө
  if (n.kind === "world_new") return n.post_id ? `/review/${n.post_id}` : "/admin/content?status=pending";
  if (n.kind === "world_live") return n.post_id ? `/post/${n.post_id}` : "/world";
  if (n.kind === "world_post") return n.post_id ? `/post/${n.post_id}` : "/world";
  // Шинэ клуб, байгууллага: редакцад тухайн хуудас нь нээгдэнэ (байгууллага /org/ дор)
  if (n.kind === "org_new") return n.club_id ? `/org/${n.club_id}` : "/admin/users?tab=org";
  if (n.kind === "club_new") return n.club_id ? `/club/${n.club_id}` : "/admin/users?tab=club";
  if (n.kind === "club_request") return `/club/${n.club_id}?tab=requests`;
  if (n.kind === "club_join" || n.kind === "club_left") return `/club/${n.club_id}?tab=members`;
  if (n.club_id) return `/club/${n.club_id}`;
  if (n.kind === "cat_ok" || n.kind === "cat_no" || n.kind === "catrep_ok") return "/tree";
  if (n.post_id) return `/post/${n.post_id}${["comment", "reply", "comment_spark", "comment_removed"].includes(n.kind) ? "#comments" : ""}`;
  return "/notifications";
}

// Маркетын бүтээгдэхүүний мэдэгдэл: to = "staff" (админ, супер админ) эсвэл хэрэглэгчийн id
export async function notifyProduct({ to, kind, actorId = null, productId, note = null }) {
  try {
    if (to === "super") {
      await sql`INSERT INTO notifications (user_id, kind, actor_id, note, product_id)
                SELECT u.id, ${kind}, ${actorId}, ${note}, ${productId} FROM users u
                WHERE u.role = 'superadmin' AND NOT u.is_bot AND u.id IS DISTINCT FROM ${actorId}::int`;
    } else if (to === "staff") {
      await sql`INSERT INTO notifications (user_id, kind, actor_id, note, product_id)
                SELECT u.id, ${kind}, ${actorId}, ${note}, ${productId} FROM users u
                WHERE u.role IN ('admin', 'superadmin') AND NOT u.is_bot AND u.id IS DISTINCT FROM ${actorId}::int`;
    } else if (to && to !== actorId) {
      await sql`INSERT INTO notifications (user_id, kind, actor_id, note, product_id) VALUES (${to}, ${kind}, ${actorId}, ${note}, ${productId})`;
    }
  } catch (e) {}
}

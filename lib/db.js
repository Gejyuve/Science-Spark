import { neon } from "@neondatabase/serverless";
import { quizDemoMap } from "./seatmap-shared";
import { WORLD_DETAILS, WORLD_DETAILS_2 } from "./world-details";
import { SITE_NAME } from "./brand";

// DATABASE_URL-г Vercel (Neon холболт) автоматаар өгнө.
export const sql = neon(process.env.DATABASE_URL || process.env.POSTGRES_URL);

// Бүтцийн хувилбар. Доорх STEPS-д шинэ хүснэгт, багана, индекс нэмэх бүрт 1-ээр нэмэгдүүлнэ.
// Өгөгдлийн санд хадгалсан хувилбар таарвал сервер асахад ганцхан асуулга явна.
// Vercel-ийн туршилтын (preview) хувилбарууд ч энэ санг ашигладаг. Нэг дугаарыг хоёр өөр
// өөрчлөлтөд хэзээ ч бүү ашигла: v3-ыг нэгтгээгүй PR-ийн туршилт эзэлсэн тул images.url v4-т ажиллана
// v5: премиум, мөнгөний бүртгэл (шилэн данс), хэтэвч, татан авалт, шагналын сан
// v6: шагналтай асуулт
// v7: клубийн даалгавар (posts.club_id), клубийн очны данс (club_points)
// v8: клубийн тайлан (posts.task_id)
// v9: «Хянагч» эрх хасагдсан, байсан хянагчид админ болно
// v10: сайтын тохиргоо (settings)
// v15: шинэ хэрэглэгч сайтын тухай хаанаас сонссон (referrals)
// v16: QPay нэхэмжлэх, автомат баталгаажуулалт (payment_requests.qpay_*)
// v20: супер админы удирддаг бот хаяг (users.is_bot, имэйлгүй). v19-ийг нэгтгээгүй PR-ийн туршилт эзэлсэн.
// v21: «Лаа» түвшний босго 1000 → 500 оч (хадгалсан тохиргоонд ч)
// v22: супер админы асаасан өдөр = сайт нээгдсэн 2026.10.21
// v23: профайлын хуучин «Оюунлаг бүтээгчийн дэмжигч» / «Ухаалаг загвар» сонголтыг «Оюунлаг бүтээгч» болгоно
// v24: видео (Cloudflare Stream дээр хадгална; одоогоор зөвхөн супер админд харагдана)
// v25: видео playlist, онцлох, очоор нээх, үзсэн хэсгээ хадгалах, видеоны мэдэгдэл
// v26: видео бүр нийтлэл шиг контент (posts.kind = 'Видео'), төгрөгөөр нээх үнэ
// v27: видеог юугаар нээсэн (оч, төгрөг, Дэмжигчийн сарын эрх)
// v28: сэтгүүл (дугаар, хуудасны зураг, онлайн унших эрх, биет хувь захиалга, нийтлэл/баннер байршуулах хүсэлт)
// v29: сэтгүүлийн дугаарын зохиогчийн эрх эзэмшигч
// v31: мерчантын бүртгэл (хувь хүн, байгууллага), банкны данс (түүхтэй), баримт бичиг, төлөвийн түүх.
//      v30-ыг нэгтгээгүй PR (имэйл баталгаажуулалт) эзэлсэн.
// v32: мерчантын гэрээ (хувилбар, хуулбар, hash), хоёр талын баталгаажуулалт, имэйл код, үйлчилгээний нөхцөлийн зөвшөөрөл
// v33: нэгтгээгүй PR (маркетын бүтээгдэхүүн) эзэлсэн.
// v34: и-мэйл баталгаажуулаагүй бүртгэлийн хүсэлт (pending_signups)
// v35: маркетын бүтээгдэхүүн (products), notifications.product_id. v33-ыг энэ PR-ийн preview эзэлсэн.
// v36: платформын өөрийн бүтээгдэхүүн (сэтгүүл, багц, гишүүнчлэл): products.seller, kind, issue_id, bundle_ids, months, sort
// v37: сэтгүүлийн дугаар, багцыг үнэ, 100 үлдэгдэлтэйгээр маркетад гаргана (lib/platform-sync.js)
// v38: «Ном, сэтгүүл» ангиллыг Сэтгүүл/Ном болгож, платформын гарчгийн «» болон · тэмдгийг засна
// v39: UBCab хүргэлт: magazine_orders-д овог, хороо, координат, UBCab-ийн төлөв; бүтээгдэхүүний хүргэлт mongol_post -> ubcab
// v40: сэтгүүлийн шууд (QPay) төлбөр: magazine_checkouts (зочин ч захиална), magazine_orders.paid_via, spark_at
// v41: платформын борлуулагч «Unread Media» байгууллагын профайл (супер админ удирдана)
// v42: сэтгүүлийн бүтээгдэхүүний нэр, үнэ, үлдэгдэл шинэчлэл
// v43: сэтгүүлийн захиалгад 2 дахь утас (magazine_orders.phone2)
// v44: сэтгүүл бэлэглэх: magazine_orders.gift_to (бэлэглэх газрын нэр), gift_note
// v45: багцаар бэлэглэх (magazine_orders.issue_ids), сэтгүүл бэлгэнд авах хүсэлт (magazine_wishes, magazine_orders.wish_id)
// v46: UBCab-ийн төлвийн түүх (magazine_orders.ship_log), хүргэж чадаагүй захиалга status = 'failed'
// v47: нэгтгээгүй PR-ийн preview эзэлсэн.
// v48: туршилтын «Unread Media» байгууллагыг устгаж, платформын (сэтгүүлийн) борлуулагчийг «Анрид ХХК» болгоно
// v49: платформын борлуулагчийг байгууллагын id-аар холбоно (settings.marketSellerId). Анрид ХХК нэрээ «Unread Media» болгосон.
// v50: бүтээгдэхүүн бүр мерчантаар дамжина: сэтгүүлийн бүтээгдэхүүнийг (seller = 'platform') борлуулагч байгууллагын (settings.marketSellerId) админы мерчантад харьяална
// v51: сэтгүүлийн бүтээгдэхүүний эзэн = борлуулагч байгууллагын админ (мерчантгүй байсан ч). Мерчант нь байвал холбоно.
// v52: эвентийн тасалбар (ticket_types, ticket_checkouts, tickets)
// v54: Quiz League туршилтын зураглалд 26, 27-р ширээг зурган дээрх байранд нь (нэг удаа)
// v53: ширээ, суудлын зураглал (seat_maps, tickets.seat, ticket_checkouts.seats); туршилтын «Quiz League» эвент (нэг удаа)
// v55: сэтгүүлийн үнэ, тайлбарыг зөвхөн Маркетаас засна: бүтээгдэхүүнийг одоо сайтад харагдаж буй дугаарын утгаар нэг удаа тааруулна
// v56: magazine_orders.stock_at: төлөгдсөн захиалга маркетын үлдэгдлээс хасагдсан цаг (цуцлахад буцаана)
// v57: «Оролцох»: сэтгүүлд хувь нэмэр оруулах хүсэлт (magazine_requests kind = 'join': section, rubric, title, job, link)
// v58: мерчант = байгууллага: merchants.org_id (сайтын байгууллагын профайл), одоогийн мерчантыг удирддаг байгууллагад нь холбоно
// v59: «Дэлхий хаана»: олон улсын байгууллагын албан бус мэдээний хаяг (clubs.world), ботын товчилсон мэдээ (posts.meta.world)
// v60: байгууллагын «Мэргэшсэн салбар» (clubs.specs); «Дэлхий хаана»-ны 17 байгууллагын төрөл, чиглэл, салбарыг шинэчилнэ
// v61: дунд цэг « · »-г сайтын текстээс хассан: хадгалсан профайлын сонголт (боловсрол, шашин), мэдэгдлийн тексттэй тааруулна
const SCHEMA_VERSION = 61;

// «Дэлхий хаана»-ны байгууллагуудын төрөл, үйл ажиллагааны чиглэл, мэргэшсэн салбар (хэрэглэгчийн хүснэгт, 2026-12-08), төв оффисын улс, хот
export const WORLD_INFO = [
  ["CERN", "Засгийн газар хоорондын байгууллага", "Суурь судалгаа · Судалгаа ба хөгжүүлэлт · Олон улсын хамтын ажиллагаа", "Физик · Инженерчлэл · Компьютерын шинжлэх ухаан", "Швейцарь", "Женев"],
  ["Cell", "Эрдэм шинжилгээний сэтгүүл", "Эрдэм шинжилгээний хэвлэл", "Биологи · Генетик · Анагаах ухаан", "АНУ", "Кембриж"],
  ["Colossal Biosciences", "Технологийн компани", "Судалгаа ба хөгжүүлэлт · Хэрэглээний судалгаа", "Генетик · Биотехнологи · Байгаль орчин", "АНУ", "Даллас"],
  ["ESA", "Засгийн газар хоорондын байгууллага", "Суурь судалгаа · Судалгаа ба хөгжүүлэлт · Олон улсын хамтын ажиллагаа", "Одон орон, астрофизик · Сансар судлал · Инженерчлэл · Дэлхий судлал", "Франц", "Парис"],
  ["NASA", "Төрийн байгууллага", "Суурь судалгаа · Судалгаа ба хөгжүүлэлт · Инженерчлэл, үйлдвэрлэл", "Одон орон, астрофизик · Сансар судлал · Инженерчлэл", "АНУ", "Вашингтон"],
  ["National Geographic", "Танин мэдэхүйн сэтгүүл, медиа", "Шинжлэх ухааны харилцаа · Шинжлэх ухааны сэтгүүл зүй", "Дэлхий судлал · Байгаль орчин · Биологи · Түүх · Археологи · Антропологи", "АНУ", "Вашингтон"],
  ["Nature", "Эрдэм шинжилгээний сэтгүүл", "Эрдэм шинжилгээний хэвлэл · Шинжлэх ухааны сэтгүүл зүй", "Олон салбар", "Их Британи", "Лондон"],
  ["Neuralink", "Технологийн компани", "Судалгаа ба хөгжүүлэлт · Хэрэглээний судалгаа", "Мэдрэл судлал · Инженерчлэл · Анагаах ухаан", "АНУ", "Фримонт"],
  ["New Scientist", "Танин мэдэхүйн сэтгүүл, медиа", "Шинжлэх ухааны сэтгүүл зүй", "Олон салбар", "Их Британи", "Лондон"],
  ["Phys.org", "Шинжлэх ухааны мэдээллийн сайт", "Шинжлэх ухааны сэтгүүл зүй · Шинжлэх ухааны харилцаа", "Физик · Хими · Биологи · Одон орон, астрофизик · Нанотехнологи · Дэлхий судлал", "Их Британи", "Дуглас (Мэн арал)"],
  ["Quanta Magazine", "Танин мэдэхүйн сэтгүүл, медиа", "Шинжлэх ухааны сэтгүүл зүй · Шинжлэх ухааны харилцаа", "Математик · Физик · Компьютерын шинжлэх ухаан · Биологи", "АНУ", "Нью-Йорк"],
  ["Science", "Эрдэм шинжилгээний сэтгүүл", "Эрдэм шинжилгээний хэвлэл · Шинжлэх ухааны сэтгүүл зүй", "Олон салбар", "АНУ", "Вашингтон"],
  ["ScienceAlert", "Шинжлэх ухааны мэдээллийн сайт", "Шинжлэх ухааны сэтгүүл зүй · Шинжлэх ухааны харилцаа", "Олон салбар", "Австрали", "Канберра"],
  ["ScienceDaily", "Шинжлэх ухааны мэдээллийн сайт", "Шинжлэх ухааны сэтгүүл зүй · Шинжлэх ухааны харилцаа", "Олон салбар · Анагаах ухаан · Байгаль орчин", "АНУ", "Роквилл"],
  ["Space.com", "Шинжлэх ухааны мэдээллийн сайт", "Шинжлэх ухааны сэтгүүл зүй · Шинжлэх ухааны харилцаа", "Одон орон, астрофизик · Сансар судлал", "АНУ", "Нью-Йорк"],
  ["SpaceX", "Технологийн компани", "Судалгаа ба хөгжүүлэлт · Инженерчлэл, үйлдвэрлэл · Арилжааны үйлчилгээ", "Сансар судлал · Инженерчлэл · Хиймэл оюун ухаан", "АНУ", "Старбейс"],
  ["WHO", "Засгийн газар хоорондын байгууллага", "Бодлого, зохицуулалт · Олон улсын хамтын ажиллагаа", "Нийгмийн эрүүл мэнд · Анагаах ухаан", "Швейцарь", "Женев"],
  // Хэрэглэгч 2026-12-09: Physics Today, The Lancet, Discover нэмэв
  ["Physics Today", "Танин мэдэхүйн сэтгүүл, медиа", "Шинжлэх ухааны сэтгүүл зүй · Шинжлэх ухааны харилцаа", "Физик · Одон орон, астрофизик", "АНУ", "Колледж Парк"],
  ["The Lancet", "Эрдэм шинжилгээний сэтгүүл", "Эрдэм шинжилгээний хэвлэл · Шинжлэх ухааны сэтгүүл зүй", "Анагаах ухаан · Нийгмийн эрүүл мэнд", "Их Британи", "Лондон"],
  ["Discover Magazine", "Танин мэдэхүйн сэтгүүл, медиа", "Шинжлэх ухааны сэтгүүл зүй · Шинжлэх ухааны харилцаа", "Олон салбар", "Канад", "Мидленд"],
];

// Бүх алхам IF NOT EXISTS тул дахин ажиллуулахад аюулгүй.
const STEPS = () => [
  sql`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    initial TEXT NOT NULL,
    first_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  )`,
  // Очны данс: үлдэгдлийг хадгалахгүй, бүх өөрчлөлтийг бичиж нийлбэрийг тооцно.
  sql`CREATE TABLE IF NOT EXISTS points_ledger (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS posts (
    id SERIAL PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'Нийтлэл',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS comments (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS sparks (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
  )`,
  sql`CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, followee_id)
  )`,
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published'`,
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ`,
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS review_note TEXT`,
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS subtitle TEXT`,
  // Эвент, зарлалын нэмэлт мэдээлэл (огноо, байршил, үнэ, холбоос г.м.)
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb`,
  // Админ боард: админы харах хэсгүүд, хэрэглэгч хязгаарлах, аудит лог
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS perms TEXT[] NOT NULL DEFAULT '{}'`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS restricted_at TIMESTAMPTZ`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS restrict_note TEXT`,
  sql`CREATE TABLE IF NOT EXISTS audit_log (
    id SERIAL PRIMARY KEY,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    category TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT, target_id INTEGER, target_label TEXT,
    ok BOOLEAN NOT NULL DEFAULT true,
    ip TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS audit_log_time_idx ON audit_log (created_at DESC)`,
  // Зураг: хөтөч дээр шахаж (WebP) илгээнэ, өгөгдлийн санд (v3-аас Blob-д) хадгална, /img/{id} хаягаар харуулна
  sql`CREATE TABLE IF NOT EXISTS images (
    id SERIAL PRIMARY KEY,
    owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    mime TEXT NOT NULL,
    data BYTEA NOT NULL,
    width INTEGER, height INTEGER, bytes INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS images_owner_idx ON images (owner_id, created_at DESC)`,
  // Дэлгэрэнгүй профайл (Figma: Шинэ хэрэглэгч)
  sql`CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email_public BOOLEAN NOT NULL DEFAULT false,
    gender TEXT, birth_date DATE, about TEXT,
    birth_country TEXT, birth_city TEXT, live_country TEXT, live_city TEXT,
    education TEXT, school TEXT, orcid TEXT, profession TEXT, job TEXT,
    socials JSONB NOT NULL DEFAULT '{}'::jsonb,
    origin_view TEXT, religion TEXT, belief TEXT, politics TEXT,
    agreed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_id INTEGER`,
  sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cover_id INTEGER`,
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS image_id INTEGER`,
  // Чирж тохируулахын тулд эх зураг ба байрлал
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_src INTEGER`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_pos TEXT`,
  sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cover_src INTEGER`,
  sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cover_pos TEXT`,
  // Үзсэн хүний тоо: нэг хүн (эсвэл нэг төхөөрөмж) нэг л удаа тоологдоно
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS views INTEGER NOT NULL DEFAULT 0`,
  sql`CREATE TABLE IF NOT EXISTS post_views (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    viewer TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, viewer)
  )`,
  // Хадгалсан контент (зөвхөн өөрт харагдана)
  sql`CREATE TABLE IF NOT EXISTS saves (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
  )`,
  // Логик алдааны мэдэгдэл
  sql`CREATE TABLE IF NOT EXISTS logic_reports (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    note TEXT,
    resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS logic_reports_one_open ON logic_reports (post_id, user_id) WHERE status = 'open'`,
  // Сэтгэгдэлд хариулах (мод бүтэц)
  sql`ALTER TABLE comments ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE`,
  // Хариулт (сэтгэгдэл)-д лайк дарах: нэг хүн нэг удаа
  sql`CREATE TABLE IF NOT EXISTS comment_likes (
    comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (comment_id, user_id)
  )`,
  // Хянагчийн шалгалт: оролдлого бүр, тэнцсэн бол редакцад хүсэлт очно
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS exam_reset_at TIMESTAMPTZ`,
  sql`CREATE TABLE IF NOT EXISTS exam_attempts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sample INTEGER NOT NULL,
    answers JSONB NOT NULL DEFAULT '{}'::jsonb,
    result JSONB NOT NULL DEFAULT '{}'::jsonb,
    score INTEGER NOT NULL DEFAULT 0,
    passed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS exam_attempts_user_idx ON exam_attempts (user_id, created_at DESC)`,
  // Толь: хэлэлцүүлгийн санал (1 = дэмжих, -1 = эсрэг)
  sql`CREATE TABLE IF NOT EXISTS term_votes (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vote SMALLINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
  )`,
  sql`CREATE INDEX IF NOT EXISTS posts_kind_status_idx ON posts (kind, status)`,
  // Мод: нийтлэл, мэдээний ангилал (lib/tree.js дахь зам, ж: "nat/phys/nuc")
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS category TEXT`,
  sql`CREATE INDEX IF NOT EXISTS posts_category_idx ON posts (category)`,
  // Мод: редакц баталсан нэмэлт ангилал, хэрэглэгчийн санал, ангиллын алдааны мэдэгдэл
  sql`CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY, path TEXT UNIQUE NOT NULL, parent TEXT NOT NULL, name TEXT NOT NULL, en TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS category_requests (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent TEXT NOT NULL, name TEXT NOT NULL, en TEXT NOT NULL, note TEXT NOT NULL, examples TEXT, source TEXT,
    status TEXT NOT NULL DEFAULT 'pending', review_note TEXT, reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), decided_at TIMESTAMPTZ
  )`,
  sql`CREATE TABLE IF NOT EXISTS category_reports (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    path TEXT, issue TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open',
    resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL, resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS reviewer_requests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attempt_id INTEGER REFERENCES exam_attempts(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS reviewer_requests_one_pending ON reviewer_requests (user_id) WHERE status = 'pending'`,
  // Хянагч засвар хийвэл бичээчийн анхны хувилбар хадгалагдана
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS original JSONB`,
  // Хэрэглэгчийн төрөл: person (хувь хүн), org (байгууллага), club (клуб)
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'person'`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS surname TEXT`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS ledger_profile_once ON points_ledger (user_id, reason) WHERE reason LIKE 'profile:%'`,
  // Клуб: хувь хүн (удирдагч) бүртгүүлнэ. Хэрэглэгч нэг л клубт гишүүн байна.
  // (Эхний хувилбарын хоосон хүснэгтүүдийг шинэ бүтцээр солино)
  sql`DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'clubs' AND column_name = 'user_id') THEN
      DROP TABLE IF EXISTS club_members; DROP TABLE IF EXISTS clubs;
    END IF;
  END $$`,
  sql`CREATE TABLE IF NOT EXISTS clubs (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    logo_id INTEGER, cover_id INTEGER, cover_src INTEGER, cover_pos TEXT,
    category TEXT, founded DATE, country TEXT, city TEXT, address TEXT,
    lat DOUBLE PRECISION, lng DOUBLE PRECISION,
    about TEXT, rules TEXT, website TEXT, email TEXT, phone TEXT,
    socials JSONB NOT NULL DEFAULT '{}'::jsonb,
    leader_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS clubs_name_uq ON clubs (lower(name))`,
  // Байгууллага ч мөн энэ хүснэгтэд (kind = 'org'): гишүүнчлэлгүй, зөвхөн дагагчтай
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'club'`,
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS field TEXT`,
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`,
  // Клубийн төрөл (ЕБС г.м) ба зөвшөөрсөн «Клубүүдийн код»-ын хувилбар
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS club_type TEXT`,
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS code_version TEXT`,
  // Удирдагчийн эрх шилжүүлэх санал: хүлээн авагч зөвшөөрөхөд шилжинэ
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS lead_offer_to INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  sql`CREATE TABLE IF NOT EXISTS club_members (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS club_members_club_idx ON club_members (club_id)`,
  sql`CREATE TABLE IF NOT EXISTS club_invites (
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'board',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (club_id, user_id)
  )`,
  // Клубт нэгдэх хүсэлт (удирдагч шийднэ). Нэг хүн нэг л хүлээгдэж буй хүсэлттэй.
  sql`CREATE TABLE IF NOT EXISTS club_requests (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Клубээс гарсан, шилжсэн түүх (1 сарын хоригт ашиглана)
  sql`CREATE TABLE IF NOT EXISTS club_moves (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    from_club INTEGER REFERENCES clubs(id) ON DELETE SET NULL,
    from_name TEXT,
    to_club INTEGER REFERENCES clubs(id) ON DELETE SET NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS club_follows (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, club_id)
  )`,
  // Клубийн групп чат: зөвхөн гишүүд бичиж, уншина. Хүн бүр хаана хүртэл уншсанаа хадгална.
  sql`CREATE TABLE IF NOT EXISTS club_messages (
    id SERIAL PRIMARY KEY,
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS club_messages_club_idx ON club_messages (club_id, id DESC)`,
  sql`CREATE TABLE IF NOT EXISTS club_chat_reads (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    last_id INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, club_id)
  )`,
  // Мэдэгдэл: батлагдсан, татгалзсан, хасагдсан, сэтгэгдэл, шинэ дагагч
  sql`CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    actor_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
    note TEXT,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC)`,
  sql`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS club_id INTEGER REFERENCES clubs(id) ON DELETE CASCADE`,
  // Нэвтрэх оролдлого (нууц үг таах халдлагаас хамгаална)
  sql`CREATE TABLE IF NOT EXISTS login_attempts (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS login_attempts_email_idx ON login_attempts (email, created_at)`,
  // v2: хуудас бүр мөр болгонд оч, дагагч, сэтгэгдлийг тоолдог тул эдгээр баганаар хайх индекс
  sql`CREATE INDEX IF NOT EXISTS points_ledger_user_idx ON points_ledger (user_id)`,
  sql`CREATE INDEX IF NOT EXISTS follows_followee_idx ON follows (followee_id)`,
  sql`CREATE INDEX IF NOT EXISTS comments_post_idx ON comments (post_id, created_at)`,
  sql`CREATE INDEX IF NOT EXISTS comments_parent_idx ON comments (parent_id)`,
  sql`CREATE INDEX IF NOT EXISTS posts_author_idx ON posts (author_id, created_at DESC)`,
  sql`CREATE INDEX IF NOT EXISTS posts_status_time_idx ON posts (status, created_at DESC)`,
  sql`CREATE INDEX IF NOT EXISTS posts_reviewer_idx ON posts (reviewer_id)`,
  sql`CREATE INDEX IF NOT EXISTS club_follows_club_idx ON club_follows (club_id)`,
  sql`CREATE INDEX IF NOT EXISTS sparks_time_idx ON sparks (created_at, post_id)`,
  // v3/v4: зургийг Vercel Blob-д хадгална; url байвал data хоосон байна
  sql`ALTER TABLE images ADD COLUMN IF NOT EXISTS url TEXT`,
  sql`ALTER TABLE images ALTER COLUMN data DROP NOT NULL`,
  // v5: Премиум гишүүнчлэл дуусах хугацаа
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ`,
  // Шилэн данс: мөнгөний бүх хөдөлгөөн. account: platform (сайт), pool (шагналын сан), wallet (бичээчийн хэтэвч), out (системээс гарсан).
  // Нэг үйл явдал хэд хэдэн мөр бичнэ (жишээ нь премиум: сайт +, шимтгэл −, сан руу 30%). Засах, устгахгүй.
  sql`CREATE TABLE IF NOT EXISTS money_ledger (
    id SERIAL PRIMARY KEY,
    account TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    delta BIGINT NOT NULL,
    period TEXT NOT NULL,
    ref_id INTEGER,
    note TEXT,
    anonymous BOOLEAN NOT NULL DEFAULT false,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS money_ledger_acc_idx ON money_ledger (account, user_id)`,
  sql`CREATE INDEX IF NOT EXISTS money_ledger_period_idx ON money_ledger (period, kind)`,
  // Төлбөрийн хүсэлт: премиум, сан руу хандив, бичээчид хандив. Шилжүүлгийг редакц шалгаад баталгаажуулна.
  sql`CREATE TABLE IF NOT EXISTS payment_requests (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    writer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
    amount INTEGER NOT NULL,
    months INTEGER,
    anonymous BOOLEAN NOT NULL DEFAULT false,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS payment_requests_status_idx ON payment_requests (status, created_at)`,
  // Хэтэвчээс мөнгө татах хүсэлт
  sql`CREATE TABLE IF NOT EXISTS withdrawals (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    bank TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_one_open ON withdrawals (user_id) WHERE status = 'pending'`,
  // Сарын шагнал: сар хаагдахад тооцоолсон дүн
  sql`CREATE TABLE IF NOT EXISTS prizes (
    period TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    kind TEXT NOT NULL,
    sparks INTEGER NOT NULL,
    mult NUMERIC NOT NULL,
    amount INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (period, user_id)
  )`,
  // Өдрийн очны хязгаарыг тоолох
  sql`CREATE INDEX IF NOT EXISTS sparks_user_time_idx ON sparks (user_id, created_at)`,
  sql`CREATE INDEX IF NOT EXISTS comment_likes_user_time_idx ON comment_likes (user_id, created_at)`,
  // Очны жин: премиум гишүүний оч 2. Сарын шагналын тооцоонд ашиглана.
  sql`ALTER TABLE sparks ADD COLUMN IF NOT EXISTS weight SMALLINT NOT NULL DEFAULT 1`,
  sql`ALTER TABLE comment_likes ADD COLUMN IF NOT EXISTS weight SMALLINT NOT NULL DEFAULT 1`,
  // v6: Шагналтай асуулт. Мөнгө асуугчийн хэтэвчээс escrow дансанд түгжигдэж, сонгосон хариулагч руу шилжинэ.
  // status: open (түгжигдсэн), awarded (олгосон), refunded (асуулт устгаад буцаасан)
  sql`CREATE TABLE IF NOT EXISTS bounties (
    id SERIAL PRIMARY KEY,
    post_id INTEGER UNIQUE REFERENCES posts(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    winner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    comment_id INTEGER REFERENCES comments(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_at TIMESTAMPTZ
  )`,
  sql`CREATE INDEX IF NOT EXISTS bounties_status_amount_idx ON bounties (status, amount DESC)`,
  // v7: Клубийн даалгавар (posts.kind = 'Даалгавар'). Клубийн нэрээр нийтлэгдэж, авсан оч нь клубт очно.
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS club_id INTEGER REFERENCES clubs(id) ON DELETE CASCADE`,
  sql`CREATE INDEX IF NOT EXISTS posts_club_idx ON posts (club_id, created_at DESC) WHERE club_id IS NOT NULL`,
  // Клубийн өөрийн очны данс (гишүүдийн очноос гадна): даалгаварт ирсэн оч, редакцын баталгаа г.м.
  sql`CREATE TABLE IF NOT EXISTS club_points (
    id SERIAL PRIMARY KEY,
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS club_points_club_time_idx ON club_points (club_id, created_at)`,
  // v8: Клубийн тайлан (posts.kind = 'Тайлан'): аль даалгаврыг биелүүлснийг заана
  sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS task_id INTEGER REFERENCES posts(id) ON DELETE SET NULL`,
  sql`CREATE INDEX IF NOT EXISTS posts_task_idx ON posts (task_id) WHERE task_id IS NOT NULL`,
  sql`CREATE INDEX IF NOT EXISTS club_points_reason_idx ON club_points (reason)`,
  // v9: Редакц нь Админ, Супер админ гэсэн хоёр эрхтэй
  sql`UPDATE users SET role = 'admin' WHERE role = 'reviewer'`,
  // v10: Супер админы тохиргоо (нэг мөр, JSON)
  sql`CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // v11: Админы сануулга. 2 дахь сануулгаар профайл устгах дараалалд орж, супер админ эцэслэн устгана.
  sql`CREATE TABLE IF NOT EXISTS user_warnings (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS user_warnings_user_idx ON user_warnings (user_id, created_at)`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS delete_pending_at TIMESTAMPTZ`,
  // Устгагдсан профайлын имэйлээр дахин бүртгүүлэх боломжгүй
  sql`CREATE TABLE IF NOT EXISTS banned_emails (
    email TEXT PRIMARY KEY,
    reason TEXT,
    banned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // v12: Контентын засварын түүх (нийтэд харагдана) ба нэгтгэсэн контентын бичээч, хянагчид
  sql`CREATE TABLE IF NOT EXISTS post_revisions (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    editor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    role TEXT NOT NULL,
    title TEXT,
    subtitle TEXT,
    body TEXT,
    note TEXT,
    checked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    checked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS post_revisions_post_idx ON post_revisions (post_id, created_at)`,
  sql`CREATE INDEX IF NOT EXISTS post_revisions_unchecked_idx ON post_revisions (created_at) WHERE role = 'author' AND checked_at IS NULL`,
  sql`CREATE TABLE IF NOT EXISTS post_credits (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id, role)
  )`,
  // v13: Логик алдааны хэсэгт бичээчийн гомдол (редакцын засвар, нуусан контентод) ба сануулгын хариу ирнэ.
  // Редакц зөвшөөрсөн нийтлэл шууд нийтлэгддэг болсон тул «бичээч нийтлэхийг хүлээж буй» төлөв үлдэхгүй.
  sql`ALTER TABLE logic_reports ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'error'`,
  sql`ALTER TABLE logic_reports ALTER COLUMN post_id DROP NOT NULL`,
  sql`ALTER TABLE logic_reports ADD COLUMN IF NOT EXISTS warning_id INTEGER REFERENCES user_warnings(id) ON DELETE CASCADE`,
  sql`ALTER TABLE logic_reports ADD COLUMN IF NOT EXISTS revision_id INTEGER REFERENCES post_revisions(id) ON DELETE SET NULL`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS logic_reports_one_warning ON logic_reports (warning_id) WHERE warning_id IS NOT NULL AND status = 'open'`,
  sql`UPDATE posts SET status = 'published' WHERE status = 'approved'`,
  // v14: Сайтад өнгөрөөсөн хугацаа, холбогдсон газар (Тойм). Нээлттэй хуудас минут тутам дохио өгнө.
  sql`CREATE TABLE IF NOT EXISTS site_visits (
    id SERIAL PRIMARY KEY,
    visitor TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    country TEXT,
    city TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS site_visits_visitor_idx ON site_visits (visitor, last_at)`,
  sql`CREATE INDEX IF NOT EXISTS site_visits_started_idx ON site_visits (started_at)`,
  // v15: Шинэ хэрэглэгч хаанаас сонссоноо нэг л удаа хариулна (kind: person | org | club)
  sql`CREATE TABLE IF NOT EXISTS referrals (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    target_id INTEGER NOT NULL,
    reward INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS referrals_target_idx ON referrals (kind, target_id, created_at)`,
  // v16: QPay нэхэмжлэх (QR, банкны апп-ын холбоос), төлөгдсөн гүйлгээ. Нэг гүйлгээ хоёр удаа тооцогдохгүй.
  sql`ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS qpay_invoice TEXT`,
  sql`ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS qpay JSONB`,
  sql`ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS qpay_payment TEXT`,
  sql`ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS paid_via TEXT`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS payment_requests_qpay_payment ON payment_requests (qpay_payment) WHERE qpay_payment IS NOT NULL`,
  // v20: Бот хаяг: имэйлгүй (нэвтрэх боломжгүй), зөвхөн супер админ үүсгэж, түүгээр нийтэлнэ
  sql`ALTER TABLE users ALTER COLUMN email DROP NOT NULL`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_bot BOOLEAN NOT NULL DEFAULT false`,
  sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS bot_by INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  sql`CREATE INDEX IF NOT EXISTS users_bots_idx ON users (id) WHERE is_bot`,
  // v19-ийн туршилтаар үүссэн «Редакц» мөрийг цэвэрлэнэ (тэр санааг хэрэглээгүй)
  sql`DELETE FROM clubs WHERE kind = 'desk'`,
  // v21: Лаа түвшний босгыг 500 болгосон. Супер админ хуучин 1000-аар хадгалсан бол тэр утгыг шинэчилнэ.
  sql`UPDATE settings SET data = jsonb_set(data, '{levelMins,0}', '500') WHERE data->'levelMins'->>0 = '1000'`,
  // v22: сайт 2026.10.21-нд нээгдсэн тул түүнээс өмнө бүртгүүлсэн супер админы асаасан өдрийг тэр өдөр болгоно
  sql`UPDATE users SET created_at = '2026-10-21 00:00:00+08'
      WHERE created_at < '2026-10-21 00:00:00+08' AND lower(email) = ANY(${`${process.env.SUPER_ADMIN_EMAILS || ""},${process.env.ADMIN_EMAILS || ""}`
        .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)})`,
  // v23: сонголтын нэрийг сольсон тул хуучин нэрээр хадгалсан утгыг шинэчилнэ
  sql`UPDATE profiles SET origin_view = 'Оюунлаг бүтээгч' WHERE origin_view IN ('Оюунлаг бүтээгчийн дэмжигч', 'Ухаалаг загвар')`,
  // v24: видео. status: processing (оруулж/боловсруулж байна) | ready | archived (нуусан, файл хадгалагдана) | error
  sql`CREATE TABLE IF NOT EXISTS videos (
    id SERIAL PRIMARY KEY,
    uid TEXT UNIQUE,
    title TEXT NOT NULL,
    body TEXT,
    status TEXT NOT NULL DEFAULT 'processing',
    duration INTEGER,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS videos_status_idx ON videos (status, created_at DESC)`,
  // v25: playlist, онцлох видео, нээх үнэ (оч; 0 = үнэгүй), давтагдаагүй үзэгчийн тоо
  sql`CREATE TABLE IF NOT EXISTS video_playlists (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS playlist_id INTEGER REFERENCES video_playlists(id) ON DELETE SET NULL`,
  sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT false`,
  sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS price INTEGER NOT NULL DEFAULT 100`,
  sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS views INTEGER NOT NULL DEFAULT 0`,
  sql`CREATE INDEX IF NOT EXISTS videos_playlist_idx ON videos (playlist_id, created_at)`,
  // Очоор нээсэн видео. Зарцуулсан оч түвшинд нөлөөлөхгүй, зөвхөн зарцуулах үлдэгдлээс хасагдана.
  sql`CREATE TABLE IF NOT EXISTS video_unlocks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    cost INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, video_id)
  )`,
  // Хэрэглэгч бүрийн үзсэн хэсэг (вэб, апп хоёр хуваалцана)
  sql`CREATE TABLE IF NOT EXISTS video_progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    seconds INTEGER NOT NULL DEFAULT 0,
    done BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, video_id)
  )`,
  sql`CREATE INDEX IF NOT EXISTS video_progress_recent_idx ON video_progress (user_id, updated_at DESC)`,
  sql`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE`,
  // v26: видео нь posts дахь 'Видео' контенттой холбогдоно (бичсэн профайл, ангилал, оч, сэтгэгдэл, хуваалцах)
  sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL`,
  sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS price_mnt INTEGER NOT NULL DEFAULT 0`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS videos_post_idx ON videos (post_id) WHERE post_id IS NOT NULL`,
  sql`ALTER TABLE video_unlocks ADD COLUMN IF NOT EXISTS paid_mnt INTEGER NOT NULL DEFAULT 0`,
  // Өмнө оруулсан видеонд контент үүсгэнэ (видео id-г meta-д түр тэмдэглэж холбоно)
  sql`WITH n AS (
        INSERT INTO posts (author_id, kind, title, body, status, reviewed_at, created_at, meta)
        SELECT created_by, 'Видео', title, COALESCE(body, ''), 'unlisted', now(), created_at, jsonb_build_object('video', id)
        FROM videos WHERE post_id IS NULL AND created_by IS NOT NULL
        RETURNING id, (meta->>'video')::int AS vid)
      UPDATE videos v SET post_id = n.id FROM n WHERE v.id = n.vid`,
  sql`UPDATE posts SET meta = meta - 'video' WHERE kind = 'Видео' AND meta ? 'video'`,
  // v27: Дэмжигч сард тодорхой тооны видеог эрхээрээ нээнэ, тиймээс нээсэн аргыг хадгална
  sql`ALTER TABLE video_unlocks ADD COLUMN IF NOT EXISTS via TEXT NOT NULL DEFAULT 'spark'`,
  sql`UPDATE video_unlocks SET via = 'mnt' WHERE paid_mnt > 0 AND via = 'spark'`,
  sql`CREATE INDEX IF NOT EXISTS video_unlocks_via_idx ON video_unlocks (user_id, via, created_at)`,
  // v28: сэтгүүл. status: draft (бэлтгэж байна, зөвхөн супер админ) | soon (удахгүй гарна) | published | archived
  sql`CREATE TABLE IF NOT EXISTS magazine_issues (
    id SERIAL PRIMARY KEY,
    number INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    price_mnt INTEGER NOT NULL DEFAULT 10000,
    preview_pages INTEGER NOT NULL DEFAULT 3,
    print_price INTEGER NOT NULL DEFAULT 0,
    delivery_fee INTEGER NOT NULL DEFAULT 0,
    pages INTEGER NOT NULL DEFAULT 0,
    issued_on DATE,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Хуудас бүрийн зураг (PDF-ийг админы хөтөч дээр зураг болгоно; PDF файл өөрөө хаана ч хадгалагдахгүй)
  sql`CREATE TABLE IF NOT EXISTS magazine_pages (
    issue_id INTEGER NOT NULL REFERENCES magazine_issues(id) ON DELETE CASCADE,
    page INTEGER NOT NULL,
    mime TEXT NOT NULL,
    url TEXT,
    data BYTEA,
    width INTEGER,
    height INTEGER,
    bytes INTEGER,
    PRIMARY KEY (issue_id, page)
  )`,
  sql`CREATE TABLE IF NOT EXISTS magazine_unlocks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issue_id INTEGER NOT NULL REFERENCES magazine_issues(id) ON DELETE CASCADE,
    paid_mnt INTEGER NOT NULL DEFAULT 0,
    last_page INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, issue_id)
  )`,
  // Биет хувь захиалга. status: paid (төлсөн) | sent (хүргэлтэд өгсөн) | delivered | cancelled (мөнгө нь хэтэвчинд буцсан)
  sql`CREATE TABLE IF NOT EXISTS magazine_orders (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    issue_id INTEGER NOT NULL REFERENCES magazine_issues(id) ON DELETE CASCADE,
    qty INTEGER NOT NULL,
    total INTEGER NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    city TEXT NOT NULL,
    district TEXT,
    address TEXT NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'paid',
    courier_status TEXT,
    courier_ref TEXT,
    staff_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS magazine_orders_status_idx ON magazine_orders (status, created_at DESC)`,
  sql`CREATE INDEX IF NOT EXISTS magazine_orders_user_idx ON magazine_orders (user_id, created_at DESC)`,
  // Дараагийн дугаарт нийтлэл, баннер байршуулах хүсэлт. status: new | accepted | declined | done
  sql`CREATE TABLE IF NOT EXISTS magazine_requests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    issue_id INTEGER REFERENCES magazine_issues(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    size TEXT,
    name TEXT NOT NULL,
    org TEXT,
    phone TEXT NOT NULL,
    email TEXT,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    reply TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS magazine_requests_status_idx ON magazine_requests (status, created_at DESC)`,
  sql`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS mag_id INTEGER REFERENCES magazine_issues(id) ON DELETE CASCADE`,
  // v29: дугаар бүрийн зохиогчийн эрх эзэмшигч (жишээ нь хэвлэлийн газар)
  sql`ALTER TABLE magazine_issues ADD COLUMN IF NOT EXISTS copyright TEXT`,
  // v31: мерчант (бараа, тасалбар борлуулагч). status: draft | pending_review | revision_required | approved |
  // rejected | suspended | terminated. Хэрэглэгч устсан ч санхүүгийн түүхтэй тул мерчантын мөр үлдэнэ.
  sql`CREATE TABLE IF NOT EXISTS merchants (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    shop_name TEXT,
    product_types TEXT[] NOT NULL DEFAULT '{}',
    vat_payer BOOLEAN NOT NULL DEFAULT false,
    tax_id TEXT,
    review_note TEXT,
    submitted_at TIMESTAMPTZ,
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS merchants_status_idx ON merchants (status, submitted_at)`,
  sql`CREATE TABLE IF NOT EXISTS merchant_individual_profiles (
    merchant_id INTEGER PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE,
    parent_name TEXT, first_name TEXT, register_no TEXT, phone TEXT, email TEXT, address TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS merchant_business_profiles (
    merchant_id INTEGER PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE,
    legal_name TEXT, state_reg_no TEXT, register_no TEXT, address TEXT, phone TEXT, email TEXT,
    rep_name TEXT, rep_position TEXT, rep_basis TEXT, rep_phone TEXT, rep_email TEXT,
    acc_name TEXT, acc_phone TEXT, acc_email TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Гэрчилгээ, иргэний үнэмлэх зэрэг баримт. Нийтэд нээлттэй Blob-д биш, өгөгдлийн санд хадгалж,
  // зөвхөн эзэн болон супер админд /api/merchant/doc/[id]-ээр өгнө. Устгахдаа removed_at тавина.
  sql`CREATE TABLE IF NOT EXISTS merchant_documents (
    id SERIAL PRIMARY KEY,
    merchant_id INTEGER NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    data BYTEA NOT NULL,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    removed_at TIMESTAMPTZ
  )`,
  sql`CREATE INDEX IF NOT EXISTS merchant_documents_m_idx ON merchant_documents (merchant_id)`,
  // Банкны данс: мөр бүр нэг хувилбар. status: pending | verified | rejected | replaced.
  // Баталгаажсан данс нэг л байна; шинэ данс батлагдахад хуучин нь replaced болж түүх үлдэнэ.
  sql`CREATE TABLE IF NOT EXISTS merchant_bank_accounts (
    id SERIAL PRIMARY KEY,
    merchant_id INTEGER NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
    bank_name TEXT NOT NULL,
    account_no TEXT NOT NULL,
    holder_name TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'MNT',
    proof_doc_id INTEGER REFERENCES merchant_documents(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    replaced_at TIMESTAMPTZ
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS merchant_bank_verified_uq ON merchant_bank_accounts (merchant_id) WHERE status = 'verified'`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS merchant_bank_pending_uq ON merchant_bank_accounts (merchant_id) WHERE status = 'pending'`,
  sql`CREATE TABLE IF NOT EXISTS merchant_status_log (
    id SERIAL PRIMARY KEY,
    merchant_id INTEGER NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
    from_status TEXT,
    to_status TEXT NOT NULL,
    note TEXT,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS merchant_status_log_m_idx ON merchant_status_log (merchant_id, id)`,
  sql`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS merchant_id INTEGER REFERENCES merchants(id) ON DELETE CASCADE`,
  // v32: гэрээний хувилбар (загвар). Эх нь кодонд (lib/merchant-agreement.js), анх ашиглахад энд хадгалагдана.
  sql`CREATE TABLE IF NOT EXISTS agreement_versions (
    id SERIAL PRIMARY KEY,
    kind TEXT NOT NULL,
    version TEXT NOT NULL,
    title TEXT NOT NULL,
    sections JSONB NOT NULL,
    commission_bp INTEGER,
    effective_on DATE,
    is_draft BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (kind, version)
  )`,
  // Мерчант бүрийн гэрээ. content = гэрээ үүсэх үеийн бүрэн эх (талуудын мэдээлэл, данс, заалтууд),
  // мерчант баталгаажуулсны дараа өөрчлөгдөхгүй. status: pending_merchant | pending_platform | active | superseded | terminated
  sql`CREATE TABLE IF NOT EXISTS merchant_agreements (
    id SERIAL PRIMARY KEY,
    number TEXT UNIQUE,
    merchant_id INTEGER NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
    version_id INTEGER NOT NULL REFERENCES agreement_versions(id),
    status TEXT NOT NULL DEFAULT 'pending_merchant',
    content JSONB NOT NULL,
    content_hash TEXT NOT NULL,
    commission_bp INTEGER NOT NULL,
    bank_account_id INTEGER REFERENCES merchant_bank_accounts(id) ON DELETE SET NULL,
    merchant_signed_at TIMESTAMPTZ,
    merchant_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    platform_signed_at TIMESTAMPTZ,
    platform_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS merchant_agreements_active_uq ON merchant_agreements (merchant_id) WHERE status = 'active'`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS merchant_agreements_open_uq ON merchant_agreements (merchant_id) WHERE status IN ('pending_merchant', 'pending_platform')`,
  // Баталгаажуулалт бүрийн аудитын мөр (устгахгүй, засахгүй). party: merchant | platform | user
  sql`CREATE TABLE IF NOT EXISTS agreement_acceptances (
    id SERIAL PRIMARY KEY,
    doc_kind TEXT NOT NULL,
    agreement_id INTEGER REFERENCES merchant_agreements(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    party TEXT NOT NULL,
    version TEXT NOT NULL,
    content_hash TEXT,
    method TEXT NOT NULL,
    ip TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS agreement_acceptances_user_idx ON agreement_acceptances (user_id, doc_kind, created_at DESC)`,
  // Гэрээ баталгаажуулах нэг удаагийн код (и-мэйлээр). Кодыг hash-аар хадгална.
  sql`CREATE TABLE IF NOT EXISTS agreement_otps (
    id SERIAL PRIMARY KEY,
    agreement_id INTEGER NOT NULL REFERENCES merchant_agreements(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS agreement_otps_a_idx ON agreement_otps (agreement_id, id DESC)`,
  // v34: шинэ бүртгэл и-мэйлээ баталгаажуулах хүртэл энд хүлээнэ. Холбоос дээр дарахад users-т шилжинэ.
  sql`CREATE TABLE IF NOT EXISTS pending_signups (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // v35: Маркетын бүтээгдэхүүн. Эзэн нь хэрэглэгч; мерчант болсны дараа merchant_id холбогдоно.
  // Үнэ бүхэл төгрөгөөр. Хүргэлт: UBCab (delivery JSONB), цахим тасалбар/бүтээгдэхүүнд хүргэлтгүй.
  sql`CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    merchant_id INTEGER REFERENCES merchants(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    title TEXT NOT NULL DEFAULT '',
    type TEXT,
    description TEXT NOT NULL DEFAULT '',
    image_ids INTEGER[] NOT NULL DEFAULT '{}',
    price INTEGER,
    stock INTEGER,
    delivery JSONB NOT NULL DEFAULT '{}'::jsonb,
    return_policy TEXT,
    review_note TEXT,
    submitted_at TIMESTAMPTZ,
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS products_status_idx ON products (status, published_at DESC)`,
  sql`CREATE INDEX IF NOT EXISTS products_user_idx ON products (user_id, id DESC)`,
  sql`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS product_id INTEGER`,
  // v36: seller = merchant | platform (Платформ өөрөө борлуулна). kind = item | bundle | membership.
  sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS seller TEXT NOT NULL DEFAULT 'merchant'`,
  sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'item'`,
  sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS issue_id INTEGER REFERENCES magazine_issues(id) ON DELETE SET NULL`,
  sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS bundle_ids INTEGER[] NOT NULL DEFAULT '{}'`,
  sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS months INTEGER`,
  sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS sort INTEGER NOT NULL DEFAULT 0`,
  // v38: ангилал засах ангиллаас өмнө: сэтгүүлийн бүтээгдэхүүн = «Сэтгүүл», бусад «Ном, сэтгүүл» = «Ном»
  sql`UPDATE products SET type = 'Сэтгүүл' WHERE type = 'Ном, сэтгүүл' AND seller = 'platform'`,
  sql`UPDATE products SET type = 'Ном' WHERE type = 'Ном, сэтгүүл'`,
  sql`UPDATE products SET title = replace(replace(replace(title, '«', '"'), '»', '"'), ' · ', ' ') WHERE seller = 'platform'`,
  // v37 (v38-д гарчиг засагдсаны дараа ажиллана)
  // v37-ийн сэтгүүлийн бүтээгдэхүүн үүсгэх алхам (lib/platform-sync.js) v50-аас хасав: одоо Админ > Маркет-ын товчоор, мерчантад харьяалан үүснэ.
  // v39: UBCab хүргэлт (Монгол шуудангийн оронд)
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS last_name TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS khoroo TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS postal_code TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS addr_id TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS addr_label TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS delivery_fee INTEGER NOT NULL DEFAULT 0`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS ship_status TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS ship_desc TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS ship_at TIMESTAMPTZ`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS driver JSONB`,
  sql`UPDATE products SET delivery = jsonb_set(delivery, '{method}', '"ubcab"') WHERE delivery->>'method' = 'mongol_post'`,
  // v40: QPay-ээр шууд төлөх сэтгүүлийн захиалга. Төлбөр ормогц magazine_orders-д мөр үүснэ.
  // user_id NULL = зочин (утасны дугаараар). status: pending | paid | cancelled
  sql`CREATE TABLE IF NOT EXISTS magazine_checkouts (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    issue_id INTEGER NOT NULL REFERENCES magazine_issues(id) ON DELETE CASCADE,
    data JSONB NOT NULL,
    amount INTEGER NOT NULL,
    qpay_invoice TEXT,
    qpay JSONB,
    qpay_payment TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    order_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at TIMESTAMPTZ
  )`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS paid_via TEXT NOT NULL DEFAULT 'wallet'`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS unit_price INTEGER`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS spark_at TIMESTAMPTZ`,
  // v41: туршилтын «Unread Media» байгууллагын профайл үүсгэдэг байсан. v48-аас хасав (дахин үүсгэхгүйн тулд).
  // v42: сэтгүүлийн нэр «#N гарчиг», хэвлэмэл үнэ, үлдэгдэл (хэрэглэгч 2026-12-02). Багц: «4 дугаар багцаар», 120,000₮.
  // Алхмууд хувилбар ахих бүрт дахин ажилладаг тул эдгээр нэг удаагийн шинэчлэлт зөвхөн v42-оос өмнөх санд ажиллана
  sql`CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  sql`UPDATE magazine_issues SET print_price = v.price FROM (VALUES (1, 49000), (2, 44000), (3, 39000), (4, 34000)) v(n, price) WHERE number = v.n AND COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 42`,
  sql`UPDATE products p SET title = '#' || i.number || ' ' || i.title, price = v.price, stock = v.stock, updated_at = now()
      FROM magazine_issues i, (VALUES (1, 49000, 10), (2, 44000, 30), (3, 39000, 50), (4, 34000, 100)) v(n, price, stock)
      WHERE p.seller = 'platform' AND p.kind = 'item' AND p.issue_id = i.id AND i.number = v.n AND COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 42`,
  sql`UPDATE products SET title = cardinality(bundle_ids) || ' дугаар багцаар', price = 120000, updated_at = now()
      WHERE seller = 'platform' AND kind = 'bundle' AND COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 42`,
  // v43: хүлээн авагчийн 2 дахь утас (заавал)
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS phone2 TEXT`,
  // v44: сэтгүүл бэлэглэх (газрын нэр, бэлэглэгчийн мэндчилгээ)
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS gift_to TEXT`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS gift_note TEXT`,
  // v45: багц (issue_ids: доторх дугаарууд, issue_id = эхний дугаар), бэлгэнд авах хүсэлт
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS issue_ids INTEGER[]`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS wish_id INTEGER`,
  sql`CREATE TABLE IF NOT EXISTS magazine_wishes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    place TEXT NOT NULL,
    about TEXT,
    name TEXT NOT NULL,
    last_name TEXT,
    phone TEXT NOT NULL,
    phone2 TEXT,
    city TEXT NOT NULL,
    district TEXT,
    khoroo TEXT,
    address TEXT NOT NULL,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    status TEXT NOT NULL DEFAULT 'open',
    order_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS magazine_wishes_status_idx ON magazine_wishes (status, created_at DESC)`,
  // v46: UBCab-ийн ирсэн төлөв бүрийн түүх [{ s, d, at }]
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS ship_log JSONB NOT NULL DEFAULT '[]'::jsonb`,
  sql`UPDATE magazine_orders SET status = 'failed' WHERE status = 'sent' AND ship_status IN ('DELIVERY_FAILED', 'DELIVERY_FAILED_RETURN')`,
  // v48: нэг удаа (v48-аас өмнөх санд). «Анрид ХХК» байгууллага яг нэг олдвол л ажиллана, олдохгүй бол юу ч өөрчлөхгүй.
  // 1) Платформын бүтээгдэхүүний (сэтгүүл, багц, гишүүнчлэл) борлуулагчийн нэрийг Анрид ХХК-ийн нэр болгоно.
  // 2) Туршилтын «Unread Media» байгууллагыг устгана (түүний нийтлэл, дагагч, мэдэгдэл хамт устна).
  sql`WITH a AS (SELECT name FROM clubs WHERE kind = 'org' AND status = 'active' AND (name LIKE 'Анрид%' OR name LIKE 'анрид%' OR name LIKE 'АНРИД%')),
        go AS (SELECT (SELECT name FROM a) AS name WHERE (SELECT COUNT(*) FROM a) = 1
                 AND COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 48)
      INSERT INTO settings (id, data, updated_at)
      SELECT 1, jsonb_build_object('marketSeller', go.name), now() FROM go
      ON CONFLICT (id) DO UPDATE SET data = settings.data || EXCLUDED.data, updated_at = now()`,
  sql`DELETE FROM clubs WHERE kind = 'org' AND lower(name) = 'unread media'
      AND COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 48
      AND (SELECT COUNT(*) FROM clubs WHERE kind = 'org' AND status = 'active' AND (name LIKE 'Анрид%' OR name LIKE 'анрид%' OR name LIKE 'АНРИД%')) = 1`,
  // v49: нэг удаа. Борлуулагч = settings.marketSeller нэртэй байгууллага; олдохгүй бол (Анрид нэрээ сольсон) «Unread Media» нэртэй байгууллага.
  sql`WITH c AS (SELECT id, name FROM clubs WHERE kind = 'org' AND status = 'active'),
        byname AS (SELECT id, name FROM c WHERE lower(name) = lower(COALESCE((SELECT data->>'marketSeller' FROM settings WHERE id = 1), ''))),
        pick AS (SELECT id, name FROM byname WHERE (SELECT COUNT(*) FROM byname) = 1
                 UNION ALL
                 SELECT id, name FROM c WHERE lower(name) = 'unread media' AND NOT EXISTS (SELECT 1 FROM byname))
      UPDATE settings SET data = data || jsonb_build_object('marketSeller', (SELECT name FROM pick LIMIT 1), 'marketSellerId', (SELECT id FROM pick LIMIT 1)), updated_at = now()
      WHERE id = 1 AND (SELECT COUNT(*) FROM pick) = 1 AND COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 49`,
  // v50: сэтгүүлийн бүтээгдэхүүнд мерчант тавина (seller утга хэвээр тул хуучин код ч эвдрэхгүй). Мерчант олдохгүй бол юу ч өөрчлөхгүй.
  sql`WITH o AS (SELECT leader_id FROM clubs WHERE kind = 'org' AND id = COALESCE((SELECT (data->>'marketSellerId')::int FROM settings WHERE id = 1), 0)),
        m AS (SELECT id, user_id FROM merchants WHERE user_id = (SELECT leader_id FROM o) AND status NOT IN ('rejected', 'terminated') ORDER BY id DESC LIMIT 1)
      UPDATE products SET merchant_id = (SELECT id FROM m), user_id = (SELECT user_id FROM m), updated_at = now()
      WHERE seller = 'platform' AND merchant_id IS NULL AND EXISTS (SELECT 1 FROM m)`,
  // v51: v50 мерчант олоогүй бол сэтгүүл эзэнгүй үлдсэн: эзнийг байгууллагын админ болгоно, мерчанттай бол (татгалзсан/дуусгавараас бусад) холбоно.
  sql`WITH o AS (SELECT leader_id FROM clubs WHERE kind = 'org' AND status = 'active' AND id = COALESCE((SELECT (data->>'marketSellerId')::int FROM settings WHERE id = 1), 0))
      UPDATE products SET user_id = (SELECT leader_id FROM o), updated_at = now()
      WHERE seller = 'platform' AND merchant_id IS NULL AND EXISTS (SELECT 1 FROM o) AND user_id IS DISTINCT FROM (SELECT leader_id FROM o)`,
  sql`UPDATE products p SET merchant_id = m.id, updated_at = now()
      FROM (SELECT DISTINCT ON (user_id) id, user_id FROM merchants WHERE status NOT IN ('rejected', 'terminated') ORDER BY user_id, id DESC) m
      WHERE p.seller = 'platform' AND p.merchant_id IS NULL AND p.user_id = m.user_id`,
  // v52: эвентийн тасалбар. Төлбөртэйг зөвхөн мерчант (merchant_id), үнэгүйг (price = 0) эвентийн зохион байгуулагч бүр нээнэ.
  sql`CREATE TABLE IF NOT EXISTS ticket_types (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    merchant_id INTEGER REFERENCES merchants(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    note TEXT,
    price INTEGER NOT NULL DEFAULT 0,
    qty INTEGER NOT NULL,
    per_order INTEGER NOT NULL DEFAULT 5,
    sale_until TEXT,
    status TEXT NOT NULL DEFAULT 'on',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS ticket_types_post_idx ON ticket_types (post_id, id)`,
  // Төлбөрийн хуудас (QPay эсвэл хэтэвч). status: pending | paid | cancelled
  sql`CREATE TABLE IF NOT EXISTS ticket_checkouts (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type_id INTEGER NOT NULL REFERENCES ticket_types(id) ON DELETE CASCADE,
    qty INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    fee INTEGER NOT NULL DEFAULT 0,
    paid_via TEXT,
    qpay_invoice TEXT,
    qpay JSONB,
    qpay_payment TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at TIMESTAMPTZ
  )`,
  sql`CREATE INDEX IF NOT EXISTS ticket_checkouts_type_idx ON ticket_checkouts (type_id, status)`,
  // Нэг тасалбар = нэг хүн орох эрх. status: valid | used | refunded | cancelled
  sql`CREATE TABLE IF NOT EXISTS tickets (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    type_id INTEGER NOT NULL REFERENCES ticket_types(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    checkout_id INTEGER REFERENCES ticket_checkouts(id) ON DELETE SET NULL,
    price INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'valid',
    used_at TIMESTAMPTZ,
    used_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reminded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS tickets_user_idx ON tickets (user_id, id DESC)`,
  sql`CREATE INDEX IF NOT EXISTS tickets_post_idx ON tickets (post_id, status)`,
  sql`CREATE INDEX IF NOT EXISTS tickets_type_idx ON tickets (type_id, status)`,
  // v53: ширээ, суудлын зураглал. Нэг суудлыг хоёр хүнд зарахгүй (хүчинтэй, ашигласан тасалбар дунд давтагдахгүй).
  sql`CREATE TABLE IF NOT EXISTS seat_maps (
    post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  sql`ALTER TABLE tickets ADD COLUMN IF NOT EXISTS seat TEXT`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS tickets_seat_uq ON tickets (post_id, seat) WHERE seat IS NOT NULL AND status IN ('valid', 'used')`,
  // Суудалтай төлбөр: [{ seat, type_id, price }]
  sql`ALTER TABLE ticket_checkouts ADD COLUMN IF NOT EXISTS seats JSONB`,
  // Тасалбар, дансны мөр нэг л удаа бичигдсэнийг тэмдэглэнэ (өмнө төлөгдсөнийг бичигдсэн гэж үзнэ)
  sql`ALTER TABLE ticket_checkouts ADD COLUMN IF NOT EXISTS issued_at TIMESTAMPTZ`,
  sql`UPDATE ticket_checkouts SET issued_at = COALESCE(paid_at, now()) WHERE status = 'paid' AND issued_at IS NULL`,
  // v53 (нэг удаа): туршилтын «Quiz League» байгууллага (бот удирдагчтай) + 2026.12.10 19:00-ийн эвент, 40 ширээтэй зураглал, үнэгүй 2 төрөл
  sql`WITH go AS (SELECT 1 AS one WHERE COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 53
                    AND NOT EXISTS (SELECT 1 FROM clubs WHERE kind = 'org' AND name = 'Quiz League')),
        bot AS (INSERT INTO users (email, password_hash, initial, first_name, is_bot, bot_by)
                SELECT NULL, 'bot:' || md5(random()::text || clock_timestamp()::text), 'Q', 'Quiz League', true,
                       (SELECT id FROM users WHERE role = 'superadmin' AND NOT is_bot ORDER BY id LIMIT 1)
                FROM go RETURNING id),
        org AS (INSERT INTO clubs (name, kind, leader_id, status, about, city, country)
                SELECT 'Quiz League', 'org', id, 'active', 'Туршилтын хаяг: шинжлэх ухааны асуулт хариултын лиг. Ширээ, суудал сонгож тасалбар авахыг туршина.', 'Улаанбаатар', 'Монгол'
                FROM bot RETURNING id, leader_id),
        post AS (INSERT INTO posts (author_id, club_id, kind, title, body, status, meta)
                 SELECT leader_id, id, 'Эвент', 'Quiz League: Шинжлэх ухааны асуулт хариулт (туршилт)',
                        'Багаараа ширээ сонгоод шинжлэх ухааны асуулт хариултын тэмцээнд оролцоорой. Энэ бол ширээ, суудал сонгож тасалбар авах системийн туршилтын эвент.',
                        'published',
                        ${JSON.stringify({ type: "Уралдаан", starts_at: "2026-12-10T19:00", ends_at: "2026-12-10T22:00", format: "Танхим", location: "Улаанбаатар", price: "Үнэгүй (туршилт)", register: "Эвентийн хуудаснаас «Суудал сонгох» товчоор ширээ, суудлаа сонгоно." })}::jsonb
                 FROM org RETURNING id, author_id),
        ta AS (INSERT INTO ticket_types (post_id, name, note, price, qty, per_order, created_by)
               SELECT id, 'Энгийн ширээ', 'Туршилт: үнэгүй', 0, 192, 12, author_id FROM post RETURNING id, post_id),
        tb AS (INSERT INTO ticket_types (post_id, name, note, price, qty, per_order, created_by)
               SELECT id, 'VIP ширээ', 'Туршилт: үнэгүй, тайзны эсрэг талд', 0, 48, 12, author_id FROM post RETURNING id)
      INSERT INTO seat_maps (post_id, data)
      SELECT ta.post_id, replace(replace(${JSON.stringify(quizDemoMap("__A__", "__B__"))}, '"__A__"', ta.id::text), '"__B__"', tb.id::text)::jsonb FROM ta, tb`,
  // v54 (нэг удаа): v53-аар үүссэн Quiz League зураглалыг шинэ байрлалаар солино (ширээ, суудлын дугаар хэвээр)
  sql`UPDATE seat_maps m
      SET data = replace(replace(${JSON.stringify(quizDemoMap("__A__", "__B__"))}, '"__A__"', ta.id::text), '"__B__"', tb.id::text)::jsonb, updated_at = now()
      FROM posts p JOIN clubs c ON c.id = p.club_id AND c.kind = 'org' AND c.name = 'Quiz League',
           ticket_types ta, ticket_types tb
      WHERE COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 54
        AND m.post_id = p.id AND ta.post_id = p.id AND ta.name = 'Энгийн ширээ' AND tb.post_id = p.id AND tb.name = 'VIP ширээ'`,
  // v55 (нэг удаа): захиалгад ашиглагддаг дугаарын хэвлэмэл үнэ, маркетад харагддаг дугаарын тайлбарыг бүтээгдэхүүнд хуулна
  sql`UPDATE products p SET
        price = CASE WHEN i.print_price > 0 THEN i.print_price ELSE p.price END,
        description = CASE WHEN COALESCE(btrim(i.body), '') <> '' THEN i.body ELSE p.description END,
        updated_at = now()
      FROM magazine_issues i
      WHERE COALESCE((SELECT version FROM schema_meta WHERE id = 1), 0) < 55
        AND p.issue_id = i.id AND p.seller = 'platform' AND p.kind = 'item'`,
  sql`ALTER TABLE magazine_orders ADD COLUMN IF NOT EXISTS stock_at TIMESTAMPTZ`,
  // v57: сэтгүүлд оролцох хүсэлт: булан, дэд булан, ажлын гарчиг, мэргэжил, бүтээлийн холбоос
  sql`ALTER TABLE magazine_requests ADD COLUMN IF NOT EXISTS section TEXT`,
  sql`ALTER TABLE magazine_requests ADD COLUMN IF NOT EXISTS rubric TEXT`,
  sql`ALTER TABLE magazine_requests ADD COLUMN IF NOT EXISTS title TEXT`,
  sql`ALTER TABLE magazine_requests ADD COLUMN IF NOT EXISTS job TEXT`,
  sql`ALTER TABLE magazine_requests ADD COLUMN IF NOT EXISTS link TEXT`,
  // v58: мерчант = байгууллага. Мерчантыг сайтын байгууллагын профайлтай холбоно (одоогийн мерчантыг удирддаг байгууллагад нь)
  sql`ALTER TABLE merchants ADD COLUMN IF NOT EXISTS org_id INT`,
  sql`UPDATE merchants m SET org_id = c.id FROM clubs c
      WHERE m.org_id IS NULL AND c.kind = 'org' AND c.status = 'active' AND c.leader_id = m.user_id`,
  // v59: «Дэлхий хаана»: супер админы үүсгэсэн олон улсын байгууллагын албан бус мэдээний хаяг (бот удирдана, хүн админгүй)
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS world BOOLEAN NOT NULL DEFAULT false`,
  sql`CREATE INDEX IF NOT EXISTS posts_world_idx ON posts (created_at DESC) WHERE meta->>'world' = 'true'`,
  // v60: байгууллагын «Мэргэшсэн салбар» (олон сонголт, « · »-ээр нийлүүлнэ); «Дэлхий хаана»-ны байгууллагуудын мэдээллийг хэрэглэгчийн хүснэгтээр шинэчилнэ
  sql`ALTER TABLE clubs ADD COLUMN IF NOT EXISTS specs TEXT`,
  sql`UPDATE clubs c SET category = w.cat, field = w.act, specs = w.spec,
        country = CASE WHEN c.city IS NULL THEN w.country ELSE c.country END, city = COALESCE(c.city, w.city)
      FROM unnest(${WORLD_INFO.map((x) => x[0])}::text[], ${WORLD_INFO.map((x) => x[1])}::text[],
                  ${WORLD_INFO.map((x) => x[2])}::text[], ${WORLD_INFO.map((x) => x[3])}::text[],
                  ${WORLD_INFO.map((x) => x[4])}::text[], ${WORLD_INFO.map((x) => x[5])}::text[]) AS w(name, cat, act, spec, country, city)
      WHERE c.world AND c.kind = 'org' AND lower(c.name) = lower(w.name)`,
  // v61: дунд цэгийг таслалаар (профайлын сонголтын утга шинэ жагсаалттай таарна). clubs.field/specs-ийн « · » нь дотоод тусгаарлагч тул хэвээр.
  sql`UPDATE profiles SET education = replace(education, ' · ', ', ') WHERE education LIKE '% · %'`,
  sql`UPDATE profiles SET religion = replace(religion, ' · ', ', ') WHERE religion LIKE '% · %'`,
  sql`UPDATE notifications SET note = replace(note, ' · ', ', ') WHERE note LIKE '% · %'`,
];

let ready = null;

async function storedVersion() {
  try {
    const [r] = await sql`SELECT version FROM schema_meta WHERE id = 1`;
    return r ? r.version : 0;
  } catch (e) {
    if (e.code === "42P01") return 0; // schema_meta хүснэгт хараахан байхгүй (шинэ сан)
    throw e;
  }
}

// «Дэлхий хаана»: супер админы сонгосон олон улсын байгууллага, сэтгүүлийн албан бус мэдээний хаягууд (2026-12-08).
// Тус бүрд байгууллага (clubs.world, бот хаяггүй) нэг удаа үүснэ; лого, ковероо супер админ Админ > Ботууд-аас шууд засна.
// Vercel-ийн preview нь жинхэнэ санг ашигладаг тул preview дээр үүсгэхгүй (нэгтгэсний дараа сайт дээр үүснэ).
// world_seed-д бичигдсэн нэрийг дахин үүсгэхгүй (супер админ устгасан ч эргэж гарч ирэхгүй).
export const WORLD_SEED = [
  ["NASA", "https://www.nasa.gov"], ["ESA", "https://www.esa.int"], ["CERN", "https://home.cern"],
  ["SpaceX", "https://www.spacex.com"], ["WHO", "https://www.who.int"], ["Colossal Biosciences", "https://colossal.com"],
  ["Nature", "https://www.nature.com"], ["Science", "https://www.science.org"], ["Cell", "https://www.cell.com"],
  ["National Geographic", "https://www.nationalgeographic.com"], ["ScienceAlert", "https://www.sciencealert.com"],
  ["Space.com", "https://www.space.com"], ["Quanta Magazine", "https://www.quantamagazine.org"], ["Phys.org", "https://phys.org"],
  ["ScienceDaily", "https://www.sciencedaily.com"], ["New Scientist", "https://www.newscientist.com"], ["Neuralink", "https://neuralink.com"],
  ["Physics Today", "https://physicstoday.aip.org"], ["The Lancet", "https://www.thelancet.com"], ["Discover Magazine", "https://www.discovermagazine.com"],
];
// Профайлын тухай, огноо, хаяг, холбоо барих, сошиал мэдээллийг тэмдэг (marker) бүрээр нэг л удаа бичнэ
const worldDetails = (details, marker) => [
  sql`WITH d AS (
        SELECT key AS name, value AS v FROM jsonb_each(${JSON.stringify(details)}::jsonb)
        WHERE NOT EXISTS (SELECT 1 FROM world_seed WHERE name = ${marker})
      )
      UPDATE clubs c SET about = d.v->>'about', founded = (d.v->>'founded')::date,
        country = d.v->>'country', city = d.v->>'city', address = d.v->>'address',
        lat = (d.v->>'lat')::float8, lng = (d.v->>'lng')::float8,
        email = d.v->>'email', phone = d.v->>'phone', socials = COALESCE(d.v->'socials', '{}'::jsonb), updated_at = now()
      FROM d WHERE c.world AND c.kind = 'org' AND lower(c.name) = lower(d.name)`,
  sql`INSERT INTO world_seed (name) VALUES (${marker}) ON CONFLICT DO NOTHING`,
];
// Ботын мэдээний шошгыг хасах загвар (Postgres regex): төгсгөлийн «Эх сурвалж: ...» мөр, «Сэтгүүлчийн дүгнэлт:» угтвар
const SRC_LINE = String.raw`\s*Эх сурвалж:[^\n]*\s*$`;
const VERDICT = String.raw`Сэтгүүлчийн дүгнэлт:\s*`;
let worldSeeded = false;
async function seedWorld() {
  if (worldSeeded || process.env.VERCEL_ENV === "preview") return;
  worldSeeded = true;
  try {
    const about = `Тус байгууллагын нээлттэй мэдээг ${SITE_NAME} редакц монгол хэлээр товчлон хүргэдэг албан бус хаяг. Энэ нь байгууллагын албан ёсны хаяг биш.`;
    const names = WORLD_SEED.map((x) => x[0]);
    const sites = WORLD_SEED.map((x) => x[1]);
    await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(7203115)`,
      sql`CREATE TABLE IF NOT EXISTS world_seed (name TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
      sql`WITH orgs AS (
            INSERT INTO clubs (kind, name, about, website, category, field, specs, country, city, leader_id, world)
            SELECT 'org', s.name, ${about}, s.site, i.cat, coalesce(i.act, 'Шинжлэх ухааны сэтгүүл зүй'), i.spec, i.country, i.city, NULL, true
            FROM unnest(${names}::text[], ${sites}::text[]) AS s(name, site)
            LEFT JOIN unnest(${WORLD_INFO.map((x) => x[0])}::text[], ${WORLD_INFO.map((x) => x[1])}::text[],
                             ${WORLD_INFO.map((x) => x[2])}::text[], ${WORLD_INFO.map((x) => x[3])}::text[],
                             ${WORLD_INFO.map((x) => x[4])}::text[], ${WORLD_INFO.map((x) => x[5])}::text[]) AS i(name, cat, act, spec, country, city) ON i.name = s.name
            WHERE NOT EXISTS (SELECT 1 FROM world_seed w WHERE w.name = s.name)
              AND NOT EXISTS (SELECT 1 FROM clubs c WHERE lower(c.name) = lower(s.name))
            RETURNING name
          )
          INSERT INTO world_seed (name) SELECT name FROM orgs ON CONFLICT DO NOTHING`,
      // Аль хэдийн байгаа (гараар үүсгэсэн) нэрийг ч тэмдэглэнэ, дахин оролдохгүй
      sql`INSERT INTO world_seed (name) SELECT s FROM unnest(${names}::text[]) s
          WHERE EXISTS (SELECT 1 FROM clubs c WHERE lower(c.name) = lower(s)) ON CONFLICT DO NOTHING`,
      // Хэрэглэгч 2026-12-08: «Дэлхий хаана» байгууллагад бот хаяг хэрэггүй. Өмнө үүссэн ботуудыг устгана:
      // мэдээг нь супер админд шилжүүлж (бичээч зөвхөн редакцад харагдана), мэдэгдлийг хадгалж, дараа нь ботыг устгана.
      sql`CREATE TEMP TABLE IF NOT EXISTS world_bots ON COMMIT DROP AS
          SELECT u.id, COALESCE(u.bot_by, (SELECT id FROM users WHERE role = 'superadmin' AND NOT is_bot ORDER BY id LIMIT 1)) AS owner
          FROM clubs c JOIN users u ON u.id = c.leader_id WHERE c.world AND u.is_bot`,
      sql`UPDATE posts p SET author_id = b.owner FROM world_bots b WHERE p.author_id = b.id AND b.owner IS NOT NULL`,
      sql`UPDATE notifications n SET actor_id = NULL FROM world_bots b WHERE n.actor_id = b.id`,
      sql`UPDATE clubs c SET leader_id = NULL FROM world_bots b WHERE c.leader_id = b.id`,
      sql`DELETE FROM users u USING world_bots b WHERE u.id = b.id AND b.owner IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM posts p WHERE p.author_id = u.id)`,
      // Хэрэглэгч 2026-12-08: CERN-ээс бусад байгууллагын тухай, огноо, хаяг, холбоо барих, сошиал мэдээллийг нэг л удаа бөглөнө
      // (лого, ковер хэвээр). Дараа нь супер админы засвар дарагдахгүй: world_seed-ийн тэмдгээр нэг удаа ажиллана.
      ...worldDetails(WORLD_DETAILS, "details:2026-12-08"),
      // Хэрэглэгч 2026-12-09: шинэ 3 байгууллагын мэдээлэл (өөр тэмдэг тул өмнөх 16-гийн засвар дарагдахгүй)
      ...worldDetails(WORLD_DETAILS_2, "details:2026-12-09"),
      // Хэрэглэгч 2026-12-11: хянагдаагүй болон бэлэн (нийтлэгдээгүй) ботын мэдээнээс «Сэтгүүлчийн дүгнэлт:» шошго,
      // төгсгөлийн «Эх сурвалж: ...» мөрийг нэг удаа хасна (агуулга хэвээр). bot_original-ийг ч адил засна,
      // эс тэгвээс бот үүнийг редакторын засвар гэж ойлгоно.
      sql`UPDATE posts SET
            body = regexp_replace(regexp_replace(body, ${SRC_LINE}, ''), ${VERDICT}, '', 'g'),
            meta = CASE WHEN meta ? 'bot_original' THEN jsonb_set(meta, '{bot_original,body}', to_jsonb(
              regexp_replace(regexp_replace(COALESCE(meta->'bot_original'->>'body', ''), ${SRC_LINE}, ''), ${VERDICT}, '', 'g')))
              ELSE meta END
          WHERE meta->>'world' = 'true' AND status IN ('pending', 'ready')
            AND NOT EXISTS (SELECT 1 FROM world_seed WHERE name = 'labels:2026-12-11')`,
      sql`INSERT INTO world_seed (name) VALUES ('labels:2026-12-11') ON CONFLICT DO NOTHING`,
      // 2026-12-24: сайтын нэр «Science Spark» -> «Гэж Юу Вэ?»: хадгалсан танилцуулгад нэг удаа солино
      sql`UPDATE clubs SET about = replace(about, 'Science Spark', ${SITE_NAME})
          WHERE world AND about LIKE '%Science Spark%' AND NOT EXISTS (SELECT 1 FROM world_seed WHERE name = 'rebrand:2026-12-24')`,
      sql`INSERT INTO world_seed (name) VALUES ('rebrand:2026-12-24') ON CONFLICT DO NOTHING`,
    ]);
  } catch (e) {
    worldSeeded = false; // дараагийн хандалтаар дахин оролдоно
  }
}

// Хүснэгтүүд байхгүй эсвэл хуучин бол эхний хандалт дээр нэг гүйлгээгээр (нэг хүсэлтээр) шинэчилнэ.
export function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      if ((await storedVersion()) >= SCHEMA_VERSION) return seedWorld();
      await sql.transaction([
        // Хэд хэдэн сервер зэрэг асвал ээлжилж ажиллана
        sql`SELECT pg_advisory_xact_lock(7203114)`,
        ...STEPS(),
        sql`CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
        sql`INSERT INTO schema_meta (id, version) VALUES (1, ${SCHEMA_VERSION})
            ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, updated_at = now()`,
      ]);
      await seedWorld();
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

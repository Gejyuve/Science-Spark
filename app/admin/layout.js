import Link from "next/link";
import TopNav from "../components/TopNav";
import { redirect } from "next/navigation";
import { sql, ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { visibleSections, isAdminRole, homeFor } from "@/lib/admin";
import AdminNav from "./_c/AdminNav";
import { SITE_NAME } from "@/lib/brand";
import BrandMark from "@/app/components/BrandMark";

export const dynamic = "force-dynamic";
export const metadata = { title: "Редакц, Админ" };

// Figma: Админ боард. Нэг боард - супер админд бүх хэсэг, админд зөвшөөрөгдсөн хэсгүүд.
export default async function AdminLayout({ children }) {
  const user = await getUser();
  if (!isAdminRole(user)) redirect("/");
  await ensureSchema();

  let pending = 0;
  let requests = 0;
  let logic = 0;
  let finance = 0;
  let del = 0;
  let mag = 0;
  let merch = 0;
  let prod = 0;
  try {
    const [c] = await sql`SELECT (SELECT COUNT(*) FROM posts WHERE status = 'pending')::int AS p,
      (SELECT COUNT(*) FROM reviewer_requests WHERE status = 'pending')::int AS r,
      (SELECT COUNT(*) FROM logic_reports WHERE status = 'open')::int AS l,
      ((SELECT COUNT(*) FROM payment_requests WHERE status = 'pending') + (SELECT COUNT(*) FROM withdrawals WHERE status = 'pending'))::int AS f,
      (SELECT COUNT(*) FROM users WHERE delete_pending_at IS NOT NULL)::int AS d,
      ((SELECT COUNT(*) FROM magazine_orders WHERE status = 'paid') + (SELECT COUNT(*) FROM magazine_requests WHERE status = 'new'))::int AS m,
      ((SELECT COUNT(*) FROM merchants WHERE status = 'pending_review')
        + (SELECT COUNT(DISTINCT b.merchant_id) FROM merchant_bank_accounts b JOIN merchants x ON x.id = b.merchant_id
           WHERE b.status = 'pending' AND x.status IN ('approved', 'suspended')))::int AS mc,
      (SELECT COUNT(*) FROM products WHERE status = 'pending_review')::int AS pr`;
    pending = c.p;
    requests = c.r;
    logic = c.l;
    finance = c.f;
    del = c.d;
    mag = c.m;
    merch = c.mc;
    prod = c.pr;
  } catch (e) {}
  const sup = user.role === "superadmin";
  // Санхүү, устгах дарааллын тоо зөвхөн шийдэх эрхтэй супер админд
  const badges = { content: pending, requests, logic, finance: sup ? finance : 0, users: sup ? del : 0, magazine: sup ? mag : 0, products: prod + (sup ? merch : 0) };
  const items = visibleSections(user).filter((s) => !s.hidden).map((s) => ({ ...s, badge: badges[s.key] || null }));
  return (
    <div className="adm">
      <aside className="adm-side">
        <Link href={homeFor(user)} className="adm-brand">
          <img src="/icons/a_brand.svg" width={22} height={22} alt="" />
          <b>{SITE_NAME}</b>
        </Link>
        <span className="adm-chip">{user.role === "superadmin" ? "СУПЕР АДМИН, РЕДАКЦ" : "АДМИН, РЕДАКЦ"}</span>
        <AdminNav items={items} />
        <span className="ss-grow" />
        <Link href="/" className="adm-back">
          <BrandMark size={36} />
          <span>← Буцах</span>
        </Link>
      </aside>
      <main className="adm-main">
        <TopNav />
        {children}
      </main>
    </div>
  );
}

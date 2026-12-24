import { redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { getUser, needsName } from "@/lib/auth";
import { loadSettings } from "@/lib/settings";
import { merchantOpenFor, loadMerchant } from "@/lib/merchant";
import { merchantStage } from "@/lib/market";
import Shell from "../../components/Shell";
import ProductForm from "../ProductForm";
import TypeRequest from "../TypeRequest";
import { typesOf } from "@/lib/market-shared";
import Link from "next/link";
import { SITE_WITH } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Бүтээгдэхүүн байршуулах" };

export default async function NewProduct({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login?next=/market/new");
  if (needsName(user)) redirect("/profile/edit");
  if (user.is_bot || !(await merchantOpenFor(user))) redirect("/");
  await ensureSchema();
  const [s, m] = await Promise.all([loadSettings(), loadMerchant({ userId: user.id })]);
  const stage = merchantStage(m);
  return (
    <Shell user={user} header="nav">
      <div className="mc-page mk-page">
        {sp.error && <p className="mc-flash bad">{sp.error}</p>}
        {sp.ok && <p className="mc-flash ok">{sp.ok}</p>}
        <section className="pf-card mk-title"><small>Маркет</small><h1>Бүтээгдэхүүн байршуулах</h1></section>
        <ProductForm p={null} tariff={s.ubcab || {}} types={typesOf(s)} stage={stage} />
        {!["ready", "blocked"].includes(stage) && (
          <section className="pf-card" id="agreement">
            <h2>Мерчантын гэрээ</h2>
            <p className="mc-note">Маркетад борлуулахын тулд байгууллага тань {SITE_WITH} зуучлалын гэрээ байгуулна. Шимтгэл 4%. Ноорог хадгалсны дараа энэ хуудсанд гэрээний алхам гарна.</p>
            <p className="mc-note"><Link href="/merchant/agreement/draft" className="mc-link">Гэрээний төслийг унших</Link>, <Link href="/merchant" className="mc-link">Мерчантын бүртгэл</Link></p>
          </section>
        )}
        <TypeRequest back="/market/new" />
      </div>
    </Shell>
  );
}

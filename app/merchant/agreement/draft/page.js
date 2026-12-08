import Link from "next/link";
import { redirect } from "next/navigation";
import { ensureSchema } from "@/lib/db";
import { getUser, needsName } from "@/lib/auth";
import { loadSettings } from "@/lib/settings";
import { merchantOpenFor, loadMerchant, ledOrg } from "@/lib/merchant";
import { currentVersion, buildContent } from "@/lib/merchant-agreement";
import Shell from "../../../components/Shell";
import AgreementDoc from "../AgreementDoc";
import PrintButton from "../PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Мерчантын гэрээний төсөл · Science Spark" };

// Мерчантын гэрээний төсөл: бүртгэл, данс бүрдээгүй байсан ч гэрээний эхийг урьдчилж уншина.
// Мерчантын мэдээлэл байвал түүгээр, байхгүй бол хоосон талтай харуулна. Баталгаажуулах боломжгүй, зөвхөн унших.
export default async function AgreementDraftPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/merchant/agreement/draft");
  if (needsName(user)) redirect("/profile/edit");
  if (user.is_bot || !(await merchantOpenFor(user))) redirect("/");
  await ensureSchema();
  const [s, m, org, version] = await Promise.all([loadSettings(), loadMerchant({ userId: user.id }), ledOrg(user.id), currentVersion()]);
  const merchant = m || { id: 0, type: "business", legal_name: org?.name || "", business: { legal_name: org?.name || "" }, individual: {} };
  const bank = m ? m.bank || m.pendingBank : null;
  const content = buildContent({ number: "-", version, merchant, company: s.company || {}, bank });
  if (!m && !org) content.merchant.name = "………………………";
  if (!content.platform.name) content.platform.name = "………………………";
  const a = { content, status: "draft" };

  return (
    <Shell user={user} header="nav">
      <div className="mc-page ag-page">
        <section className="pf-card mc-status ag-head">
          <div className="mc-status-top">
            <div>
              <small><Link href="/merchant">Мерчант</Link></small>
              <h1>Мерчантын гэрээний төсөл</h1>
            </div>
          </div>
          <p className="mc-note">Урьдчилж унших хувилбар. Гэрээг мерчантын бүртгэл баталгаажсаны дараа и-мэйл кодоор баталгаажуулна. <Link href="/merchant/agreement" className="mc-link">Миний гэрээ</Link></p>
          <div className="ag-tools"><PrintButton /></div>
        </section>
        <AgreementDoc a={a} />
      </div>
    </Shell>
  );
}

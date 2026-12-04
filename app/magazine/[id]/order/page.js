import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { canSeeMagazine, getIssue, issueProductId } from "@/lib/magazine";
import { unitPrice } from "@/lib/magazine-shared";
import { fmtMnt } from "@/lib/money";
import Shell from "../../../components/Shell";
import { IssueMock } from "../../Bits";
import OrderSection from "../../OrderSection";

export const dynamic = "force-dynamic";
export const metadata = { title: "Биет хувь захиалах · Сэтгүүл · Science Spark" };

// Захиалга маркетын бүтээгдэхүүний хуудсанд хийгдэнэ. Дугаар маркетад гараагүй үед л энд захиална.
export default async function OrderPage({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  if (!canSeeMagazine(user)) notFound();
  await ensureSchema();
  const issue = await getIssue(id, user);
  if (!issue || issue.status !== "published" || !issue.print_price) notFound();
  const pid = await issueProductId(issue.id);
  if (pid) redirect(`/market/${pid}${sp.error ? `?error=${encodeURIComponent(sp.error)}#order` : ""}`);
  const unit = unitPrice(issue, !!user);
  return (
    <Shell user={user} active="/magazine" header={false}>
      <div className="mz-page">
        <section className="ss-card mz-head small">
          <IssueMock issue={issue} />
          <div className="mz-info">
            <Link href={`/magazine/${issue.id}`} className="mz-crumb">№{issue.number} дугаар</Link>
            <h1>Биет хувь захиалах</h1>
            <p className="mz-meta">{issue.title} · нэг хувь {user ? <><s>{fmtMnt(issue.print_price)}</s> {fmtMnt(unit)}</> : fmtMnt(issue.print_price)} · UBCab Express хүргэлт</p>
          </div>
        </section>
        <OrderSection user={user} issue={issue} error={sp.error} />
      </div>
    </Shell>
  );
}

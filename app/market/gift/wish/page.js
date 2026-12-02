import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser, displayName } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { UB_DISTRICTS } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import Shell from "../../../components/Shell";
import { Avatar } from "../../../components/Bits";
import WishForm from "./WishForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сэтгүүл бэлгэнд авах хүсэлт · Science Spark" };

// Сургууль, номын сан, клуб зэрэг газар сэтгүүл бэлгэнд авах хүсэлтээ бүртгэнэ (бүртгэлтэй гишүүн)
export default async function WishPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login?next=/market/gift/wish");
  await ensureSchema();
  return (
    <Shell user={user} header="nav">
      <div className="mk-page mg-gift">
        <section className="pf-card mg-wish-head">
          <h1>Сэтгүүл бэлгэнд авах хүсэлт</h1>
          <Link href={`/u/${user.id}`} className="mg-wish-who">
            <Avatar user={user} size={44} />
            <span><b>{displayName(user)}</b><small>Хүсэлт гаргагч</small></span>
          </Link>
        </section>
        <section className="mz-order-sec">
          {sp.error && <p className="adm-flash bad">{sp.error}</p>}
          <WishForm cities={MN_CITIES} districts={UB_DISTRICTS} />
        </section>
      </div>
    </Shell>
  );
}

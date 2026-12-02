import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { UB_DISTRICTS } from "@/lib/magazine-shared";
import { MN_CITIES } from "@/lib/profile";
import Shell from "../../../components/Shell";
import WishForm from "./WishForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сэтгүүл бэлэгт авах хүсэлт · Science Spark" };

// Сургууль, номын сан, клуб зэрэг газар сэтгүүл бэлэгт авах хүсэлтээ бүртгэнэ (бүртгэлтэй гишүүн)
export default async function WishPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login?next=/market/gift/wish");
  await ensureSchema();
  return (
    <Shell user={user} header="nav">
      <div className="mk-page mg-gift">
        <section className="pf-card mg-wish-head">
          <h1>Сэтгүүл бэлэгт авах хүсэлт</h1>
          <p>Газрын нэр, яагаад хэрэгтэй байгаа тайлбар, таны профайл «Сэтгүүл бэлэгт авахыг хүсэж буй газрууд» хэсэгт харагдана. Хүлээн авагчийн нэр, утас, хаяг нийтэд харагдахгүй, зөвхөн хүргэлтэд очно.</p>
          <Link href="/market/gift#wishes" className="mc-link">← Буцах</Link>
        </section>
        <section className="mz-order-sec">
          {sp.error && <p className="adm-flash bad">{sp.error}</p>}
          <WishForm cities={MN_CITIES} districts={UB_DISTRICTS} />
        </section>
      </div>
    </Shell>
  );
}

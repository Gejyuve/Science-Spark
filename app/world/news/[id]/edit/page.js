import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, isStaff, realUser } from "@/lib/auth";
import { isWorldPost } from "@/lib/world-shared";
import { saveWorldNews } from "../../../../admin/bots/actions";
import PostForm from "../../../../components/PostForm";
import DeleteButton from "./DeleteButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Мэдээ хянах | Science Spark" };

// «Дэлхий хаана» мэдээг хянах: редакц агуулга, эх сурвалж, зургийг засаж, нийтэлнэ эсвэл буцаана.
// «Хадгалах» нь төлөвийг өөрчлөхгүй.
export default async function WorldNewsEdit({ params, searchParams }) {
  const me = realUser(await getUser());
  if (!isStaff(me)) redirect("/");
  const { id } = await params;
  const { error } = await searchParams;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  await ensureSchema();
  const [post] = await sql`SELECT p.*, c.name AS org_name FROM posts p LEFT JOIN clubs c ON c.id = p.club_id WHERE p.id = ${n}`;
  if (!post || !isWorldPost(post) || post.status === "removed") notFound();
  const open = post.status !== "published";
  const opts = Array.isArray(post.meta?.image_options) ? post.meta.image_options : [];
  // Ботын санал болгосон 3 зураг: аль нэгийг ковер болгоно
  const picks = opts.length > 1 && (
    <section className="wr-card">
      <div className="wr-sec-head"><div><h2>Санал болгосон зургууд</h2><p>Аль нэгийг нь сонговол ковер болно. Өөр зураг оруулах бол дээрх ковер хэсгээс солино.</p></div></div>
      <div className="wn-picks">
        {opts.map((o) => (
          <div key={o.id} className={"wn-pick" + (o.id === post.image_id ? " on" : "")}>
            <img src={`/img/${o.id}`} alt="" loading="lazy" />
            <small>{o.source}</small>
            {o.id === post.image_id
              ? <span className="wn-pick-on">Ковер</span>
              : <button type="submit" name="pick" value={o.id} className="wr-cancel" formNoValidate>Ковер болгох</button>}
          </div>
        ))}
      </div>
    </section>
  );
  const panel = open ? (<>{picks}
    <section className="wr-card">
      <div className="wr-sec-head"><div><h2>Шийдвэр</h2><p>Агуулга, эх сурвалж, зургийг шалгаж засаад нийтэлнэ үү. Буцаавал тайлбараа бичнэ.</p></div></div>
      <div className="wn-decide">
        <textarea name="note" maxLength={1000} placeholder="Буцаах шалтгаан (буцаахад заавал)" defaultValue={post.review_note || ""} />
        <div className="wn-decide-row">
          <button type="submit" name="decision" value="approve" className="wr-go">Нийтлэх</button>
          {post.status === "pending" && <button type="submit" name="decision" value="reject" className="wr-cancel" formNoValidate>Буцаах</button>}
          <span className="ss-grow" />
          <DeleteButton />
        </div>
      </div>
    </section>
  </>) : (
    <section className="wr-card">
      <div className="wn-decide-row"><label className="ed-note" style={{ flex: 1 }}><span>Юу зассан бэ? (засварын түүхэнд нийтэд харагдана)</span><input name="edit_note" maxLength={300} /></label><DeleteButton /></div>
    </section>
  );
  return (
    <PostForm
      action={saveWorldNews}
      post={post}
      error={error}
      rules={false}
      kinds={["Мэдээ"]}
      locked={{}}
      submit="Хадгалах"
      draftKey={`ss-draft:world:${post.id}`}
      heading={`${post.org_name || "Дэлхий хаана"}: мэдээ хянах`}
      panel={panel}
      extra={<Link href="/admin/bots#news" className="wr-cancel">Буцах</Link>}
    />
  );
}

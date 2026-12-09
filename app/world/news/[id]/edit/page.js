import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, isStaff, realUser } from "@/lib/auth";
import { isWorldPost, ubInput, ubWhen } from "@/lib/world-shared";
import { saveWorldNews } from "../../../../admin/bots/actions";
import PostForm from "../../../../components/PostForm";
import DeleteButton from "./DeleteButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Мэдээ хянах | Science Spark" };

// «Дэлхий хаана» мэдээг хянах: редакц агуулга, эх сурвалж, зургийг засаж, «Бэлэн» болгоно эсвэл буцаана.
// Бэлэн мэдээг цаг товлож эсвэл шууд нийтэлнэ.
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
  // Ботын санал болгосон зургууд (3 зураг + инфографик): аль нэгийг ковер болгоно
  const picks = opts.some((o) => o.id !== post.image_id) && (
    <section className="wr-card">
      <div className="wr-sec-head"><div><h2>Санал болгосон зургууд</h2><p>Аль нэгийг нь сонговол ковер болно. Инфографикийг ковер болгох эсвэл татаж аваад агуулга дотор оруулж болно. Өөр зураг оруулах бол дээрх ковер хэсгээс солино.</p></div></div>
      <div className="wn-picks">
        {opts.map((o) => (
          <div key={o.id} className={"wn-pick" + (o.id === post.image_id ? " on" : "")}>
            <img src={`/img/${o.id}`} alt="" loading="lazy" />
            <small>{o.source}</small>
            {o.id === post.image_id
              ? <span className="wn-pick-on">Ковер</span>
              : <button type="submit" name="pick" value={o.id} className="wr-cancel" formNoValidate>Ковер болгох</button>}
            {o.info && <a href={`/img/${o.id}`} download={`infographic-${post.id}.webp`} className="wn-dl">Татах</a>}
          </div>
        ))}
      </div>
    </section>
  );
  const ready = post.status === "ready";
  const at = post.meta?.publish_at || null;
  // Анхны утга: товлосон цаг, эс бөгөөс маргааш 09:00 (Улаанбаатар)
  const tomorrow = new Date(Date.now() + 8 * 3600000 + 86400000).toISOString().slice(0, 10) + "T09:00";
  const panel = open ? (<>{picks}
    {ready ? (
      <section className="wr-card">
        <div className="wr-sec-head"><div><h2>Нийтлэх цаг</h2><p>{at ? <>Энэ мэдээ <b>{ubWhen(at)}</b>-д (Улаанбаатарын цагаар) автоматаар нийтлэгдэнэ.</> : "Мэдээ хянагдаж бэлэн боллоо. Нийтлэх цагаа товлох эсвэл одоо нийтэлнэ үү."}</p></div></div>
        <div className="wn-decide">
          <label className="wn-when"><span>Огноо, цаг (Улаанбаатар)</span><input type="datetime-local" name="publish_at" defaultValue={at ? ubInput(at) : tomorrow} /></label>
          <div className="wn-decide-row">
            <button type="submit" name="decision" value="schedule" className="wr-go">{at ? "Цагийг өөрчлөх" : "Цаг товлох"}</button>
            <button type="submit" name="decision" value="approve" className="wr-cancel">Одоо нийтлэх</button>
            {at && <button type="submit" name="decision" value="unschedule" className="wr-cancel" formNoValidate>Товлолт цуцлах</button>}
            <span className="ss-grow" />
            <DeleteButton />
          </div>
        </div>
      </section>
    ) : (
      <section className="wr-card">
        <div className="wr-sec-head"><div><h2>Шийдвэр</h2><p>Агуулга, эх сурвалж, зургийг шалгаж засаад «Хянаж дууссан» дарна уу. Мэдээ «Бэлэн» хэсэгт орж, тэндээс нийтлэх цагийг товлоно. Буцаавал тайлбараа бичнэ.</p></div></div>
        <div className="wn-decide">
          <textarea name="note" maxLength={1000} placeholder="Буцаах шалтгаан (буцаахад заавал)" defaultValue={post.review_note || ""} />
          <div className="wn-decide-row">
            <button type="submit" name="decision" value="ready" className="wr-go">Хянаж дууссан</button>
            {post.status === "pending" && <button type="submit" name="decision" value="reject" className="wr-cancel" formNoValidate>Буцаах</button>}
            <span className="ss-grow" />
            <DeleteButton />
          </div>
        </div>
      </section>
    )}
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
      heading={`${post.org_name || "Дэлхий хаана"}: ${ready ? "бэлэн мэдээ" : "мэдээ хянах"}`}
      panel={panel}
      extra={<Link href={ready ? "/admin/bots?wn=ready#news" : "/admin/bots#news"} className="wr-cancel">Буцах</Link>}
    />
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sql, ensureSchema } from "@/lib/db";
import { getUser, isStaff, realUser } from "@/lib/auth";
import { isWorldPost } from "@/lib/world-shared";
import { saveWorldNews } from "../../../../admin/bots/actions";
import PostForm from "../../../../components/PostForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Мэдээ засах | Science Spark" };

// «Дэлхий хаана» мэдээг редакц бүтнээр нь засна. Хянуулж буй мэдээ хянуулж буй хэвээр, нийтлэгдсэн нь нийтлэгдсэн хэвээр үлдэнэ.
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
  const state = post.status === "published" ? "нийтлэгдсэн хэвээр, сайтад шууд шинэчлэгдэнэ" : "хянуулж буй хэвээр үлдэнэ";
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
      heading={`${post.org_name || "Дэлхий хаана"}: мэдээ засах`}
      extra={<>
        <p className="ed-live">Хадгалахад мэдээ {state}.</p>
        <Link href="/admin/bots#news" className="wr-cancel">Цуцлах</Link>
      </>}
    />
  );
}

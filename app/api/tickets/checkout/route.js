import { ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getCheckout, syncCheckout } from "@/lib/tickets";

export const dynamic = "force-dynamic";

// Тасалбарын төлбөрийн хуудас хэдэн секунд тутам асууна (QpayBox)
export async function GET(req) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  await ensureSchema();
  const c = await getCheckout(new URL(req.url).searchParams.get("code") || "");
  if (!c || c.user_id !== user.id) return Response.json({ error: "not_found" }, { status: 404 });
  const st = c.status === "pending" ? await syncCheckout(c, 3000) : c.status;
  return Response.json({ status: st === "paid" ? "confirmed" : st }, { headers: { "Cache-Control": "no-store" } });
}

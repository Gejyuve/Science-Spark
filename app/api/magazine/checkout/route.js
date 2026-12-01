import { ensureSchema } from "@/lib/db";
import { getCheckout, syncCheckout } from "@/lib/magazine";

export const dynamic = "force-dynamic";

// Сэтгүүлийн шууд төлбөрийн хуудас хэдэн секунд тутам асууна. Код нь өөрөө нууц тул нэвтрэх шаардлагагүй (зочин).
export async function GET(req) {
  await ensureSchema();
  const c = await getCheckout(new URL(req.url).searchParams.get("code") || "");
  if (!c) return Response.json({ error: "not_found" }, { status: 404 });
  const st = c.status === "pending" ? await syncCheckout(c, 3000) : c.status;
  return Response.json({ status: st === "paid" ? "confirmed" : st }, { headers: { "Cache-Control": "no-store" } });
}

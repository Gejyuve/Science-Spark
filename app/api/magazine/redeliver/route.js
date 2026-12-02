import { ensureSchema } from "@/lib/db";
import { getRedelivery, syncRedelivery } from "@/lib/redeliver";

export const dynamic = "force-dynamic";

// Дахин хүргэлтийн төлбөрийн хуудас хэдэн секунд тутам асууна. Код нь өөрөө нууц тул нэвтрэх шаардлагагүй (зочин).
export async function GET(req) {
  await ensureSchema();
  const r = await getRedelivery(new URL(req.url).searchParams.get("code") || "");
  if (!r) return Response.json({ error: "not_found" }, { status: 404 });
  const st = r.status === "pending" ? await syncRedelivery(r, 3000) : r.status;
  return Response.json({ status: st === "paid" ? "confirmed" : st }, { headers: { "Cache-Control": "no-store" } });
}

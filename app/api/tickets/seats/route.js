import { ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { seatState } from "@/lib/tickets";

export const dynamic = "force-dynamic";

// Суудал сонгох хуудас хэдэн секунд тутам зарагдсан, түр барьсан суудлыг шинэчилнэ
export async function GET(req) {
  const post = Number(new URL(req.url).searchParams.get("post"));
  if (!Number.isInteger(post) || post <= 0) return Response.json({ error: "bad" }, { status: 400 });
  await ensureSchema();
  const user = await getUser();
  return Response.json(await seatState(post, user?.id || 0), { headers: { "Cache-Control": "no-store" } });
}

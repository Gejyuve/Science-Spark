import { ensureSchema } from "@/lib/db";
import { remindTomorrow } from "@/lib/tickets";

export const dynamic = "force-dynamic";

// Vercel Cron (vercel.json) өдөр бүр дуудна: маргааш болох эвентийн тасалбартай хүмүүст сануулна.
// CRON_SECRET тохируулсан бол Vercel «Authorization: Bearer ...» толгой илгээнэ. Хүн бүрт нэг л удаа очих тул давтан дуудсан ч аюулгүй.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  await ensureSchema();
  const n = await remindTomorrow();
  return Response.json({ reminded: n });
}

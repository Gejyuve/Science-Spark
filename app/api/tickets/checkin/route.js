import { ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { loadEvent, canManage, checkIn } from "@/lib/tickets";
import { codeFrom, checkInMsg, prettyCode } from "@/lib/tickets-shared";
import { seatLabel } from "@/lib/seatmap-shared";

export const dynamic = "force-dynamic";

// Хаалганы хяналт: камераар уншсан QR эсвэл бичсэн кодоор тасалбарыг «ашигласан» болгоно
export async function POST(req) {
  const user = await getUser();
  if (!user) return Response.json({ ok: false, msg: "Нэвтэрнэ үү" }, { status: 401 });
  await ensureSchema();
  let body = {};
  try { body = await req.json(); } catch (e) {}
  const ev = await loadEvent(body.post);
  if (!ev || !canManage(user, ev)) return Response.json({ ok: false, msg: "Эрх алга" }, { status: 403 });
  const code = codeFrom(body.code);
  if (!code) return Response.json({ ok: false, msg: "Тасалбарын код танигдсангүй" });
  const r = await checkIn(code, ev, user.id);
  const who = r.t?.first_name ? `${r.t.initial}.${r.t.first_name}` : "";
  return Response.json({
    ok: r.ok,
    code: prettyCode(code),
    type: [r.t?.type_name, r.t?.seat ? seatLabel(r.t.seat) : null].filter(Boolean).join(" · "),
    who,
    msg: r.ok ? "Орлоо" : checkInMsg(r),
  }, { headers: { "Cache-Control": "no-store" } });
}

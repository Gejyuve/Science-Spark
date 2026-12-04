import Link from "next/link";
import { JOIN_SECTION } from "@/lib/magazine-join";
import { REQUEST_STATUS } from "@/lib/magazine-shared";
import { phoneFmt } from "../Bits";

const when = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Ulaanbaatar" }).slice(0, 16).replaceAll("-", ".");

// Сэтгүүлд оролцох нэг санал (редакцын хариулах карт). action: серверийн үйлдэл, st: буцах төлвийн таб
export default function JoinCard({ r, action, st = "", who }) {
  const sec = JOIN_SECTION[r.section];
  return (
    <form action={action} className="adm-card mz-order mj-card" id={`r${r.id}`} style={{ "--mj": sec?.color || "#0f8f84", "--mji": sec?.ink || sec?.color || "#0f8f84" }}>
      <input type="hidden" name="rid" value={r.id} />
      <input type="hidden" name="st" value={st} />
      <div className="mz-order-top">
        <span className="mj-pill">{sec?.name || "Сэтгүүлд оролцох"}{r.rubric ? ` · ${r.rubric}` : ""}</span>
        <span className={"adm-pill " + (REQUEST_STATUS[r.status]?.[1] || "")}>{REQUEST_STATUS[r.status]?.[0] || r.status}</span>
        <small>{when(r.created_at)}{r.number ? ` · №${r.number} дугаарт` : ""} · {r.user_id ? <Link href={`/u/${r.user_id}`}>{who || r.name}</Link> : r.name}</small>
      </div>
      {r.title && <b className="mj-title">{r.title}</b>}
      <p className="mz-msg">{r.message}</p>
      <div className="mz-addr">
        <span><small>Зохиогч</small><b>{r.name}</b>{r.job && <span>{r.job}</span>}{r.org && <span>{r.org}</span>}</span>
        <span><small>Холбогдох</small><a href={`tel:${r.phone}`}>{phoneFmt(r.phone)}</a>{r.email && <a href={`mailto:${r.email}`}>{r.email}</a>}</span>
        {r.link && <span><small>Холбоос</small><a href={r.link} target="_blank" rel="noopener noreferrer nofollow">{r.link.replace(/^https?:\/\//, "").slice(0, 60)}</a></span>}
      </div>
      <div className="mz-order-acts">
        <input name="reply" defaultValue={r.reply || ""} maxLength={1000} placeholder="Хариу (зохиогчид харагдана): хугацаа, хэмжээ, дараагийн алхам" />
        {r.status !== "accepted" && r.status !== "done" && <button className="adm-btn teal" name="act" value="accept">Хүлээн авах</button>}
        {r.status !== "done" && <button className="adm-btn teal" name="act" value="done">Нийтлэгдсэн</button>}
        {r.status !== "declined" && r.status !== "done" && <button className="adm-btn danger" name="act" value="decline">Татгалзах</button>}
      </div>
    </form>
  );
}

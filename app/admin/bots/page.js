import Link from "next/link";
import { requireSection } from "@/lib/admin";
import { listBots } from "@/lib/bots";
import { levelFor } from "@/lib/levels";
import { fmtDate } from "@/lib/format";
import Head, { Chip, Flash, who } from "../_c/Head";
import { Avatar } from "../../components/Bits";
import { createBot, switchBot, createWorldOrg } from "./actions";
import { listWorldOrgs, WORLD_TAG, UNOFFICIAL, WORLD_DAILY } from "@/lib/world";
import { ClubAv } from "../../components/ClubBits";

// Бот хаягууд: редакцын админ жагсаалтыг харна; бот үүсгэх, ботоор ажиллах нь зөвхөн супер админд. Ботоор ажиллахдаа сайтад тэр хүн болж нийтэлнэ, оч цуглуулна.
export default async function Bots({ searchParams }) {
  const user = await requireSection("bots");
  const sup = user.role === "superadmin";
  const { ok, error } = await searchParams;
  const [bots, world] = await Promise.all([listBots(), listWorldOrgs()]);
  const worldBots = new Set(world.map((w) => w.bot_id));
  return (
    <>
      <Head user={user} title="Ботууд" sub="Имэйлгүй, супер админ удирддаг хувь хүний хаягууд. Сайтад энгийн хэрэглэгч шиг харагдана." />
      <Flash ok={ok} error={error} />
      <div className="adm-bar">
        {sup ? (<p className="adm-muted bt-note">Бот руу шилжихэд сайт даяар тэр хүнээр нийтэлж, сэтгэгдэл бичиж, оч өгнө. Дээд талын мөрөөс өөртөө буцна. Ботод ирсэн урамшуулал, асуултын шагнал ботын хэтэвчинд орно. Сарын шагналын санд бот оролцохгүй.<br />Автомат даалгавар: {process.env.BOT_API_KEY ? "холбогдсон. Ботын нэрээр бичсэн нийтлэл редакц руу илгээгдэж, танд мэдэгдэл ирнэ." : "холбогдоогүй (Vercel-д BOT_API_KEY нэмээгүй)."}</p>) : (
          <p className="adm-muted bt-note">Эдгээр хаягийг редакц ажиллуулдаг. Ботын нийтлэлийг бусад нийтлэлийн адил хянана. Бот үүсгэх, ботоор ажиллах эрх зөвхөн супер админд.</p>
        )}
        <span className="ss-grow" />
        {sup && <form action={createBot}><button className="adm-btn teal">+ Шинэ бот</button></form>}
      </div>
      <section className="adm-card flush">
        {bots.length === 0 ? (
          <p className="adm-empty">Одоогоор бот алга. «Шинэ бот» дарж профайлыг нь бөглөнө үү.</p>
        ) : (
          <table className="adm-table">
            <thead><tr><th>Бот</th><th>Түвшин</th><th>Оч</th><th>Дагагч</th><th>Нийтлэл</th><th>Үүсгэсэн</th><th></th></tr></thead>
            <tbody>
              {bots.filter((b) => !worldBots.has(b.id)).map((b) => (
                <tr key={b.id}>
                  <td>
                    <span className="adm-user">
                      <Avatar user={b} size={32} />
                      <span><b>{b.first_name ? who(b) : "Нэргүй (профайл бөглөөгүй)"}</b><small>{b.by_first ? `${b.by_initial}.${b.by_first} үүсгэсэн` : ""}</small></span>
                    </span>
                    {b.restricted_at && <Chip tone="bad">Хязгаарласан</Chip>}
                  </td>
                  <td>{levelFor(b.points).n} · {levelFor(b.points).name}</td>
                  <td>{b.points.toLocaleString("en-US")}</td>
                  <td>{b.followers}</td>
                  <td>{b.posts}</td>
                  <td>{fmtDate(b.created_at)}</td>
                  <td className="adm-right">
                    <span className="adm-acts">
                      {b.first_name && <Link href={`/u/${b.id}`} className="adm-btn">Профайл</Link>}
                      {sup && <form action={switchBot}>
                        <input type="hidden" name="to" value={b.id} />
                        {!b.first_name && <input type="hidden" name="next" value="/profile/edit" />}
                        <button className="adm-btn teal">Ботоор ажиллах{b.unread > 0 && <em className="bt-unread">{b.unread}</em>}</button>
                      </form>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {/* «Дэлхий хаана»: олон улсын байгууллагын албан бус мэдээний хаягууд */}
      <h2 className="adm-h2 ww-h">{WORLD_TAG}</h2>
      <div className="adm-bar">
        <p className="adm-muted bt-note">
          Олон улсын байгууллагын (NASA, CERN г.м) нээлттэй мэдээг бот монгол хэлээр товчилж, эх сурвалжийн холбоостой редакц руу илгээнэ. Хянаж нийтэлсэн админы профайл мэдээн дээр «Хянасан» гэж харагдана.
          Профайл, мэдээ бүр дээр «{UNOFFICIAL}» гэж бичигдэнэ. Нэг байгууллагаас өдөрт {WORLD_DAILY} хүртэл мэдээ. Сарын шагналын санд оролцохгүй.
          {sup && <><br />Лого нь барааны тэмдэг: зөвшөөрөлгүй бол албан ёсны логог бүү тавь (NASA-гийн «meatball» лого г.м), оронд нь нэрээ бичсэн энгийн зураг ашиглана.</>}
        </p>
      </div>
      {sup && (
        <form action={createWorldOrg} className="adm-card ww-form">
          <label><span>Байгууллагын нэр</span><input name="name" required maxLength={80} placeholder="Жишээ нь: CERN" /></label>
          <label><span>Албан ёсны вэбсайт</span><input name="website" maxLength={300} placeholder="https://home.cern" /></label>
          <button className="adm-btn teal">+ Хаяг нээх</button>
        </form>
      )}
      <section className="adm-card flush">
        {world.length === 0 ? (
          <p className="adm-empty">Одоогоор {WORLD_TAG} хаяг алга.</p>
        ) : (
          <table className="adm-table">
            <thead><tr><th>Байгууллага</th><th>Дагагч</th><th>Нийтлэгдсэн</th><th>Хянуулж буй</th><th>Нээсэн</th><th></th></tr></thead>
            <tbody>
              {world.map((w) => (
                <tr key={w.id}>
                  <td>
                    <span className="adm-user">
                      <ClubAv c={w} size={32} />
                      <span><b>{w.name}</b><small>{w.website ? w.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : "вэбсайтгүй"} · Бот API org_id: {w.id}</small></span>
                    </span>
                  </td>
                  <td>{w.followers}</td>
                  <td>{w.posts}</td>
                  <td>{w.pending > 0 ? <Link href="/admin/content?status=pending">{w.pending}</Link> : 0}</td>
                  <td>{fmtDate(w.created_at)}</td>
                  <td className="adm-right">
                    <span className="adm-acts">
                      <Link href={`/org/${w.id}`} className="adm-btn">Профайл</Link>
                      {sup && <form action={switchBot}>
                        <input type="hidden" name="to" value={w.bot_id} />
                        <input type="hidden" name="next" value={`/org/${w.id}/edit`} />
                        <button className="adm-btn teal">Лого, мэдээлэл засах{w.unread > 0 && <em className="bt-unread">{w.unread}</em>}</button>
                      </form>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

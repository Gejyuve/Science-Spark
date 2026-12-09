import Link from "next/link";
import { requireSection } from "@/lib/admin";
import { listBots } from "@/lib/bots";
import { levelFor } from "@/lib/levels";
import { fmtDate } from "@/lib/format";
import Head, { Chip, Flash, who } from "../_c/Head";
import { Avatar } from "../../components/Bits";
import { createBot, switchBot, createWorldOrg, setWorldImage } from "./actions";
import { listWorldOrgs, listWorldNews, worldNewsCounts, WORLD_TAG, UNOFFICIAL, WORLD_DAILY } from "@/lib/world";
import ImageInput from "../../components/ImageInput";
import { ClubAv } from "../../components/ClubBits";

const NEWS_TABS = [["pending", "Хянуулж буй"], ["published", "Нийтлэгдсэн"], ["rejected", "Буцаасан"], ["all", "Бүгд"]];
const STATUS = { pending: ["Хянуулж буй", "warn"], published: ["Нийтлэгдсэн", "ok"], rejected: ["Буцаасан", "bad"], draft: ["Ноорог", ""] };

// Бот хаягууд: редакцын админ жагсаалтыг харна; бот үүсгэх, ботоор ажиллах нь зөвхөн супер админд. Ботоор ажиллахдаа сайтад тэр хүн болж нийтэлнэ, оч цуглуулна.
export default async function Bots({ searchParams }) {
  const user = await requireSection("bots");
  const sup = user.role === "superadmin";
  const { ok, error, wn } = await searchParams;
  const tab = NEWS_TABS.some(([k]) => k === wn) ? wn : "pending";
  const [bots, world, news, counts] = await Promise.all([listBots(), listWorldOrgs(), listWorldNews({ status: tab }), worldNewsCounts()]);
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
              {bots.map((b) => (
                <tr key={b.id}>
                  <td>
                    <span className="adm-user">
                      <Avatar user={b} size={32} />
                      <span><b>{b.first_name ? who(b) : "Нэргүй (профайл бөглөөгүй)"}</b><small>{b.by_first ? `${b.by_initial}.${b.by_first} үүсгэсэн` : ""}</small></span>
                    </span>
                    {b.restricted_at && <Chip tone="bad">Хязгаарласан</Chip>}
                  </td>
                  <td>{levelFor(b.points).n}. {levelFor(b.points).name}</td>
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
          Олон улсын байгууллагын (NASA, CERN г.м) нээлттэй мэдээг автомат даалгавар монгол хэлээр товчилж, эх сурвалжийн холбоостой редакц руу илгээнэ. Хянаж нийтэлсэн админы профайл мэдээн дээр «Хянасан» гэж харагдана.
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
                      <span><b>{w.name}</b><small>{w.website ? w.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : "вэбсайтгүй"}, Бот API org_id: {w.id}</small></span>
                    </span>
                  </td>
                  <td>{w.followers}</td>
                  <td>{w.posts}</td>
                  <td>{w.pending > 0 ? <Link href="/admin/content?status=pending">{w.pending}</Link> : 0}</td>
                  <td>{fmtDate(w.created_at)}</td>
                  <td className="adm-right">
                    <span className="adm-acts">
                      <Link href={`/org/${w.id}`} className="adm-btn">Профайл</Link>
                      {sup && <Link href={`/org/${w.id}/edit`} className="adm-btn teal">Лого, мэдээлэл засах</Link>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {/* «Дэлхий хаана» мэдээ: зураг + гарчиг бүхий карт. Мэдээ бүр нэг зурагтай; зураггүй бол энд нэмнэ */}
      <h2 className="adm-h2 ww-h" id="news">{WORLD_TAG} мэдээ</h2>
      <div className="adm-bar">
        <div className="adm-tabs">
          {NEWS_TABS.map(([k, label]) => (
            <Link key={k} href={`/admin/bots?wn=${k}#news`} className={tab === k ? "on" : ""}>{label}<em>{counts[k]}</em></Link>
          ))}
        </div>
        <span className="ss-grow" />
        {counts.noimg > 0 && <Chip tone="bad">Зураггүй: {counts.noimg}</Chip>}
      </div>
      {news.length === 0 ? (
        <section className="adm-card"><p className="adm-empty">Энд мэдээ алга.</p></section>
      ) : (
        <div className="wn-grid">
          {news.map((n) => {
            const [label, tone] = STATUS[n.status] || [n.status, ""];
            return (
              <form key={n.id} action={setWorldImage} className={"adm-card wn-card" + (n.image_id ? "" : " noimg")}>
                <input type="hidden" name="post_id" value={n.id} />
                <input type="hidden" name="tab" value={tab} />
                <ImageInput name="image" aspect={740 / 280} maxW={1600} variant="drop" initial={n.image_id || null} size={false}>
                  <b>Зураг нэмэх</b>
                  <small>Мэдээ бүр нэг зурагтай байна</small>
                </ImageInput>
                <div className="wn-body">
                  <span className="wn-meta"><b>{n.org_name}</b><Chip tone={tone}>{label}</Chip><span>{fmtDate(n.created_at)}</span></span>
                  <Link href={`/post/${n.id}`} className="wn-title">{n.title}</Link>
                  <span className="wn-acts">
                    <Link href={`/post/${n.id}`} className="adm-btn">Унших</Link>
                    <Link href={`/world/news/${n.id}/edit`} className="adm-btn">Засах</Link>
                    {n.status === "pending" && <Link href={`/review/${n.id}`} className="adm-btn teal">Хянах</Link>}
                  </span>
                  <span className="wn-src">
                    <input name="cover_source" required maxLength={150} defaultValue={n.cover?.source || ""} placeholder="Зургийн эх сурвалж (NASA г.м)" />
                    <button className="adm-btn teal">Зураг хадгалах</button>
                  </span>
                </div>
              </form>
            );
          })}
        </div>
      )}
    </>
  );
}

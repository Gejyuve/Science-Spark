"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SeatCanvas from "../../../components/SeatCanvas";
import { seatIndex, MAX_PICK, seatsOf } from "@/lib/seatmap-shared";

const fmt = (n) => `${Math.round(Number(n) || 0).toLocaleString("en-US")}₮`;

// Худалдан авагч ширээ, суудлаа сонгоно. Ширээний дугаар дээр дарвал тэр ширээний сул суудлыг бүгдийг нь сонгоно.
export default function SeatPicker({ postId, map, tiers, initial, loggedIn, action, error }) {
  const [state, setState] = useState(initial);
  const [sel, setSel] = useState([]);
  const [msg, setMsg] = useState("");
  const idx = useMemo(() => seatIndex(map), [map]);
  const tierOf = useMemo(() => Object.fromEntries(tiers.map((t) => [t.id, t])), [tiers]);
  const taken = useMemo(() => new Set([...state.taken, ...state.held]), [state]);
  const mine = useMemo(() => new Set(state.mine), [state]);

  // 15 секунд тутам бусдын авсан суудлыг шинэчилнэ
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/tickets/seats?post=${postId}`, { cache: "no-store" });
        if (r.ok && !stop) {
          const j = await r.json();
          setState(j);
          const gone = new Set([...j.taken, ...j.held, ...j.mine]);
          setSel((s) => s.filter((id) => !gone.has(id)));
        }
      } catch (e) {}
    };
    const t = setInterval(() => !document.hidden && tick(), 15000);
    return () => { stop = true; clearInterval(t); };
  }, [postId]);

  const status = (id) => {
    const s = idx[id];
    if (mine.has(id)) return "mine";
    if (taken.has(id)) return "taken";
    if (!s || !tierOf[s.type]?.open) return "off";
    return sel.includes(id) ? "sel" : "free";
  };
  const color = (type) => tierOf[type]?.color || "#55636b";

  const toggle = (id) => {
    setMsg("");
    const s = status(id);
    if (s === "sel") return setSel((x) => x.filter((y) => y !== id));
    if (s !== "free") return setMsg(s === "taken" ? "Энэ суудлыг өөр хүн авсан байна" : s === "mine" ? "Энэ суудал аль хэдийн таных" : "Энэ суудал зарагдахгүй байна");
    if (sel.length >= MAX_PICK) return setMsg(`Нэг удаад ${MAX_PICK} хүртэл суудал сонгоно`);
    setSel((x) => [...x, id]);
  };
  // Ширээний дугаар дээр дарвал сул суудлуудыг бүгдийг нь сонгох / болиулах
  const table = (n) => {
    setMsg("");
    const t = map.tables.find((x) => x.n === n);
    if (!t) return;
    const ids = seatsOf(t).map((p) => p.id);
    const free = ids.filter((id) => status(id) === "free");
    const chosen = ids.filter((id) => sel.includes(id));
    if (!free.length && chosen.length) return setSel((x) => x.filter((y) => !ids.includes(y)));
    if (!free.length) return setMsg(`Ширээ ${n}-д сул суудал алга`);
    const room = MAX_PICK - sel.length;
    if (room <= 0) return setMsg(`Нэг удаад ${MAX_PICK} хүртэл суудал сонгоно`);
    setSel((x) => [...x, ...free.slice(0, room)]);
  };

  const total = sel.reduce((a, id) => a + (tierOf[idx[id]?.type]?.price || 0), 0);
  const byTable = sel.reduce((m, id) => { const n = idx[id]?.table; (m[n] = m[n] || []).push(id.split("-")[1]); return m; }, {});

  return (
    <div className="sp">
      <div className="sp-legend">
        {tiers.map((t) => (
          <span key={t.id} className={t.open ? "" : "off"}><i style={{ background: t.color }} />{t.name} · {t.price ? fmt(t.price) : "Үнэгүй"}{t.open ? ` · ${t.left} сул` : " · хаагдсан"}</span>
        ))}
        <span><i className="sc-key taken" />Захиалагдсан</span>
        {state.mine.length > 0 && <span><i className="sc-key mine" />Таны суудал</span>}
      </div>
      <SeatCanvas map={map} tierColor={color} seatState={status} onSeat={toggle} onTable={table}>
        {(error || msg) && <p className="sp-msg">{msg || error}</p>}
      </SeatCanvas>
      <p className="sp-hint">Суудал дээр дарж сонгоно. Ширээний дугаар дээр дарвал тэр ширээний сул суудлыг бүгдийг нь сонгоно.</p>
      <div className={"sp-bar" + (sel.length ? " on" : "")}>
        <div className="sp-sel">
          {sel.length ? Object.entries(byTable).map(([n, seats]) => <span key={n}>Ширээ {n}: {seats.join(", ")}</span>) : <span className="muted">Суудал сонгоогүй байна</span>}
        </div>
        <div className="sp-go">
          <b>{sel.length} суудал · {total ? fmt(total) : "Үнэгүй"}</b>
          {loggedIn ? (
            <form action={action}>
              <input type="hidden" name="post" value={postId} />
              <input type="hidden" name="seats" value={JSON.stringify(sel)} />
              <button className="evd-btn" disabled={!sel.length}>{total ? "Төлөх" : "Баталгаажуулах"}</button>
            </form>
          ) : <Link href="/login" className="evd-btn">Нэвтэрч сонгох</Link>}
        </div>
      </div>
    </div>
  );
}


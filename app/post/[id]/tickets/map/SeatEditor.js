"use client";

import { useState } from "react";
import SeatCanvas from "../../../../components/SeatCanvas";
import { allSeats, MAX_SEATS_PER_TABLE } from "@/lib/seatmap-shared";

const snap = (v) => Math.round(v / 5) * 5;

// Зохион байгуулагч: ширээ нэмэх, чирж байрлуулах, эргүүлэх, суудлын тоо, тасалбарын төрөл оноох, тайз
export default function SeatEditor({ postId, initial, tiers, action }) {
  const [map, setMap] = useState(initial || { v: 1, w: 1000, h: 700, stage: { x: 500, y: 640, w: 260, h: 60, rot: 0, label: "ТАЙЗ" }, tables: [] });
  const [act, setAct] = useState(null);
  const tierOf = Object.fromEntries(tiers.map((t) => [t.id, t]));
  const cur = map.tables.find((t) => t.n === act);

  const setTable = (n, patch) => setMap((m) => ({ ...m, tables: m.tables.map((t) => (t.n === n ? { ...t, ...patch } : t)) }));
  const nextNo = () => String(map.tables.reduce((a, t) => Math.max(a, parseInt(t.n, 10) || 0), 0) + 1);
  const add = (shape) => {
    const n = nextNo();
    const base = cur || map.tables[map.tables.length - 1];
    const t = base
      ? { ...base, n, x: Math.min(map.w - 40, base.x + 90), y: base.y, shape }
      : { n, x: 120, y: 120, w: 64, h: 28, rot: 0, seats: 6, shape, type: tiers[0]?.id ?? null };
    if (shape === "round") { t.w = 40; t.h = 40; } else if (base?.shape === "round") { t.w = 64; t.h = 28; }
    setMap((m) => ({ ...m, tables: [...m.tables, t] }));
    setAct(n);
  };
  const remove = () => { setMap((m) => ({ ...m, tables: m.tables.filter((t) => t.n !== act) })); setAct(null); };
  const rename = (v) => {
    const n = v.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 6);
    if (!n || map.tables.some((t) => t.n === n && t.n !== act)) return;
    setTable(act, { n });
    setAct(n);
  };
  const counts = tiers.map((t) => ({ ...t, seats: allSeats(map).filter((s) => s.type === t.id).length }));
  const unassigned = allSeats(map).filter((s) => s.type == null).length;

  return (
    <div className="se">
      <div className="se-bar">
        <button type="button" className="evd-btn ghost" onClick={() => add("rect")}>+ Ширээ</button>
        <button type="button" className="evd-btn ghost" onClick={() => add("round")}>+ Дугуй ширээ</button>
        {!map.stage && <button type="button" className="evd-btn ghost" onClick={() => setMap((m) => ({ ...m, stage: { x: m.w / 2, y: m.h - 50, w: 260, h: 60, rot: 0, label: "ТАЙЗ" } }))}>+ Тайз</button>}
        <label className="se-size">Талбай <input type="number" min={300} max={4000} step={50} value={map.w} onChange={(e) => setMap((m) => ({ ...m, w: +e.target.value || m.w }))} /> × <input type="number" min={300} max={4000} step={50} value={map.h} onChange={(e) => setMap((m) => ({ ...m, h: +e.target.value || m.h }))} /></label>
      </div>
      <SeatCanvas
        map={map}
        edit
        activeTable={act}
        tierColor={(type) => tierOf[type]?.color || "#55636b"}
        onTable={(n) => setAct(n)}
        onDragTable={(n, dx, dy, ox, oy) => { setAct(n); setTable(n, { x: Math.max(0, Math.min(map.w, snap(ox + dx))), y: Math.max(0, Math.min(map.h, snap(oy + dy))) }); }}
        onDragStage={(dx, dy, ox, oy) => setMap((m) => ({ ...m, stage: { ...m.stage, x: snap(ox + dx), y: snap(oy + dy) } }))}
      />
      {cur ? (
        <div className="se-panel">
          <b>Ширээ {cur.n}</b>
          <label>Дугаар <input defaultValue={cur.n} key={cur.n} onBlur={(e) => rename(e.target.value)} maxLength={6} /></label>
          <label>Суудал <input type="number" min={1} max={MAX_SEATS_PER_TABLE} value={cur.seats} onChange={(e) => setTable(act, { seats: Math.max(1, Math.min(MAX_SEATS_PER_TABLE, +e.target.value || 1)) })} /></label>
          <label>Эргэлт <input type="range" min={-90} max={90} step={15} value={cur.rot || 0} onChange={(e) => setTable(act, { rot: +e.target.value })} /><small>{cur.rot || 0}°</small></label>
          {cur.shape !== "round" && <label>Урт <input type="number" min={30} max={300} step={2} value={cur.w} onChange={(e) => setTable(act, { w: +e.target.value || cur.w })} /></label>}
          <label>Тасалбар
            <select value={cur.type ?? ""} onChange={(e) => setTable(act, { type: e.target.value === "" ? null : +e.target.value })}>
              <option value="">— Зарахгүй —</option>
              {tiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <button type="button" className="evd-btn ghost danger" onClick={remove}>Ширээ устгах</button>
        </div>
      ) : (
        <p className="tk-muted">Ширээг чирж байрлуулна. Ширээн дээр дарвал суудлын тоо, эргэлт, тасалбарын төрлийг нь засна.</p>
      )}
      {map.stage && (
        <div className="se-panel">
          <b>Тайз</b>
          <label>Нэр <input value={map.stage.label} maxLength={20} onChange={(e) => setMap((m) => ({ ...m, stage: { ...m.stage, label: e.target.value } }))} /></label>
          <label>Эргэлт <input type="range" min={-90} max={90} step={15} value={map.stage.rot || 0} onChange={(e) => setMap((m) => ({ ...m, stage: { ...m.stage, rot: +e.target.value } }))} /></label>
          <label>Өргөн <input type="number" min={40} max={2000} step={10} value={map.stage.w} onChange={(e) => setMap((m) => ({ ...m, stage: { ...m.stage, w: +e.target.value || 200 } }))} /></label>
          <button type="button" className="evd-btn ghost danger" onClick={() => setMap((m) => ({ ...m, stage: null }))}>Тайз хасах</button>
        </div>
      )}
      <div className="se-sum">
        {counts.map((t) => <span key={t.id}><i style={{ background: t.color }} />{t.name}: {t.seats} суудал</span>)}
        {unassigned > 0 && <span><i style={{ background: "#55636b" }} />Зарахгүй: {unassigned}</span>}
      </div>
      <form action={action} className="se-save">
        <input type="hidden" name="post" value={postId} />
        <input type="hidden" name="map" value={JSON.stringify(map)} />
        <button className="evd-btn">Зураглал хадгалах</button>
      </form>
    </div>
  );
}

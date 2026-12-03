"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { seatsOf, SEAT } from "@/lib/seatmap-shared";

// Ширээ, суудлын зураглал (SVG): чирж гүйлгэх, хуруугаар/хулганы дугуйгаар томруулах, бүтэн дэлгэц.
// Сонгох горимд суудал дээр дарна; засах горимд ширээг чирж зөөнө.
export default function SeatCanvas({
  map, tierColor = () => "#2fc4b4", seatState = () => "free", onSeat, onTable,
  edit = false, activeTable = null, onDragTable, onDragStage, children,
}) {
  const wrap = useRef(null);
  const svg = useRef(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [full, setFull] = useState(false);
  const pointers = useRef(new Map());
  const gesture = useRef(null);

  const fit = useCallback(() => setView({ x: 0, y: 0, k: 1 }), []);
  useEffect(fit, [map.w, map.h, fit]);

  // Дэлгэцийн цэгийг зургийн (viewBox) координат руу
  const toMap = (cx, cy) => {
    const s = svg.current;
    if (!s) return { x: 0, y: 0 };
    const p = s.createSVGPoint();
    p.x = cx; p.y = cy;
    const m = s.getScreenCTM()?.inverse();
    const q = m ? p.matrixTransform(m) : p;
    return { x: (q.x - view.x) / view.k, y: (q.y - view.y) / view.k };
  };
  const toView = (cx, cy) => {
    const s = svg.current;
    const p = s.createSVGPoint();
    p.x = cx; p.y = cy;
    const m = s.getScreenCTM()?.inverse();
    return m ? p.matrixTransform(m) : p;
  };

  const zoomAt = (vx, vy, f) => setView((v) => {
    const k = Math.max(0.6, Math.min(6, v.k * f));
    const r = k / v.k;
    return { k, x: vx - (vx - v.x) * r, y: vy - (vy - v.y) * r };
  });
  const zoomBtn = (f) => zoomAt(map.w / 2, map.h / 2, f);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e) => {
      e.preventDefault();
      const p = toView(e.clientX, e.clientY);
      zoomAt(p.x, p.y, e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const down = (e, target = null) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { pinch: Math.hypot(a.x - b.x, a.y - b.y), view };
      return;
    }
    const start = toMap(e.clientX, e.clientY);
    gesture.current = { target, sx: e.clientX, sy: e.clientY, start, view, moved: false };
  };
  const move = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.pinch && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const c = toView((a.x + b.x) / 2, (a.y + b.y) / 2);
      const k = Math.max(0.6, Math.min(6, g.view.k * (d / g.pinch)));
      const r = k / g.view.k;
      setView({ k, x: c.x - (c.x - g.view.x) * r, y: c.y - (c.y - g.view.y) * r });
      return;
    }
    if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 4) g.moved = true;
    if (!g.moved) return;
    if (g.target && edit) {
      const p = toMap(e.clientX, e.clientY);
      const dx = p.x - g.start.x, dy = p.y - g.start.y;
      if (g.target.kind === "table") onDragTable?.(g.target.n, dx, dy, g.target.ox, g.target.oy);
      if (g.target.kind === "stage") onDragStage?.(dx, dy, g.target.ox, g.target.oy);
      return;
    }
    // Хоосон газар чирэхэд зураглал гүйлгэнэ
    const a = toView(g.sx, g.sy), b = toView(e.clientX, e.clientY);
    setView({ ...g.view, x: g.view.x + (b.x - a.x), y: g.view.y + (b.y - a.y) });
  };
  const up = (e) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 0) gesture.current = null;
    if (!g || g.pinch || g.moved) return;
    if (g.target?.kind === "seat") onSeat?.(g.target.id);
    else if (g.target?.kind === "table") onTable?.(g.target.n);
  };

  useEffect(() => {
    if (!full) return;
    const esc = (e) => e.key === "Escape" && setFull(false);
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [full]);

  const st = map.stage;
  return (
    <div className={"sc-wrap" + (full ? " full" : "") + (edit ? " edit" : "")} ref={wrap}>
      <div className="sc-tools">
        <button type="button" onClick={() => setFull((f) => !f)} title={full ? "Жижигрүүлэх" : "Бүтэн дэлгэц"} aria-label="Бүтэн дэлгэц">{full ? "✕" : "⛶"}</button>
        <button type="button" onClick={() => zoomBtn(1.3)} aria-label="Томруулах">+</button>
        <button type="button" onClick={() => zoomBtn(1 / 1.3)} aria-label="Жижигрүүлэх">−</button>
        <button type="button" onClick={fit} aria-label="Бүтнээр харах" title="Бүтнээр харах">◎</button>
      </div>
      <svg
        ref={svg}
        className="sc-svg"
        viewBox={`0 0 ${map.w} ${map.h}`}
        onPointerDown={(e) => down(e)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <rect x="0" y="0" width={map.w} height={map.h} rx="24" className="sc-floor" />
          {st && (
            <g
              transform={`translate(${st.x} ${st.y}) rotate(${st.rot || 0})`}
              className={"sc-stage" + (edit ? " drag" : "")}
              onPointerDown={edit ? (e) => { e.stopPropagation(); down(e, { kind: "stage", ox: st.x, oy: st.y }); } : undefined}
            >
              <rect x={-st.w / 2} y={-st.h / 2} width={st.w} height={st.h} rx="14" />
              <text textAnchor="middle" dominantBaseline="central">{st.label}</text>
            </g>
          )}
          {map.tables.map((t) => {
            const color = tierColor(t.type);
            const on = activeTable === t.n;
            return (
              <g key={t.n} transform={`translate(${t.x} ${t.y}) rotate(${t.rot || 0})`} className={"sc-table" + (on ? " on" : "") + (t.type == null ? " none" : "")} style={{ "--tc": color }}>
                <g
                  className="sc-top"
                  onPointerDown={(e) => { e.stopPropagation(); down(e, { kind: "table", n: t.n, ox: t.x, oy: t.y }); }}
                >
                  {t.shape === "round"
                    ? <circle r={Math.max(t.w, t.h) / 2} />
                    : <rect x={-t.w / 2} y={-t.h / 2} width={t.w} height={t.h} rx="6" />}
                  <text transform={`rotate(${-(t.rot || 0)})`} textAnchor="middle" dominantBaseline="central">{t.n}</text>
                </g>
                {seatsOf(t).map((p) => {
                  const s = edit ? "free" : seatState(p.id, t);
                  return (
                    <rect
                      key={p.id}
                      x={p.x - SEAT / 2} y={p.y - SEAT / 2} width={SEAT} height={SEAT} rx="4"
                      className={"sc-seat " + s}
                      onPointerDown={edit ? undefined : (e) => { e.stopPropagation(); down(e, { kind: "seat", id: p.id }); }}
                    >
                      <title>{`Ширээ ${t.n} · ${p.id.split("-")[1]}-р суудал`}</title>
                    </rect>
                  );
                })}
              </g>
            );
          })}
        </g>
      </svg>
      {children}
    </div>
  );
}

import Link from "next/link";
import { seatsOf, SEAT } from "@/lib/seatmap-shared";

// Ширээ, суудлын зураглалын жижиг, хөдөлгөөнгүй харагдац (эвентийн хуудсанд). Дарвал суудал сонгох хуудас нээгдэнэ.
export default function SeatPreview({ href, map, colorOf, taken = [], mine = [] }) {
  const tk = new Set(taken), mn = new Set(mine);
  const st = map.stage;
  return (
    <Link href={href} className="sc-wrap sc-mini" aria-label="Ширээ, суудал сонгох">
      <svg className="sc-svg" viewBox={`0 0 ${map.w} ${map.h}`} aria-hidden="true">
        <rect x="0" y="0" width={map.w} height={map.h} rx="24" className="sc-floor" />
        {st && (
          <g transform={`translate(${st.x} ${st.y}) rotate(${st.rot || 0})`} className="sc-stage">
            <rect x={-st.w / 2} y={-st.h / 2} width={st.w} height={st.h} rx="14" />
            <text textAnchor="middle" dominantBaseline="central">{st.label}</text>
          </g>
        )}
        {map.tables.map((t) => (
          <g key={t.n} transform={`translate(${t.x} ${t.y}) rotate(${t.rot || 0})`} className={"sc-table" + (t.type == null ? " none" : "")} style={{ "--tc": colorOf(t.type) }}>
            <g className="sc-top">
              {t.shape === "round"
                ? <circle r={Math.max(t.w, t.h) / 2} />
                : <rect x={-t.w / 2} y={-t.h / 2} width={t.w} height={t.h} rx="6" />}
              <text transform={`rotate(${-(t.rot || 0)})`} textAnchor="middle" dominantBaseline="central">{t.n}</text>
            </g>
            {seatsOf(t).map((p) => (
              <rect key={p.id} x={p.x - SEAT / 2} y={p.y - SEAT / 2} width={SEAT} height={SEAT} rx="4"
                className={"sc-seat " + (mn.has(p.id) ? "mine" : tk.has(p.id) ? "taken" : t.type == null ? "off" : "free")} />
            ))}
          </g>
        ))}
      </svg>
    </Link>
  );
}

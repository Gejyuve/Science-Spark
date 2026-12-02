"use client";

import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_STYLE, siteColors } from "@/lib/map-style";
import { frontSrc } from "../../magazine/Mock";

const MN = [[87.6, 41.4], [120.1, 52.3]];
const esc = (s) => String(s || "").replace(/[<>&"]/g, "");

// Сэтгүүл хүргэгдсэн газрууд: тэмдэг бүр тухайн дугаарын жижиг нүүр. Дарахад дугаар, газрын нэр харагдана.
export default function GiftMap({ points, issues }) {
  const box = useRef(null);
  const map = useRef(null);
  const [sel, setSel] = useState(null);
  useEffect(() => {
    let dead = false;
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (dead || !box.current || map.current) return;
      const m = new ml.Map({
        container: box.current, style: MAP_STYLE, bounds: MN, fitBoundsOptions: { padding: 24 }, maxZoom: 17,
        attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, cooperativeGestures: true,
      });
      m.touchZoomRotate.disableRotation();
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-left");
      m.on("load", () => { try { siteColors(m); } catch (e) {} });
      map.current = m;
      if (points.length) {
        const b = new ml.LngLatBounds();
        points.forEach((p) => b.extend([p.lng, p.lat]));
        m.fitBounds(b, { padding: 60, maxZoom: 13, duration: 0 });
      }
      points.forEach((p, k) => {
        const is = issues[p.issue];
        const src = is ? frontSrc(is, 160) : null;
        const el = document.createElement("button");
        el.type = "button";
        el.className = "mg-pin" + (p.gift ? " gift" : "") + (p.bundle ? " multi" : "");
        el.setAttribute("aria-label", `${is ? `№${is.number}` : "Сэтгүүл"} · ${p.gift || p.place || ""}`);
        el.innerHTML = (src ? `<img src="${esc(src)}" alt="" loading="lazy">` : `<i>№${esc(is?.number || "")}</i>`) + (p.bundle ? `<em>×${p.bundle}</em>` : "");
        el.addEventListener("click", (e) => { e.stopPropagation(); setSel(k); });
        new ml.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(m);
      });
      m.on("click", () => setSel(null));
    })();
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, [points, issues]);

  const p = sel != null ? points[sel] : null;
  const is = p ? issues[p.issue] : null;
  return (
    <div className="mm mg-map">
      <div ref={box} className="mm-map" />
      {p && (
        <div className="mg-map-pop" role="status">
          {is && frontSrc(is, 160) && <img src={frontSrc(is, 160)} alt="" />}
          <span>
            <b>{p.bundle ? `${p.bundle} дугаар багц` : is ? `#${is.number} ${is.title}` : "Сэтгүүл"}</b>
            <small>{p.gift ? `🎁 Бэлэг · ${p.gift}` : `Захиалга · ${p.place || "Монгол"}`}</small>
          </span>
          <button type="button" onClick={() => setSel(null)} aria-label="Хаах">×</button>
        </div>
      )}
      <span className="cm-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a></span>
    </div>
  );
}

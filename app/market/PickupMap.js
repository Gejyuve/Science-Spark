"use client";

import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_STYLE, siteColors } from "@/lib/map-style";

const NAME = ["let", "n", ["coalesce", ["get", "name:mn"], ["get", "name"]],
  ["let", "i", ["index-of", "\n", ["var", "n"]],
    ["case", [">", ["var", "i"], 0], ["slice", ["var", "n"], 0, ["var", "i"]], ["var", "n"]]]];
const esc = (s) => String(s || "").replace(/[<>&"]/g, "");

// «Очиж авах» цэгүүдийн газрын зураг: клубийн газрын зурагтай ижил бараан загвар, гэрэлтсэн тэмдэг
export default function PickupMap({ points, sel, onSel }) {
  const box = useRef(null);
  const st = useRef({});
  useEffect(() => {
    let dead = false;
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (dead || !box.current || st.current.map) return;
      const pts = points.map((p, i) => ({ ...p, i })).filter((p) => p.lat != null && p.lng != null);
      if (!pts.length) return;
      const b = new ml.LngLatBounds();
      pts.forEach((p) => b.extend([p.lng, p.lat]));
      const map = new ml.Map({
        container: box.current, style: MAP_STYLE, bounds: b, fitBoundsOptions: { padding: 60, maxZoom: 15 }, maxZoom: 18,
        attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, cooperativeGestures: true,
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-left");
      map.on("load", () => {
        try {
          siteColors(map);
          for (const l of map.getStyle().layers) {
            if (l.type === "symbol" && JSON.stringify(l.layout?.["text-field"] || "").includes("name")) map.setLayoutProperty(l.id, "text-field", NAME);
          }
        } catch (e) {}
      });
      const pins = {};
      for (const p of pts) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "cm-pin mk-pin";
        el.setAttribute("aria-label", p.name);
        el.innerHTML = `<span class="cm-glow"></span><img src="/club/marker.svg" width="40" height="40" alt=""><span class="cm-city">${esc(p.name)}</span>`;
        el.addEventListener("click", (e) => { e.stopPropagation(); onSel(p.i); });
        new ml.Marker({ element: el, anchor: "center" }).setLngLat([p.lng, p.lat]).addTo(map);
        pins[p.i] = el;
      }
      st.current = { map, pins, b };
    })();
    return () => { dead = true; st.current.map?.remove(); st.current = {}; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const { map, pins } = st.current;
    if (!map) return;
    for (const [i, el] of Object.entries(pins)) el.classList.toggle("on", Number(i) === sel);
    const p = points[sel];
    if (p?.lat != null) map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 15), duration: 700 });
  }, [sel, points]);

  return (
    <div className="mm mk-pick-mapbox">
      <div ref={box} className="mm-map" />
      <span className="cm-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a></span>
    </div>
  );
}

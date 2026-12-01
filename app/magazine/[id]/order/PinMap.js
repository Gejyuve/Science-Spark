"use client";

import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_STYLE, siteColors } from "@/lib/map-style";

// Хүргүүлэх байршлыг газрын зураг дээр тэмдэглэнэ (UBCab-д координат заавал хэрэгтэй).
// Зураг дээр дарах эсвэл тэмдгийг чирж байршлаа заана. Хот, аймаг солиход (key) шинээр, тэр газрын төвөөс эхэлнэ.
export default function PinMap({ center, init }) {
  const box = useRef(null);
  const st = useRef({});
  const [pt, setPt] = useState(init || null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const place = (ll) => {
    setPt({ lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) });
    const { mk, map, ml } = st.current;
    if (!map) return;
    if (mk) mk.setLngLat(ll);
    else {
      const el = document.createElement("div");
      el.className = "cm-pin sm";
      el.innerHTML = '<img src="/club/marker.svg" width="34" height="34" alt="">';
      const m = new ml.Marker({ element: el, anchor: "bottom", draggable: true }).setLngLat(ll).addTo(map);
      m.on("dragend", () => { const p = m.getLngLat(); setPt({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }); });
      st.current.mk = m;
    }
  };

  useEffect(() => {
    let dead = false;
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (dead || !box.current || st.current.map) return;
      const start = init || { lat: center[0], lng: center[1] };
      const map = new ml.Map({
        container: box.current, style: MAP_STYLE, center: [start.lng, start.lat], zoom: init ? 16 : 12, maxZoom: 19,
        attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, cooperativeGestures: true,
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-left");
      map.on("load", () => { try { siteColors(map); } catch (e) {} });
      map.on("click", (e) => place(e.lngLat));
      st.current = { map, ml };
      if (init) place({ lat: init.lat, lng: init.lng });
    })();
    return () => { dead = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => {
    if (!navigator.geolocation) return setErr("Таны төхөөрөмж байршил тодорхойлох боломжгүй байна");
    setBusy(true); setErr("");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBusy(false);
        const ll = { lat: p.coords.latitude, lng: p.coords.longitude };
        st.current.map?.jumpTo({ center: [ll.lng, ll.lat], zoom: 17 });
        place(ll);
      },
      () => { setBusy(false); setErr("Байршлыг тань авч чадсангүй. Газрын зураг дээр дарж тэмдэглэнэ үү"); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="mz-pin">
      <div className="mz-pin-head">
        <span>Хүргүүлэх байршил<i>*</i></span>
        <button type="button" className="mz-pin-me" onClick={locate} disabled={busy}>{busy ? "Хайж байна…" : "📍 Миний байршил"}</button>
      </div>
      <div className="mm mz-pin-map">
        <div ref={box} className="mm-map" />
        <span className="cm-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a></span>
      </div>
      <small className={pt ? "ok" : ""}>{err || (pt ? "✓ Байршил тэмдэглэгдлээ. Тэмдгийг чирж нарийвчилж болно" : "Газрын зураг дээр гэр, байрныхаа орцыг дарж тэмдэглэнэ үү")}</small>
      <input type="hidden" name="lat" value={pt?.lat ?? ""} />
      <input type="hidden" name="lng" value={pt?.lng ?? ""} />
    </div>
  );
}

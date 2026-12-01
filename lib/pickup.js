// «Очиж авах» цэгийн газрын зургийн холбоос эсвэл «47.918, 106.917» бичвэрээс координат гаргана
const ok = (lat, lng) => (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null);

export function parseLatLng(s) {
  s = String(s || "").trim();
  if (!s) return null;
  let m = s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return ok(+m[1], +m[2]);
  let u = s;
  try { u = decodeURIComponent(s); } catch (e) {}
  // Google Maps: газрын тэмдэглэгээний яг цэг (!3d…!4d…) нь харагдацын төвөөс (@…) нарийн
  m = u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || u.match(/[?&](?:q|query|ll|destination|center)=(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/) || u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  return m ? ok(+m[1], +m[2]) : null;
}

// Богино холбоос (maps.app.goo.gl, goo.gl/maps) бол дамжуулалтыг дагаж бүтэн холбоосоос координат авна
export async function resolveLatLng(s) {
  const direct = parseLatLng(s);
  if (direct || !/^https:\/\/(maps\.app\.goo\.gl|goo\.gl)\//i.test(s || "")) return direct;
  let url = s;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(4000) });
      const next = r.headers.get("location");
      if (!next) return null;
      url = new URL(next, url).href;
      const p = parseLatLng(url);
      if (p) return p;
    } catch (e) {
      return null;
    }
  }
  return null;
}

// Цэг бүрт координат: хадгалсан lat/lng эсвэл холбоосоос
export const withCoords = (points = []) => points.map((p) => (p.lat != null && p.lng != null ? p : { ...p, ...(parseLatLng(p.map) || {}) }));

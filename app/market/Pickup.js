"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import PickupMap from "./PickupMap";

const mapHref = (m, address) => {
  if (/^https:\/\//i.test(m || "")) return m;
  if (m) return `https://www.google.com/maps?q=${encodeURIComponent(m.replace(/\s+/g, ""))}`;
  return address ? `https://www.google.com/maps/search/${encodeURIComponent(address)}` : null;
};

// «Очиж авах»: сэтгүүл борлуулдаг газруудын байршил, мэдээлэл (Админ > Маркет > Ангилал, борлуулагч)
export default function Pickup({ points = [], className = "mc-btn ghost mk-cta" }) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(null);
  const onMap = points.some((p) => p.lat != null && p.lng != null);
  useEffect(() => {
    if (!open) return setSel(null);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [open]);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>Очиж авах</button>
      {open && createPortal(
        <div className="tm-overlay" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="tm-modal mk-pick" role="dialog" aria-modal="true" aria-labelledby="mk-pick-h">
            <div className="mk-pick-head">
              <h2 id="mk-pick-h">Очиж авах боломжтой газрууд</h2>
              <button type="button" className="mk-pick-x" onClick={() => setOpen(false)} aria-label="Хаах">×</button>
            </div>
            {points.length === 0 ? (
              <p className="mk-pick-empty">Борлуулах цэгүүд удахгүй нэмэгдэнэ.</p>
            ) : (
              <>
              {onMap && <PickupMap points={points} sel={sel} onSel={(i) => { setSel(i); document.getElementById(`mk-pt-${i}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }} />}
              <ul className="mk-pick-list">
                {points.map((p, i) => {
                  const href = mapHref(p.map, p.address);
                  return (
                    <li key={i} id={`mk-pt-${i}`} className={(sel === i ? "on" : "") + (p.lat != null ? " geo" : "")} onClick={() => p.lat != null && setSel(i)}>
                      <b>{p.name}</b>
                      {p.address && <span>{p.address}</span>}
                      {(p.hours || p.phone) && (
                        <small>{p.hours}{p.hours && p.phone ? " · " : ""}{p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a>}</small>
                      )}
                      {href && <a href={href} target="_blank" rel="noopener" className="mk-pick-map" onClick={(e) => e.stopPropagation()}>Google Maps-д нээх</a>}
                    </li>
                  );
                })}
              </ul>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

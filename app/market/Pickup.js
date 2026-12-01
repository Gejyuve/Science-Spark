"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const mapHref = (m, address) => {
  if (/^https:\/\//i.test(m || "")) return m;
  if (m) return `https://www.google.com/maps?q=${encodeURIComponent(m.replace(/\s+/g, ""))}`;
  return address ? `https://www.google.com/maps/search/${encodeURIComponent(address)}` : null;
};

// «Очиж авах»: сэтгүүл борлуулдаг газруудын байршил, мэдээлэл (Админ > Маркет > Ангилал, борлуулагч)
export default function Pickup({ points = [], className = "mc-btn ghost mk-cta" }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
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
              <h2 id="mk-pick-h">Очиж авах газрууд</h2>
              <button type="button" className="mk-pick-x" onClick={() => setOpen(false)} aria-label="Хаах">×</button>
            </div>
            {points.length === 0 ? (
              <p className="mk-pick-empty">Борлуулах цэгүүд удахгүй нэмэгдэнэ.</p>
            ) : (
              <ul className="mk-pick-list">
                {points.map((p, i) => {
                  const href = mapHref(p.map, p.address);
                  return (
                    <li key={i}>
                      <b>{p.name}</b>
                      {p.address && <span>{p.address}</span>}
                      {(p.hours || p.phone) && (
                        <small>{p.hours}{p.hours && p.phone ? " · " : ""}{p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a>}</small>
                      )}
                      {href && <a href={href} target="_blank" rel="noopener" className="mk-pick-map">Газрын зураг дээр харах</a>}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

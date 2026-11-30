"use client";

import { useState } from "react";

// Бүтээгдэхүүний зураг: том зураг + жижиг зургууд
export default function Gallery({ srcs = [], title, label }) {
  const ids = srcs;
  const [i, setI] = useState(0);
  if (!ids.length) return <div className="mk-gal empty">{label ? <span className="mk-ph">{label}</span> : null}</div>;
  return (
    <div className="mk-gal">
      <img className="mk-gal-main" src={ids[i] || ids[0]} alt={title} />
      {ids.length > 1 && (
        <div className="mk-gal-th">
          {ids.map((id, k) => (
            <button key={id} type="button" className={k === i ? "on" : ""} onClick={() => setI(k)} aria-label={`Зураг ${k + 1}`}><img src={id} alt="" /></button>
          ))}
        </div>
      )}
    </div>
  );
}

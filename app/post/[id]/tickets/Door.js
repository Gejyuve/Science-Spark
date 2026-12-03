"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Хаалганы хяналт: утасны камераар QR уншуулах эсвэл кодыг гараар бичих.
// Уншсан бүрийг сервер шалгаж «ашигласан» болгоно; нэг кодыг 3 секундэд дахин илгээхгүй.
export default function Door({ postId }) {
  const router = useRouter();
  const video = useRef(null);
  const canvas = useRef(null);
  const stream = useRef(null);
  const last = useRef({ code: "", at: 0 });
  const busy = useRef(false);
  const [on, setOn] = useState(false);
  const [res, setRes] = useState(null);
  const [log, setLog] = useState([]);
  const [camErr, setCamErr] = useState("");
  const [code, setCode] = useState("");

  const send = async (text) => {
    const now = Date.now();
    if (busy.current || (last.current.code === text && now - last.current.at < 3000)) return;
    last.current = { code: text, at: now };
    busy.current = true;
    try {
      const r = await fetch("/api/tickets/checkin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ post: postId, code: text }) });
      const j = await r.json();
      setRes(j);
      setLog((l) => [{ ...j, at: new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Ulaanbaatar", hour: "2-digit", minute: "2-digit", second: "2-digit" }) }, ...l].slice(0, 12));
      try { navigator.vibrate?.(j.ok ? 80 : [60, 60, 60]); } catch (e) {}
      if (j.ok) router.refresh(); // тоо, жагсаалтыг шинэчилнэ
    } catch (e) {
      setRes({ ok: false, msg: "Холболт тасарлаа. Дахин оролдоно уу" });
    } finally {
      busy.current = false;
    }
  };

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
  };

  const start = async () => {
    setCamErr("");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      setOn(true);
    } catch (e) {
      setCamErr("Камер нээгдсэнгүй. Хөтөчид камерын зөвшөөрөл өгөх эсвэл кодыг доор бичнэ үү.");
    }
  };

  useEffect(() => {
    if (!on || !video.current) return;
    let raf = 0, stopped = false, jsQR = null;
    video.current.srcObject = stream.current;
    video.current.play().catch(() => {});
    import("jsqr").then((m) => { jsQR = m.default; });
    const tick = () => {
      if (stopped) return;
      const v = video.current, c = canvas.current;
      if (jsQR && v && c && v.readyState >= 2) {
        const w = Math.min(640, v.videoWidth), h = Math.round((v.videoHeight / v.videoWidth) * w) || 480;
        c.width = w; c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(v, 0, 0, w, h);
        const q = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
        if (q?.data) send(q.data);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [on]);

  useEffect(() => stop, []);

  return (
    <div className="tk-doorbox">
      <div className="tk-cam">
        {on ? (
          <>
            <video ref={video} playsInline muted />
            <i className="tk-aim" aria-hidden="true" />
            <button type="button" className="tk-camoff" onClick={stop}>Камер хаах</button>
          </>
        ) : (
          <button type="button" className="evd-btn" onClick={start}>📷 Камераар QR уншуулах</button>
        )}
        <canvas ref={canvas} hidden />
      </div>
      {camErr && <p className="tk-flash bad">{camErr}</p>}
      {res && (
        <div className={"tk-result " + (res.ok ? "ok" : "bad")} role="status">
          <b>{res.ok ? "✓ " : "✕ "}{res.msg}</b>
          {(res.code || res.type) && <small>{[res.code, res.type, res.who].filter(Boolean).join(" · ")}</small>}
        </div>
      )}
      <form
        className="tk-manual"
        onSubmit={(e) => { e.preventDefault(); if (code.trim()) { last.current = { code: "", at: 0 }; send(code.trim()); setCode(""); } }}
      >
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Тасалбарын код (ABCDE-12345)" autoCapitalize="characters" autoComplete="off" />
        <button className="evd-btn ghost">Шалгах</button>
      </form>
      {log.length > 0 && (
        <ul className="tk-log">
          {log.map((l, i) => <li key={i} className={l.ok ? "ok" : "bad"}><span>{l.at}</span>{l.code || "—"} · {l.ok ? [l.type, l.who].filter(Boolean).join(" · ") : l.msg}</li>)}
        </ul>
      )}
    </div>
  );
}

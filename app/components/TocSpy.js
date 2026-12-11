"use client";

import { useEffect } from "react";

// Зүүн талын гарчгийн жагсаалтад одоо уншиж буй хэсгийг тодруулна
export default function TocSpy({ selector = ".ss-sideslot .ar-toc" }) {
  useEffect(() => {
    const box = document.querySelector(selector);
    if (!box) return;
    const links = [...box.querySelectorAll('a[href^="#"]')];
    const heads = links.map((a) => document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1)))).filter(Boolean);
    if (!heads.length) return;
    let cur = -1;
    const pick = () => {
      const line = 120;
      let i = 0;
      heads.forEach((h, k) => { if (h.getBoundingClientRect().top <= line) i = k; });
      if (i === cur) return;
      cur = i;
      links.forEach((a, k) => a.classList.toggle("on", k === i));
      const a = links[i];
      if (a && (a.offsetTop < box.scrollTop || a.offsetTop + a.offsetHeight > box.scrollTop + box.clientHeight)) {
        box.scrollTo({ top: Math.max(0, a.offsetTop - 40) });
      }
    };
    // Утасны гулсдаг цэснээс гарчиг сонгоход цэсийг хаана
    const close = (e) => { if (e.target.closest("a")) delete document.documentElement.dataset.drawer; };
    box.addEventListener("click", close);
    let raf = 0;
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(pick); };
    pick();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { box.removeEventListener("click", close); window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [selector]);
  return null;
}

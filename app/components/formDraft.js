"use client";

// Маягтын ноорог (sessionStorage): алдаа гараад хуудас дахин ачаалагдахад бөглөсөн зүйл алга болохгүй.
// Нууц биш, зөвхөн тухайн цонхонд 1 өдөр хадгалагдана.
const DAY = 86400000;

export function readDraft(key) {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) || "null");
    return v && Date.now() - v.t < DAY ? v.d : null;
  } catch (e) {
    return null;
  }
}

export function saveDraft(form, key) {
  try {
    const d = {};
    for (const [k, v] of new FormData(form)) if (typeof v === "string") d[k] = v;
    sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d }));
  } catch (e) {}
}

// Нуугдмал талбар (дугаар, дүн г.м.)-аас бусдыг нөхнө. skip: React-ийн state-ээр удирддаг талбарууд
export function fillForm(form, d, skip = []) {
  if (!form || !d) return;
  for (const [k, v] of Object.entries(d)) {
    if (skip.includes(k)) continue;
    const el = form.elements.namedItem(k);
    if (!el || el instanceof RadioNodeList || el.type === "hidden" || el.readOnly) continue;
    el.value = v;
  }
}

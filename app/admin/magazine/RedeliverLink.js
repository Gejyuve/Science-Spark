"use client";

import { useState } from "react";

// Дахин хүргэлтийн төлбөрийн холбоос: хуулах, SMS-ээр явуулах (утсан дээр SMS апп нээгдэнэ)
export default function RedeliverLink({ url, phone, amount, status, emailed }) {
  const [copied, setCopied] = useState(false);
  const text = `Science Spark: UBCab сэтгүүлийг тань хүргэж чадсангүй. Дахин хүргүүлэх ${amount} төлбөрийг энд төлнө үү: ${url}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch (e) {}
  };
  return (
    <div className="mz-rd">
      <small>Дахин хүргэлтийн төлбөр · {amount} · {status === "paid" ? "✓ төлөгдсөн" : status === "pending" ? "хүлээж байна" : "хүчингүй"}{emailed ? ` · и-мэйл: ${emailed}` : ""}</small>
      {status === "pending" && (
        <div className="mz-rd-row">
          <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Төлбөрийн холбоос" />
          <button type="button" className="adm-btn" onClick={copy}>{copied ? "Хуулсан ✓" : "Хуулах"}</button>
          {phone && <a className="adm-btn" href={`sms:${phone}?&body=${encodeURIComponent(text)}`}>SMS</a>}
        </div>
      )}
    </div>
  );
}

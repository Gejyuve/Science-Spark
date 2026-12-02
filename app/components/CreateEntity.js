"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

// Баруун цэсний «Байгуулах»: клуб эсвэл байгууллагын профайл үүсгэх сонголт.
// club / org = аль хэдийн байгаа клуб, байгууллага ({ id, name }) — байвал тэр сонголт хаалттай
export default function CreateEntity({ club, org }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);

  const Option = ({ icon, title, text, href, have, haveHref, haveText }) =>
    have ? (
      <div className="ce-opt off">
        <img src={`/icons/${icon}.svg`} width={34} height={34} alt="" />
        <span><b>{title}</b><small>{haveText}</small></span>
        <Link href={haveHref} className="ce-go">Очих</Link>
      </div>
    ) : (
      <Link href={href} className="ce-opt">
        <img src={`/icons/${icon}.svg`} width={34} height={34} alt="" />
        <span><b>{title}</b><small>{text}</small></span>
        <img className="ce-arrow" src="/icons/arrow.svg" width={14} height={14} alt="" />
      </Link>
    );

  return (
    <>
      <button type="button" className="ss-action ce-btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <img className="ic" src="/icons/plus16.svg" width={18} height={18} alt="" /><span>Байгуулах</span>
        <img className="ic" src="/icons/arrow.svg" width={14} height={14} alt="" />
      </button>
      {open && createPortal(
        <div className="tm-overlay ce-overlay" onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="tm-modal ce-modal" role="dialog" aria-modal="true" aria-label="Байгуулах">
            <div className="tm-head">
              <div><b>Байгуулах</b><small>Шинэ клуб эсвэл байгууллагын профайл үүсгэнэ. Та түүнийгээ удирдана.</small></div>
              <button type="button" className="tm-x" onClick={() => setOpen(false)} aria-label="Хаах">×</button>
            </div>
            <div className="ce-list">
              <Option icon="tclub" title="Клуб" href="/clubs/new"
                text="ЕБС, их, дээд сургууль эсвэл насанд хүрэгчдийн клуб. Та удирдагч нь болно."
                have={club} haveHref={club ? `/club/${club.id}` : ""}
                haveText={club ? `Та «${club.name}» клубт байгаа. Нэг хүн нэг л клубт байна.` : ""} />
              <Option icon="torg" title="Байгууллага" href="/orgs/new"
                text="Байгууллагынхаа нэрийн өмнөөс бичиж, мэдээлэл түгээнэ. Та админ нь болно."
                have={org} haveHref={org ? `/org/${org.id}` : ""}
                haveText={org ? `Та «${org.name}» байгууллагын админ. Нэг хүн нэг л байгууллага бүртгүүлнэ.` : ""} />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

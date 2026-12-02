"use client";

import { useState } from "react";
import OrderForm from "../../magazine/[id]/order/OrderForm";
import { frontSrc } from "../../magazine/Mock";

const mnt = (n) => `${Math.round(n).toLocaleString("en-US")}₮`;

// Бэлэглэх дугаар эсвэл багцаа сонгоод (жижиг нүүрээр) хүлээн авах газрын мэдээллийг бөглөнө.
// wish: бэлгэнд авах хүсэлт сонгосон бол хаяг, утсыг асуухгүй
export default function GiftForm({ issues, bundle, start, member, qpay, tariff, maxQty, cities, districts, wish }) {
  const first = start === "b" && bundle ? "b" : issues.some((i) => i.id === start) ? start : issues[0].id;
  const [sel, setSel] = useState(first);
  const isB = sel === "b";
  const item = isB ? bundle : issues.find((i) => i.id === sel);
  const opts = [...issues.map((i) => ({ key: i.id, label: `#${i.number} ${i.title}`, price: i.price, full: i.full, covers: [i] })),
    ...(bundle ? [{ key: "b", label: bundle.title, price: bundle.price, full: bundle.full, covers: bundle.covers.filter(Boolean) }] : [])];
  return (
    <>
      <div className="mg-pick" role="radiogroup" aria-label="Бэлэглэх дугаар">
        {opts.map((o) => {
          const fan = o.covers.length > 1;
          return (
            <button key={o.key} type="button" role="radio" aria-checked={sel === o.key} className={"mg-pick-i" + (sel === o.key ? " on" : "") + (fan ? " fan" : "")} onClick={() => setSel(o.key)}>
              <span className="mg-pick-cov">
                {o.covers.slice(0, 4).map((c) => {
                  const src = frontSrc(c, 160);
                  return src ? <img key={c.id} src={src} alt="" loading="lazy" /> : <span key={c.id} className="mg-pick-ph">№{c.number}</span>;
                })}
              </span>
              <span className="mg-pick-t"><b>{o.label}</b><small>{mnt(o.price)}{member && o.price < o.full ? <s>{mnt(o.full)}</s> : null}</small></span>
            </button>
          );
        })}
      </div>
      <OrderForm
        key={`${sel}-${wish?.id || 0}`}
        gift
        issueId={isB ? bundle.issueIds[0] : item.id}
        bundle={isB ? bundle.id : null}
        units={isB ? bundle.issueIds.length : 1}
        wish={wish}
        price={item.price}
        member={member}
        qpay={qpay}
        tariff={tariff}
        oldFee={item.fee}
        maxQty={maxQty}
        cities={cities}
        districts={districts}
        init={{ city: "Улаанбаатар" }}
      />
    </>
  );
}

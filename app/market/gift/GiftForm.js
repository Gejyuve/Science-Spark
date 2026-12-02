"use client";

import { useState } from "react";
import OrderForm from "../../magazine/[id]/order/OrderForm";
import { frontSrc } from "../../magazine/Mock";

const mnt = (n) => `${Math.round(n).toLocaleString("en-US")}₮`;

// Бэлэглэх дугаараа сонгоод (жижиг нүүрээр) хүлээн авах газрын мэдээллийг бөглөнө
export default function GiftForm({ issues, start, member, qpay, tariff, maxQty, cities, districts }) {
  const [sel, setSel] = useState(issues.some((i) => i.id === start) ? start : issues[0].id);
  const issue = issues.find((i) => i.id === sel);
  return (
    <>
      <div className="mg-pick" role="radiogroup" aria-label="Бэлэглэх дугаар">
        {issues.map((i) => {
          const src = frontSrc(i);
          return (
            <button key={i.id} type="button" role="radio" aria-checked={sel === i.id} className={"mg-pick-i" + (sel === i.id ? " on" : "")} onClick={() => setSel(i.id)}>
              {src ? <img src={src} alt="" loading="lazy" /> : <span className="mg-pick-ph">№{i.number}</span>}
              <span><b>#{i.number} {i.title}</b><small>{mnt(i.price)}{member && i.price < i.full ? <s>{mnt(i.full)}</s> : null}</small></span>
            </button>
          );
        })}
      </div>
      <OrderForm
        key={sel}
        gift
        issueId={issue.id}
        price={issue.price}
        member={member}
        qpay={qpay}
        tariff={tariff}
        oldFee={issue.fee}
        maxQty={maxQty}
        cities={cities}
        districts={districts}
        init={{ city: "Улаанбаатар" }}
      />
    </>
  );
}

import { postEstimate, postReady, deliveryHours, fmtMnt } from "@/lib/market-shared";

// UBCab хүргэлтийн мэдээлэл: хугацаа (цаг), үнэ (тарифыг Тохиргооноос)
export default function Delivery({ tariff = {}, weight }) {
  const ready = postReady(tariff);
  const row = (label, ub) => {
    const v = postEstimate(tariff, weight, ub);
    return (
      <div><dt>{label}</dt><dd>{ready && v ? fmtMnt(v) : "Тарифаар"}<small>{deliveryHours(tariff, ub)} цаг дотор</small></dd></div>
    );
  };
  return (
    <div className="mk-mp">
      <div className="mk-mp-head">
        <img className="mk-mp-logo" src="/icons/ubcab.png" width={40} height={40} alt="UBCab Express" />
        <span><b>UBCab Express хүргэлт</b><small>Хот дотор болон орон нутагт хүргэнэ</small></span>
      </div>
      <dl className="mk-mp-rows">
        {row("Улаанбаатарт", true)}
        {row("Орон нутагт", false)}
      </dl>
    </div>
  );
}

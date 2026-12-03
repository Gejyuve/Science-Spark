import { requestProductType } from "./actions";

// Тохирох ангилал байхгүй үед мерчант шинэ ангилал нэмэх хүсэлт илгээнэ (супер админ шийднэ)
export default function TypeRequest({ back }) {
  return (
    <details className="pf-card mk-typereq">
      <summary>Тохирох ангилал алга уу? Ангилал нэмэх хүсэлт илгээх</summary>
      <form action={requestProductType} className="mk-typereq-form">
        <input type="hidden" name="back" value={back} />
        <label>Ангиллын нэр<input name="name" maxLength={40} required placeholder="Жишээ: Тоглоом" /></label>
        <label>Тайлбар (заавал биш)<input name="note" maxLength={300} placeholder="Ямар бүтээгдэхүүн байршуулах гэж байна" /></label>
        <button className="mc-btn ghost">Хүсэлт илгээх</button>
      </form>
    </details>
  );
}

// Дугаарын талбарууд: нэмэх, засах хоёрт ижил. Үнэ, тайлбарыг зөвхөн Маркетаас засна (сэтгүүлийн бүтээгдэхүүн).
export function IssueFields({ i = {} }) {
  return (
    <>
      <div className="vd-opts">
        <label><span>Дугаар №</span><input name="number" type="number" min={1} max={10000} defaultValue={i.number ?? ""} required className="vd-pos" /></label>
        <label><span>Гарсан огноо</span><input name="issued_on" type="date" defaultValue={i.issued_on ? new Date(i.issued_on).toLocaleDateString("sv-SE") : ""} /></label>
      </div>
      <label className="vd-f"><span>Гарчиг</span><input name="title" defaultValue={i.title || ""} maxLength={140} required placeholder="Жишээ: Сансрын эрин" /></label>
      <label className="vd-f"><span>Зохиогчийн эрх</span><input name="copyright" defaultValue={i.copyright || ""} maxLength={120} placeholder="Жишээ: Анрид ХХК" /></label>
      <div className="vd-opts">
        <label><span>Үнэгүй харах хуудас</span><input name="preview_pages" type="number" min={10} max={50} defaultValue={Math.max(10, i.preview_pages ?? 10)} required /></label>
      </div>
    </>
  );
}

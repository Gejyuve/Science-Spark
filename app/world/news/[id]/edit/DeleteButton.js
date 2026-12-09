"use client";

// Мэдээг устгах: баталгаажуулалт асууна
export default function DeleteButton() {
  return (
    <button type="submit" name="decision" value="delete" className="wr-cancel wn-del" formNoValidate
      onClick={(e) => { if (!confirm("Энэ мэдээг устгах уу?")) e.preventDefault(); }}>
      Устгах
    </button>
  );
}

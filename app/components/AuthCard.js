import Link from "next/link";
import Spark from "./Spark";
import { SITE_NAME } from "@/lib/brand";
import BrandMark from "@/app/components/BrandMark";

// Figma: Нэвтрэх / Асаах дэлгэцийн нийтлэг карт (бүдэг ногоон дугуйтай арын дэвсгэр)
export default function AuthCard({ action, error, children, footer, button = "Асаая өө!", close = true, busy = false }) {
  return (
    <div className="au-wrap">
      <span className="au-blob a" aria-hidden="true" />
      <span className="au-blob b" aria-hidden="true" />
      <form className="au-card" action={action}>
        {close && (
          <Link href="/" className="au-close" aria-label="Хаах">
            <img src="/icons/close.svg" width={16} height={16} alt="" />
          </Link>
        )}
        <BrandMark size={96} className="au-logo" alt={SITE_NAME} />
        <div className="au-quote">
          <p>“Харанхуйг зүхэж суухаар<br />нэг ч гэсэн лаа асаа”</p>
          <span>Элеонора Рузвельт</span>
        </div>
        {error && <p className="error">{error}</p>}
        {children}
        <button className="au-primary" type="submit" disabled={busy}>
          {busy ? <Spark mono size={20} /> : <img src="/icons/flamew.svg" width={20} height={20} alt="" />}
          {button}
        </button>
        {footer}
      </form>
    </div>
  );
}

export function Field({ icon = "mail", ...props }) {
  return (
    <label className="au-field">
      {icon && <img src={`/icons/${icon}.svg`} width={20} height={20} alt="" />}
      <input {...props} />
    </label>
  );
}

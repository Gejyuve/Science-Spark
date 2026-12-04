import Link from "next/link";
import { startMerchant } from "./actions";

// Мерчантаар зөвхөн байгууллага бүртгүүлнэ: удирддаг байгууллагынхаа нэрээр эхлүүлэх товч, байгууллагагүй бол үүсгэх холбоос
export default function OrgStart({ org, next = null }) {
  if (!org) {
    return (
      <p className="mc-note">Одоогоор мерчантаар зөвхөн байгууллага бүртгүүлнэ. Эхлээд байгууллагынхаа профайлыг үүсгэж, админ нь болно уу. <Link href="/orgs/new" className="mc-link">Байгууллага үүсгэх</Link></p>
    );
  }
  return (
    <div className="mc-types">
      <form action={startMerchant}>
        {next && <input type="hidden" name="next" value={next} />}
        <button className="mc-type">
          <span><b>{org.name}</b><small>Байгууллагаараа мерчант болох</small></span>
          <img className="ic" src="/icons/chev16.svg" width={16} height={16} alt="" />
        </button>
      </form>
    </div>
  );
}

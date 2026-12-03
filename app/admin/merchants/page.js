import { redirect } from "next/navigation";

// Мерчантын жагсаалт Админ > Маркет > Мерчант руу нэгтгэгдсэн (хуучин холбоос, үйлдлийн буцах замд)
export default async function AdminMerchants({ searchParams }) {
  const { st = "", ok, error, q = "" } = await searchParams;
  const qs = new URLSearchParams({ st: "merchants" });
  if (st) qs.set("ms", st);
  for (const [k, v] of Object.entries({ q, ok, error })) if (v) qs.set(k, v);
  redirect(`/admin/products?${qs}`);
}

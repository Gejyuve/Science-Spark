import { IssueMock } from "@/app/magazine/Mock";

// Сэтгүүлийн бүтээгдэхүүний 3D дүрс: нэг дугаар эсвэл багцын дугааруудыг сэнс шиг дэлгэж харуулна
export default function MagMock({ issues, big = false }) {
  const n = issues.length;
  return (
    <span className={"mk-mock" + (n > 1 ? " fan" : " one") + (big ? " big" : "")} style={{ "--n": n }}>
      {issues.map((i, k) => (
        <span key={i.id} className="mk-m" style={{ "--k": k, "--c": k - (n - 1) / 2 }}>
          <IssueMock issue={i} eager={big} />
        </span>
      ))}
    </span>
  );
}

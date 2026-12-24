// Хуваалцах үеийн зураг (Open Graph, 1200x630): өөрийн зураггүй контент болон сайтын ерөнхий зураг.
// Facebook, Messenger, X гэх мэт платформ холбоосыг урьдчилж харуулахдаа энэ зургийг авна.
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { strip } from "@/lib/md";

export const OG_SIZE = { width: 1200, height: 630 };
const TAGLINE = "Агуу нээлт зөв асуултаас эхэлдэг";

// Inter (Latin + Кирилл, Ө Ү орсон) - lib/og-assets/ дахь жижигрүүлсэн хуулбар
let assets;
function loadAssets() {
  assets ||= Promise.all([
    readFile(join(process.cwd(), "lib/og-assets/Inter-SemiBold.otf")),
    readFile(join(process.cwd(), "lib/og-assets/Inter-Medium.otf")),
    readFile(join(process.cwd(), "lib/og-assets/lockup-color-dark.svg")),
    readFile(join(process.cwd(), "lib/og-assets/space.jpg")),
  ]).then(([semi, medium, lockup, space]) => ({
    fonts: [
      { name: "Inter", data: semi, weight: 600, style: "normal" },
      { name: "Inter", data: medium, weight: 500, style: "normal" },
    ],
    lockup: `data:image/svg+xml;base64,${lockup.toString("base64")}`,
    space: `data:image/jpeg;base64,${space.toString("base64")}`,
  }));
  return assets.catch((e) => { assets = null; throw e; });
}

// Урт текстийг үгийн хил дээр тасалж "…" нэмнэ
function clip(s, max) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "").replace(/[,;:—-]+$/, "") + "…" : t;
}

// Эхний өгүүлбэр (хэт богино бол дараагийнхыг нь нийлүүлнэ)
function firstSentence(src) {
  const t = strip(src).replace(/\s+/g, " ").trim();
  const m = t.match(/^.{10,}?[.!?…](?=\s|$)/);
  return m ? m[0] : t;
}

// Контентын хуваалцах текст: асуулт, бодрол бол өөрийнх нь эхний өгүүлбэр, бусад нь гарчиг
export function shareText(post) {
  if (post.kind === "Асуулт" || post.kind === "Бодрол") return clip(firstSentence(post.body) || post.title, 150);
  return clip(post.title || firstSentence(post.body), 150);
}

// Тайлбар (og:description): товч агуулга
export function shareDescription(post) {
  return clip(post.subtitle || strip(post.body), 200);
}

const KIND_LABEL = { Үг: "Толь" };

// Дэвсгэр: Сүүн зам (NASA, Artemis II, art002e012588), лого үндсэн өнгөөрөө зүүн дээд буланд
export async function ogImage({ text, kind } = {}) {
  const { fonts, lockup, space } = await loadAssets();
  const main = text || TAGLINE;
  const size = main.length <= 40 ? 64 : main.length <= 80 ? 52 : main.length <= 120 ? 44 : 38;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Inter",
        backgroundColor: "#05070c", backgroundImage: `url(${space})`, backgroundSize: "1200px 630px" }}>
        {/* Текст уншигдахуйц байхаар зүүн тал руу бараан */}
        <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex",
          background: "linear-gradient(90deg, rgba(3,5,10,0.78) 0%, rgba(3,5,10,0.45) 45%, rgba(3,5,10,0) 80%)" }} />
        <div style={{ display: "flex", flexDirection: "column", padding: "60px 72px", width: "100%", height: "100%" }}>
          <img src={lockup} width={340} height={68} />
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flexGrow: 1, width: 900 }}>
            {kind && (
              <div style={{ display: "flex", marginBottom: 22 }}>
                <span style={{ fontSize: 22, fontWeight: 600, color: "#05070c", background: "#5DCBC0", borderRadius: 999, padding: "5px 18px" }}>{KIND_LABEL[kind] || kind}</span>
              </div>
            )}
            <div style={{ fontSize: size, fontWeight: 600, lineHeight: 1.18, color: "#ffffff", letterSpacing: -0.5 }}>{main}</div>
          </div>
          {text && <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: "#5DCBC0" }}>{TAGLINE}</div>}
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    }
  );
}

// Хуваалцах үеийн зураг (Open Graph, 1200x630): өөрийн зураггүй контент болон сайтын ерөнхий зураг.
// Facebook, Messenger, X гэх мэт платформ холбоосыг урьдчилж харуулахдаа энэ зургийг авна.
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { strip } from "@/lib/md";

export const OG_SIZE = { width: 1200, height: 630 };
const TAGLINE = "Агуу нээлт зөв асуултаас эхэлдэг...";

// Inter (Latin + Кирилл, Ө Ү орсон) - lib/og-assets/ дахь жижигрүүлсэн хуулбар
let assets;
const svgUri = (b) => `data:image/svg+xml;base64,${b.toString("base64")}`;
function loadAssets() {
  assets ||= Promise.all([
    readFile(join(process.cwd(), "lib/og-assets/Inter-SemiBold.otf")),
    readFile(join(process.cwd(), "lib/og-assets/Inter-Medium.otf")),
    readFile(join(process.cwd(), "lib/og-assets/Inter-Bold.otf")),
    readFile(join(process.cwd(), "lib/og-assets/mark-3d.svg")),
    readFile(join(process.cwd(), "lib/og-assets/wordmark-white.svg")),
    readFile(join(process.cwd(), "lib/og-assets/blackhole.jpg")),
  ]).then(([semi, medium, bold, mark, word, bg]) => ({
    fonts: [
      { name: "Inter", data: semi, weight: 600, style: "normal" },
      { name: "Inter", data: medium, weight: 500, style: "normal" },
      { name: "Inter", data: bold, weight: 700, style: "normal" },
    ],
    mark: svgUri(mark),
    word: svgUri(word),
    bg: `data:image/jpeg;base64,${bg.toString("base64")}`,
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

// Нэг ерөнхий зураг: сайтын бүх хуудас болон ковергүй постууд.
// Дэвсгэр: M87* хар нүхний бодит зураг (EHT Collaboration, ESO eso1907a, CC BY 4.0; нэр нь зурган дээр шингэсэн). Зүүн дээр 3D тэмдэг (томруулдаг шил цагаан) + цагаан бичиг, доод буланд уриа.
export async function ogImage() {
  const { fonts, mark, word, bg } = await loadAssets();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Inter",
        backgroundColor: "#030304", backgroundImage: `url(${bg})`, backgroundSize: "1200px 630px" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex",
          background: "linear-gradient(90deg, rgba(3,3,4,0.75) 0%, rgba(3,3,4,0.35) 40%, rgba(3,3,4,0) 70%)" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "52px 72px 56px", width: "100%", height: "100%" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <img src={mark} width={88} height={90} />
            <img src={word} width={299} height={38} style={{ marginLeft: 16 }} />
          </div>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color: "rgba(255,255,255,0.5)", letterSpacing: -0.3 }}>{TAGLINE}</div>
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

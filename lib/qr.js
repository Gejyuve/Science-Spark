import QRCode from "qrcode";

// QR кодыг SVG data URI болгоно (<img src>-д). Хар цагаан, захын зайтай: утасны дэлгэцнээс ч уншигдана.
export async function qrDataUri(text) {
  const svg = await QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: { dark: "#000000", light: "#ffffff" } });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

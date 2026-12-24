import { ogImage } from "@/lib/og";

// Хуучин холбоосууд (Facebook-ийн кэш) /og/[id]-г заадаг тул ерөнхий зургийг өгнө. Ковергүй пост ч /og-г ашигладаг.
export async function GET() {
  return ogImage();
}

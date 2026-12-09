// Brand glyphs for profile social links. Paths come from the Figma icons in
// public/icons/s_*.svg, cropped to the glyph so they render large and in
// currentColor (each link sets its brand colour in CSS: .soc-<key>).
const S = { stroke: "currentColor", strokeWidth: 1.83333, fill: "none" };
const GLYPH = {
  facebook: <path fill="currentColor" d="M25.0997 32.25V25.65H27.2997L27.6663 23.0833H25.0997V21.525C25.0997 20.7917 25.3747 20.2417 26.383 20.2417H27.6663V17.95C27.3913 17.95 26.658 17.8583 25.7413 17.8583C23.8163 17.8583 22.533 19.05 22.533 21.1583V23.0833H20.333V25.65H22.533V32.25H25.0997Z" />,
  instagram: <>
    <path {...S} d="M27.2083 15.75H20.7917C18.0072 15.75 15.75 18.0072 15.75 20.7917V27.2083C15.75 29.9928 18.0072 32.25 20.7917 32.25H27.2083C29.9928 32.25 32.25 29.9928 32.25 27.2083V20.7917C32.25 18.0072 29.9928 15.75 27.2083 15.75Z" />
    <circle {...S} cx="24" cy="24" r="3.6667" />
    <circle fill="currentColor" cx="28.767" cy="19.2333" r="1.1" />
  </>,
  x: <path fill="currentColor" d="M17.583 17.5833H20.7913L24.0913 22.075L28.033 17.5833H29.408L24.8247 22.9L30.4163 30.4167H27.208L23.7247 25.7417L19.5997 30.4167H18.2247L22.9913 24.9167L17.583 17.5833Z" />,
  linkedin: <path fill="currentColor" d="M17.858 21.8H20.2413V30.4167H17.858V21.8ZM19.0497 17.7667C19.4387 17.7667 19.8117 17.9212 20.0868 18.1962C20.3618 18.4713 20.5163 18.8443 20.5163 19.2333C20.5163 19.6223 20.3618 19.9954 20.0868 20.2704C19.8117 20.5455 19.4387 20.7 19.0497 20.7C18.6607 20.7 18.2876 20.5455 18.0126 20.2704C17.7375 19.9954 17.583 19.6223 17.583 19.2333C17.583 18.8443 17.7375 18.4713 18.0126 18.1962C18.2876 17.9212 18.6607 17.7667 19.0497 17.7667ZM22.3497 21.8H24.6413V22.9C25.008 22.2583 25.9247 21.6167 27.208 21.6167C29.7747 21.6167 30.233 23.2667 30.233 25.4667V30.4167H27.8497V26.2C27.8497 25.1917 27.8497 24 26.4747 24C25.0997 24 24.9163 25.0083 24.9163 26.1083V30.4167H22.533L22.3497 21.8Z" />,
  youtube: <>
    <path {...S} d="M29.0413 17.5833H18.958C16.6798 17.5833 14.833 19.4302 14.833 21.7083V26.2917C14.833 28.5699 16.6798 30.4167 18.958 30.4167H29.0413C31.3195 30.4167 33.1663 28.5699 33.1663 26.2917V21.7083C33.1663 19.4302 31.3195 17.5833 29.0413 17.5833Z" />
    <path fill="currentColor" d="M22.167 21.4333V26.5667L26.567 24L22.167 21.4333Z" />
  </>,
};

export const SOCIAL_NAMES = { facebook: "Facebook", instagram: "Instagram", x: "X", linkedin: "LinkedIn", youtube: "YouTube" };

export default function SocialIcon({ k, size = 20 }) {
  const g = GLYPH[k];
  if (!g) return null;
  return <svg width={size} height={size} viewBox="14 14 20 20" aria-hidden="true" focusable="false">{g}</svg>;
}

// One round link per social account, brand coloured. `cls` picks the size.
export function SocialLinks({ socials, cls = "soc", size = 20, rel = "noopener nofollow" }) {
  return socials.filter(([k, v]) => GLYPH[k] && v).map(([k, v]) => (
    <a key={k} href={v} target="_blank" rel={rel} className={`${cls} soc-${k}`} title={SOCIAL_NAMES[k]} aria-label={SOCIAL_NAMES[k]}>
      <SocialIcon k={k} size={size} />
    </a>
  ));
}

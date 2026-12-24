// Брэндийн тэмдэг (томруулдаг шилтэй гар). Брэндбүүкийн дагуу бараан горимд цагаан хувилбар нь харагдана.
export default function BrandMark({ size = 56, className = "", alt = "" }) {
  return (
    <>
      <img className={"bm-l " + className} src="/icons/logo.svg" width={size} height={size} alt={alt} />
      <img className={"bm-d " + className} src="/icons/logo-dark.svg" width={size} height={size} alt="" aria-hidden="true" />
    </>
  );
}

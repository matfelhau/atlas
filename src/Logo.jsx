// Atlas-logo: en "A" med en buet breddegrad – kart/klode-preg. Gull på mørkt.
export default function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="Atlas">
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE3A3" />
          <stop offset="1" stopColor="#F2B04F" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#logo-bg)" />
      <path d="M9 24 L16 7.5 L23 24" fill="none" stroke="#14161A" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.5 18.2 Q16 14.2 23.5 18.2" fill="none" stroke="#14161A" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

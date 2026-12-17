// Atlas-logo: firtakket kompassrose i gull på mørk flis (kart og navigasjon).
export default function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="Atlas">
      <rect x=".4" y=".4" width="31.2" height="31.2" rx="8" fill="#16191D" stroke="#2A2E33" strokeWidth=".8" />
      <path d="M16 5.5 18.4 13.6 26.5 16 18.4 18.4 16 26.5 13.6 18.4 5.5 16 13.6 13.6Z" fill="#FFD47D" />
      {size >= 20 && <circle cx="16" cy="16" r="2" fill="#16191D" />}
    </svg>
  );
}

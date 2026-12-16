/** The painted wall-sundial mark: a gilded sun, a gnomon, and a fan of ochre hour lines on plaster. */
const r2 = (n: number) => Math.round(n * 100) / 100;
const HOURS = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11].map((i) => Math.PI - (i / 12) * Math.PI);
const RAYS = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);

export function SundialMark({ size = 32, spin = false }: { size?: number; spin?: boolean }) {
  const cx = 20, cy = 17;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="sd-plaster" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#fbf0d6" /><stop offset="100%" stopColor="#e6cf9d" /></linearGradient>
        <radialGradient id="sd-sun" cx="40%" cy="35%"><stop offset="0%" stopColor="#ffe6a3" /><stop offset="100%" stopColor="#d4932f" /></radialGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="10" fill="url(#sd-plaster)" stroke="#b8935a" strokeOpacity=".7" />
      <path d={`M ${cx - 15} ${cy} A 15 15 0 0 0 ${cx + 15} ${cy}`} fill="none" stroke="#8a3a20" strokeWidth="1.6" />
      <line x1={cx - 15} y1={cy} x2={cx + 15} y2={cy} stroke="#8a3a20" strokeOpacity=".6" strokeWidth="1" />
      {HOURS.map((a, i) => (
        <line key={i} x1={r2(cx + Math.cos(a) * 8)} y1={r2(cy + Math.sin(a) * 8)} x2={r2(cx + Math.cos(a) * 15)} y2={r2(cy + Math.sin(a) * 15)} stroke="#8a3a20" strokeOpacity=".55" strokeWidth=".9" />
      ))}
      <g className={spin ? "shadow-sweep" : undefined} style={spin ? { transformOrigin: `${cx}px ${cy}px` } : undefined}>
        <path d={`M ${cx} ${cy} L ${cx + 9} ${cy + 11} L ${cx + 6} ${cy + 12} Z`} fill="#2a1d12" opacity=".22" />
      </g>
      {RAYS.map((a, i) => {
        const w = i % 2 ? 0.16 : 0.22, R1 = 5.6, R2 = i % 2 ? 8 : 9.6;
        return <path key={i} d={`M ${r2(cx + Math.cos(a - w) * R1)} ${r2(cy + Math.sin(a - w) * R1)} L ${r2(cx + Math.cos(a) * R2)} ${r2(cy + Math.sin(a) * R2)} L ${r2(cx + Math.cos(a + w) * R1)} ${r2(cy + Math.sin(a + w) * R1)} Z`} fill="#c98a2e" />;
      })}
      <circle cx={cx} cy={cy} r="5.6" fill="url(#sd-sun)" stroke="#8a4a16" strokeWidth=".8" />
      <path d={`M ${cx} ${cy} L ${cx - 0.4} ${cy + 13}`} stroke="#2a1d12" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="1.4" fill="#2a1d12" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <SundialMark size={32} />
      <span className="display text-[1.2rem] font-semibold tracking-[0.14em]">SUNDIAL</span>
    </span>
  );
}

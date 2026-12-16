/**
 * The landing hero's backdrop: a painted wall sundial on sun-warmed plaster between two columns,
 * in the manner of an Italian fresco. Pure SVG, deterministic (seeded), so it renders on the server.
 */
const W = 1500, H = 640, O = [750, 70] as const, R = 232;
const NUMS = ["VI", "VII", "VIII", "IX", "X", "XI", "XII", "I", "II", "III", "IV", "V", "VI"];
const r2 = (n: number) => Math.round(n * 10) / 10;

function seeded(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

function cracks() {
  const rnd = seeded(42);
  const out: string[] = [];
  const walk = (x: number, y: number, ang: number, len: number, depth: number) => {
    let d = `M ${r2(x)} ${r2(y)}`;
    for (let k = 0; k < len; k++) {
      ang += (rnd() - 0.5) * 0.9; x += Math.cos(ang) * 9; y += Math.sin(ang) * 9; d += ` L ${r2(x)} ${r2(y)}`;
      if (depth < 1 && rnd() < 0.08) walk(x, y, ang + (rnd() - 0.5) * 2, (len * 0.5) | 0, depth + 1);
    }
    out.push(d);
  };
  for (let i = 0; i < 8; i++) walk(160 + rnd() * 1180, rnd() * H, rnd() * Math.PI * 2, 10 + rnd() * 16, 0);
  return out;
}
const CRACKS = cracks();

const hour = (i: number) => Math.PI - (i / 12) * Math.PI;
const at = (a: number, rad: number) => [r2(O[0] + Math.cos(a) * rad), r2(O[1] + Math.sin(a) * rad)] as const;

function Column({ x }: { x: number }) {
  return (
    <g>
      <rect x={x + 10} y={58} width={80} height={H - 96} fill="url(#fr-shaft)" />
      {Array.from({ length: 7 }, (_, f) => <line key={f} x1={x + 20 + f * 10} y1={60} x2={x + 20 + f * 10} y2={H - 40} stroke="#5a4630" strokeOpacity=".3" strokeWidth="1.4" />)}
      <path d={`M ${x - 6} 58 L ${x + 106} 58 L ${x + 96} 40 L ${x + 4} 40 Z`} fill="url(#fr-shaft)" />
      <rect x={x - 12} y={22} width={124} height={18} fill="url(#fr-shaft)" />
      <rect x={x - 12} y={0} width={124} height={22} fill="#bfa983" />
      <rect x={x - 4} y={H - 38} width={108} height={14} fill="url(#fr-shaft)" />
      <rect x={x - 12} y={H - 24} width={124} height={24} fill="#a8916c" />
    </g>
  );
}

export default function FrescoScene({ className = "" }: { className?: string }) {
  const shadowA = Math.PI / 2, sc = Math.cos(shadowA), ss = Math.sin(shadowA), px = -ss, py = sc;
  const shadow = `M ${r2(O[0] + sc * 40 + px * 5)} ${r2(O[1] + ss * 40 + py * 5)} L ${r2(O[0] + sc * 222 + px * 14)} ${r2(O[1] + ss * 222 + py * 14)} L ${r2(O[0] + sc * 222 - px * 4)} ${r2(O[1] + ss * 222 - py * 4)} L ${r2(O[0] + sc * 40 - px * 3)} ${r2(O[1] + ss * 40 - py * 3)} Z`;
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <radialGradient id="fr-sky" cx="50%" cy="10%" r="90%">
          <stop offset="0" stopColor="#fff3d2" /><stop offset=".16" stopColor="#f2d59a" />
          <stop offset=".42" stopColor="#b9ab8c" /><stop offset=".72" stopColor="#71899a" /><stop offset="1" stopColor="#455b6a" />
        </radialGradient>
        <filter id="fr-clouds" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".0028 .006" numOctaves="5" seed="11" />
          <feColorMatrix values="0 0 0 0 .97  0 0 0 0 .93  0 0 0 0 .84  0 0 0 2.4 -1.15" />
        </filter>
        <filter id="fr-blotch" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="4" seed="7" />
          <feColorMatrix values="0 0 0 0 .42  0 0 0 0 .32  0 0 0 0 .2  0 0 0 1.5 -.62" />
        </filter>
        <filter id="fr-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" />
          <feColorMatrix values="0 0 0 0 .3  0 0 0 0 .24  0 0 0 0 .17  0 0 0 -1.6 1.05" />
        </filter>
        <filter id="fr-rough"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="5" /><feDisplacementMap in="SourceGraphic" scale="3" /></filter>
        <filter id="fr-soft"><feGaussianBlur stdDeviation="3" /></filter>
        <radialGradient id="fr-sun"><stop offset="0" stopColor="#fffdf2" /><stop offset=".25" stopColor="#ffe7a6" stopOpacity=".95" /><stop offset=".6" stopColor="#f3b862" stopOpacity=".35" /><stop offset="1" stopColor="#f3b862" stopOpacity="0" /></radialGradient>
        <radialGradient id="fr-disc" cx="40%" cy="35%"><stop offset="0" stopColor="#ffe29a" /><stop offset="1" stopColor="#d89a3c" /></radialGradient>
        <linearGradient id="fr-shaft" x1="0" x2="1"><stop offset="0" stopColor="#6d5a43" /><stop offset=".3" stopColor="#d9c7a4" /><stop offset=".55" stopColor="#ead9b6" /><stop offset="1" stopColor="#7a6449" /></linearGradient>
        <linearGradient id="fr-shadow" x1="0" x2="1"><stop offset="0" stopColor="#1d140b" stopOpacity=".55" /><stop offset="1" stopColor="#1d140b" stopOpacity="0" /></linearGradient>
        <radialGradient id="fr-vig" cx="50%" cy="35%" r="80%"><stop offset=".5" stopColor="#2a1a0c" stopOpacity="0" /><stop offset="1" stopColor="#2a1a0c" stopOpacity=".6" /></radialGradient>
      </defs>

      <rect width={W} height={H} fill="url(#fr-sky)" />
      <rect width={W} height={H} filter="url(#fr-clouds)" opacity=".9" />
      <rect width={W} height={H} filter="url(#fr-blotch)" opacity=".55" />
      <circle cx={O[0]} cy={O[1]} r="250" fill="url(#fr-sun)" />

      <g filter="url(#fr-rough)">
        <path d={`M ${O[0] - 258} ${O[1]} A 258 258 0 0 0 ${O[0] + 258} ${O[1]}`} fill="none" stroke="#7a2e1b" strokeOpacity=".55" strokeWidth="3" />
        <path d={`M ${O[0] - R} ${O[1]} A ${R} ${R} 0 0 0 ${O[0] + R} ${O[1]}`} fill="none" stroke="#7a2e1b" strokeOpacity=".45" strokeWidth="1.6" />
        <g stroke="#5b2414" strokeLinecap="round">
          {Array.from({ length: 13 }, (_, i) => {
            const a = hour(i), [x1, y1] = at(a, 56), [x2, y2] = at(a, R);
            const h = a - Math.PI / 24, [hx1, hy1] = at(h, 180), [hx2, hy2] = at(h, R);
            return (
              <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={i % 3 === 0 ? 2.6 : 1.5} strokeOpacity={i % 3 === 0 ? 0.75 : 0.5} />
                {i < 12 && <line x1={hx1} y1={hy1} x2={hx2} y2={hy2} strokeWidth="1" strokeOpacity=".35" />}
              </g>
            );
          })}
        </g>
        <g fill="#7a2e1b" textAnchor="middle" dominantBaseline="middle" style={{ fontFamily: "var(--font-cinzel), Georgia, serif", fontWeight: 700, fontSize: 19 }}>
          {NUMS.map((n, i) => { const a = hour(i); return <text key={i} x={r2(O[0] + Math.cos(a) * (R + 46))} y={r2(O[1] + Math.sin(a) * (R + 40))}>{n}</text>; })}
        </g>
      </g>

      {/* the gnomon's shadow, drawn at noon and swept across the hours */}
      <g className="shadow-sweep" style={{ transformOrigin: `${O[0]}px ${O[1]}px` }}>
        <path d={shadow} fill="url(#fr-shadow)" filter="url(#fr-soft)" />
      </g>

      <g transform={`translate(${O[0]} ${O[1]})`}>
        <g fill="#c98a2e" opacity=".92">
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * Math.PI * 2, w = i % 2 ? 0.06 : 0.1, a1 = 34, a2 = i % 2 ? 48 : 60;
            return <path key={i} d={`M ${r2(Math.cos(a - w) * a1)} ${r2(Math.sin(a - w) * a1)} L ${r2(Math.cos(a) * a2)} ${r2(Math.sin(a) * a2)} L ${r2(Math.cos(a + w) * a1)} ${r2(Math.sin(a + w) * a1)} Z`} />;
          })}
        </g>
        <circle r="30" fill="url(#fr-disc)" stroke="#8a4a16" strokeWidth="2" />
        <circle r="22" fill="none" stroke="#fff3cf" strokeOpacity=".55" strokeWidth="1.5" />
        <path d="M0 0 L -5 96" stroke="#2a1d12" strokeWidth="5" strokeLinecap="round" />
        <circle r="5" fill="#2a1d12" />
      </g>

      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {CRACKS.map((d, i) => (
          <g key={i}>
            <path d={d} stroke="#f8ecd2" strokeWidth="1.8" strokeOpacity=".25" transform="translate(.8 .8)" />
            <path d={d} stroke="#3a2615" strokeWidth=".9" strokeOpacity=".3" />
          </g>
        ))}
      </g>
      <rect width={W} height={H} filter="url(#fr-grain)" opacity=".45" />

      <Column x={34} />
      <Column x={W - 134} />

      <rect width={W} height={H} fill="url(#fr-vig)" />
    </svg>
  );
}

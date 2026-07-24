// CookieJar — animated SVG cookie jar that fills up as the user earns points.
//
// Fill levels (out of `max` points, default 500):
//   0                → empty jar
//   1–24%            → one cookie (quarter full)
//   25–49%           → two cookies (half full)
//   50–74%           → four cookies (three quarters full)
//   75–99%           → five cookies (full)
//   100%+            → full and glowing gold

function CookieJar({ points = 0, max = 500 }) {
  const level = Math.min(points / max, 1);         // 0 to 1
  const isFull = points >= max;

  // How many of the 6 cookie slots to fill
  const POSITIONS = [
    { cx: 100, cy: 188, r: 16 },   // slot 1 — bottom center
    { cx: 75,  cy: 182, r: 14 },   // slot 2 — bottom left
    { cx: 125, cy: 182, r: 14 },   // slot 3 — bottom right
    { cx: 100, cy: 158, r: 16 },   // slot 4 — middle center
    { cx: 76,  cy: 153, r: 13 },   // slot 5 — middle left
    { cx: 124, cy: 153, r: 13 },   // slot 6 — middle right
  ];

  const visibleCount =
    level === 0       ? 0 :
    level < 0.25      ? 1 :
    level < 0.50      ? 2 :
    level < 0.75      ? 4 :
    level < 1.0       ? 5 : 6;

  // Overflow cookies that appear above the jar rim when full
  const overflowPositions = [
    { cx: 90,  cy: 62, r: 12 },
    { cx: 112, cy: 56, r: 11 },
  ];

  return (
    <svg
      viewBox="0 0 200 250"
      xmlns="http://www.w3.org/2000/svg"
      className={`cookie-jar-svg ${isFull ? "cookie-jar-glow" : ""}`}
      aria-label={`Cookie jar ${Math.round(level * 100)}% full`}
      role="img"
    >
      {/* ── Clip path — clips cookies to the inside of the jar ── */}
      <defs>
        <clipPath id="jar-interior">
          <path d="M46 80 Q34 130 38 185 Q42 222 100 222 Q158 222 162 185 Q166 130 154 80 Z" />
        </clipPath>
      </defs>

      {/* ── Lid shadow ── */}
      <ellipse cx="100" cy="78" rx="58" ry="8" fill="rgba(0,0,0,0.25)" />

      {/* ── Jar body ── */}
      <path
        d="M44 78 Q32 130 36 186 Q40 224 100 224 Q160 224 164 186 Q168 130 156 78 Z"
        fill="var(--surface)"
        stroke="rgba(201,150,58,0.35)"
        strokeWidth="1.5"
      />

      {/* ── Fill level tint (shows how full the jar is) ── */}
      <rect
        x="36" y={224 - level * 146} width="128" height={level * 146}
        fill="rgba(201,150,58,0.06)"
        clipPath="url(#jar-interior)"
      />

      {/* ── Cookies inside the jar ── */}
      <g clipPath="url(#jar-interior)">
        {POSITIONS.slice(0, visibleCount).map((pos, i) => (
          <g key={i} className="jar-cookie" style={{ animationDelay: `${i * 0.1}s` }}>
            {/* Cookie base circle */}
            <circle cx={pos.cx} cy={pos.cy} r={pos.r} fill="#c9963a" />
            {/* Chocolate chip dots */}
            <circle cx={pos.cx - 5} cy={pos.cy - 4} r={2.5} fill="#3a2614" opacity="0.9" />
            <circle cx={pos.cx + 4} cy={pos.cy - 5} r={2}   fill="#3a2614" opacity="0.9" />
            <circle cx={pos.cx + 5} cy={pos.cy + 4} r={2.5} fill="#3a2614" opacity="0.9" />
            <circle cx={pos.cx - 4} cy={pos.cy + 5} r={2}   fill="#3a2614" opacity="0.9" />
            <circle cx={pos.cx}     cy={pos.cy}     r={2}   fill="#3a2614" opacity="0.7" />
          </g>
        ))}
      </g>

      {/* ── Overflow cookies (when jar is at 500+ points) ── */}
      {isFull && overflowPositions.map((pos, i) => (
        <g key={i} className="jar-cookie-overflow">
          <circle cx={pos.cx} cy={pos.cy} r={pos.r} fill="#c9963a" />
          <circle cx={pos.cx - 3} cy={pos.cy - 3} r={2} fill="#3a2614" opacity="0.9" />
          <circle cx={pos.cx + 3} cy={pos.cy + 3} r={2} fill="#3a2614" opacity="0.9" />
        </g>
      ))}

      {/* ── Glass shine on the jar ── */}
      <path
        d="M52 85 Q46 140 48 190"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
      />

      {/* ── Lid ── */}
      <rect x="36" y="66" width="128" height="18" rx="5" fill="var(--gold)" />
      <ellipse cx="100" cy="66" rx="64" ry="10" fill="var(--gold-light)" />

      {/* ── Lid knob ── */}
      <rect x="86" y="50" width="28" height="18" rx="6" fill="var(--gold)" />
      <ellipse cx="100" cy="50" rx="14" ry="6" fill="var(--gold-light)" />
    </svg>
  );
}

export default CookieJar;

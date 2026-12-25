// Christmas decorations for the header. To take them down after the holidays,
// revert the commit that added this file.

// Fixed values, so the server and browser render the same flakes.
const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37 + 5) % 100,
  size: 2 + ((i * 7) % 4),
  duration: 7 + ((i * 5) % 8),
  delay: -((i * 3.7) % 14),
}));

export function Snow() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

const RED = "#c8372d";
const GOLD = "#e9b13b";
const GREEN = "#3f8a5b";

// x, y and color of each bulb within one 160px stretch of wire.
const STRANDS: [number, number, string][][] = [
  [[16, 7, RED], [64, 7, GREEN], [120, 10, GOLD]],
  [[40, 10, GOLD], [96, 7, RED], [144, 7, GREEN]],
];

export function Lights() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-7">
      {STRANDS.map((bulbs, s) => (
        <svg key={s} className={`absolute inset-0 h-full w-full ${s ? "lights-late" : ""}`}>
          <defs>
            <pattern id={`lights-${s}`} width="160" height="28" patternUnits="userSpaceOnUse">
              {s === 0 && (
                <path d="M0 2Q40 18 80 2Q120 18 160 2" fill="none" stroke="#24493a" strokeWidth="1.5" />
              )}
              {bulbs.map(([x, y, color]) => (
                <g key={x} transform={`translate(${x} ${y})`}>
                  <rect x="-2" y="-1" width="4" height="4" rx="1" fill="#24493a" />
                  <path d="M0 14C-5 10-4 3 0 3S5 10 0 14Z" fill={color} />
                </g>
              ))}
            </pattern>
            <pattern id={`glow-${s}`} width="160" height="28" patternUnits="userSpaceOnUse">
              {bulbs.map(([x, y, color]) => (
                <g key={x} transform={`translate(${x} ${y + 8})`}>
                  <circle r="9" fill={color} opacity="0.22" />
                  <ellipse cx="-1" cy="-1" rx="1.2" ry="2.4" fill="#fff" opacity="0.8" />
                </g>
              ))}
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#lights-${s})`} />
          <rect className="lights-glow" width="100%" height="100%" fill={`url(#glow-${s})`} />
        </svg>
      ))}
    </div>
  );
}

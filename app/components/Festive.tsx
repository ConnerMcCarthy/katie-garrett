// Christmas snow over the whole site, shown from app/layout.tsx.
import type { CSSProperties } from "react";

// Repeatable random numbers from 0 to 1. Seeded, so the server and browser
// draw the same flakes; whole-number math keeps every engine in agreement.
function seeded(seed: number) {
  let n = seed * 7919 + 17;
  const next = () => (n = (n * 48271) % 2147483647) / 2147483647;
  next();
  next();
  return next;
}

// Draws one arm of a flake, pointing up from the center; it is repeated six
// times around. More branches means a more detailed flake.
function drawArm(seed: number, branches: number) {
  const rand = seeded(seed);
  const between = (min: number, max: number) => min + rand() * (max - min);
  const n = (v: number) => Math.round(v * 10) / 10;
  const tip = between(41, 47);
  let d = "";

  // Center: a hexagon, or the arms simply meeting.
  let start = 0;
  if (branches > 1 && rand() < 0.55) {
    start = between(7, 14);
    const x = n(start / 2);
    const y = n(start * 0.866);
    d += `M${-x} ${-y}H${x}`;
    // The hexagon's flat side crosses the arm here.
    start = y;
  }
  d += `M0 ${n(-start)}V${n(-tip)}`;

  // Side branches, longest at a different place on each flake.
  const slope = between(0.45, 0.85); // how far they lean toward the tip
  const first = start + between(8, 13);
  const gap = (tip - 5 - first) / Math.max(1, branches - 1);
  const widest = rand();
  for (let b = 0; b < branches; b++) {
    const at = branches === 1 ? between(20, 30) : first + gap * (b + between(-0.15, 0.15));
    const along = branches === 1 ? 0.5 : b / (branches - 1);
    const wanted = between(11, 17) * (1 - 0.6 * Math.abs(along - widest));
    // Stay clear of the neighboring arms and inside the drawing.
    const x = Math.min(wanted, at * 0.6, (48 - at) / slope);
    const y = at + x * slope;
    d += `M${n(-x)} ${n(-y)}L0 ${n(-at)}L${n(x)} ${n(-y)}`;
  }

  // Some detailed flakes get a small diamond on each arm.
  if (branches > 2 && rand() < 0.5) {
    const at = between(first, tip - 14);
    const w = between(3, 5);
    const h = between(8, 12);
    d += `M0 ${n(-at)}L${n(-w)} ${n(-at - h / 2)}L0 ${n(-at - h)}L${n(w)} ${n(-at - h / 2)}Z`;
  }
  return d;
}

// Three depths: far flakes are small, faint and slow; near ones are big and fast.
// sway is how far, in px, a flake flutters to each side.
const LAYERS = [
  { count: 26, size: 7, sizeRange: 4, opacity: 0.55, duration: 24, sway: 8, line: 8, branches: [1, 2] },
  { count: 15, size: 14, sizeRange: 7, opacity: 0.75, duration: 16, sway: 16, line: 4.8, branches: [2, 3] },
  { count: 8, size: 28, sizeRange: 15, opacity: 0.95, duration: 10, sway: 26, line: 3, branches: [3, 4, 5] },
];

// Computed from the index, not at random, so the server and browser match.
const FLAKES = LAYERS.flatMap((layer, l) =>
  Array.from({ length: layer.count }, (_, i) => {
    const duration = layer.duration + ((i * 5) % 7);
    return {
      arm: drawArm(l * 100 + i + 1, layer.branches[i % layer.branches.length]),
      line: layer.line,
      left: (i * 37 + l * 13 + 4) % 100,
      size: layer.size + ((i * 7) % layer.sizeRange),
      opacity: layer.opacity,
      duration,
      // Start partway down, scattered so the flakes don't line up in rows.
      delay: -Math.round((((i * i * 29 + i * 17 + l * 31) % 97) / 97) * duration * 10) / 10,
      sway: Math.round(layer.sway * (0.7 + ((i * 3) % 7) / 10)),
      flutter: 2.2 + ((i * 7) % 10) / 5,
      flutterDelay: -((i * 13) % 40) / 10,
      spin: 14 + ((i * 11) % 13),
      reverse: i % 2 === 1,
    };
  })
);

export function Snow() {
  return (
    // Behind the text and photos, above the page and header (-z-20) backgrounds.
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: `${f.left}%`,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        >
          <span
            className="snowflutter"
            style={
              {
                "--sway": `${f.sway}px`,
                animationDuration: `${f.flutter}s`,
                animationDelay: `${f.flutterDelay}s`,
              } as CSSProperties
            }
          >
            <svg
              width={f.size}
              height={f.size}
              viewBox="-50 -50 100 100"
              fill="none"
              stroke="currentColor"
              strokeWidth={f.line}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ animationDuration: `${f.spin}s`, animationDirection: f.reverse ? "reverse" : "normal" }}
            >
              <path id={`flake-${i}`} d={f.arm} />
              {[60, 120, 180, 240, 300].map((angle) => (
                <use key={angle} href={`#flake-${i}`} transform={`rotate(${angle})`} />
              ))}
            </svg>
          </span>
        </span>
      ))}
    </div>
  );
}

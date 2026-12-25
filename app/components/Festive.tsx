// Christmas snow over the whole site, shown from app/layout.tsx.

// One arm of each flake, pointing up from the center; drawn six times around.
// Small flakes get simple shapes with thick lines so they stay crisp.
const SHAPES = [
  { id: "flake-simple", width: 9, arm: "M0 0V-44M0-24L-13-36M0-24L13-36" },
  { id: "flake-star", width: 5, arm: "M0 0V-46M0-16L-9-24M0-16L9-24M0-29L-11-39M0-29L11-39" },
  {
    id: "flake-fern",
    width: 3.2,
    arm: "M0 0V-47M0-12L-6-17M0-12L6-17M0-21L-12-31M0-21L12-31M0-31L-9-39M0-31L9-39M0-40L-4-44M0-40L4-44",
  },
  {
    id: "flake-plate",
    width: 3.2,
    arm: "M0-13V-47M-6.5-11.3L0-15L6.5-11.3M0-15L-7-23L0-31L7-23ZM0-34L-9-42M0-34L9-42",
  },
];

// Three depths: far flakes are small, faint and slow; near ones are big and fast.
const LAYERS = [
  { count: 26, size: 7, sizeRange: 4, opacity: 0.55, duration: 24, shapes: ["flake-simple"] },
  { count: 15, size: 14, sizeRange: 7, opacity: 0.75, duration: 16, shapes: ["flake-star"] },
  { count: 8, size: 28, sizeRange: 15, opacity: 0.95, duration: 10, shapes: ["flake-fern", "flake-plate"] },
];

// Computed from the index, not at random, so the server and browser match.
const FLAKES = LAYERS.flatMap((layer, l) =>
  Array.from({ length: layer.count }, (_, i) => {
    const duration = layer.duration + ((i * 5) % 7);
    return {
      shape: layer.shapes[i % layer.shapes.length],
      left: (i * 37 + l * 13 + 4) % 100,
      size: layer.size + ((i * 7) % layer.sizeRange),
      opacity: layer.opacity,
      duration,
      // Start partway down, scattered so the flakes don't line up in rows.
      delay: -Math.round((((i * i * 29 + i * 17 + l * 31) % 97) / 97) * duration * 10) / 10,
      spin: 14 + ((i * 11) % 13),
      reverse: i % 2 === 1,
    };
  })
);

export function Snow() {
  return (
    // Behind the text and photos, above the page and header (-z-20) backgrounds.
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg width="0" height="0" className="absolute">
        <defs>
          {SHAPES.map(({ id, width, arm }) => (
            <symbol key={id} id={id} viewBox="-50 -50 100 100">
              <g fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
                {[0, 60, 120, 180, 240, 300].map((angle) => (
                  <path key={angle} d={arm} transform={`rotate(${angle})`} />
                ))}
              </g>
            </symbol>
          ))}
        </defs>
      </svg>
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
          <svg
            width={f.size}
            height={f.size}
            style={{ animationDuration: `${f.spin}s`, animationDirection: f.reverse ? "reverse" : "normal" }}
          >
            <use href={`#${f.shape}`} />
          </svg>
        </span>
      ))}
    </div>
  );
}

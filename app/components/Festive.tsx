// Christmas snow over the whole site, shown from app/layout.tsx.

// Fixed values, so the server and browser render the same flakes.
const FLAKES = Array.from({ length: 48 }, (_, i) => ({
  left: (i * 37 + 5) % 100,
  size: 4 + ((i * 7) % 5),
  duration: 12 + ((i * 5) % 11),
  delay: -((i * 3.7) % 22),
}));

export function Snow() {
  return (
    // Above the page and its sticky dates (z-10), below the open photo (z-50).
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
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

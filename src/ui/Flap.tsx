/** Split-flap board text: each character is a tile, and a tile flips in whenever its character changes
    (the key includes the character, so React remounts it and the CSS animation replays). */
export function Flap({ text, className, label }: { text: string; className?: string; label?: string }) {
  return (
    <span className={`flap ${className ?? ""}`} role="img" aria-label={label ?? text}>
      {[...text].map((ch, i) => (
        <span
          key={`${i}${ch}`}
          className={ch === " " ? "fl sp" : "fl"}
          style={{ "--d": i } as React.CSSProperties}
          aria-hidden="true"
        >
          {ch === " " ? " " : ch}
        </span>
      ))}
    </span>
  );
}

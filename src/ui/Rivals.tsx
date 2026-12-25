/* The boss you face next: a two-second card before the match, and the ten steps on the result screen. */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { RIVALS, rivalFor } from "../engine/rivals";
import "./rivals.css";

const INK = "#23263f";
const eyes = (y = 30) => (
  <g fill={INK} stroke="none">
    <circle cx="26.5" cy={y} r="2.1" />
    <circle cx="37.5" cy={y} r="2.1" />
  </g>
);
const line = (d: string, w = 2) => <path d={d} fill="none" strokeWidth={w} />;

/** One per boss, same order as RIVALS. `back` is drawn behind the head. The head fills x 19-45, y 15-46. */
const FACES: { skin: string; back?: ReactNode; front: ReactNode }[] = [
  {
    skin: "#f2b98f",
    front: (
      <>
        {eyes(31)}
        {line("M26 39q6 5 12 0")}
        <circle cx="32" cy="35" r="3" fill="#e2806a" />
        <path d="M21 23l3-13q8-4 16 0l3 13z" fill="#fff8e6" />
        <path d="M13 26q19-9 38 0l-2 3q-17-6-34 0z" fill="#fff8e6" />
      </>
    ),
  },
  {
    skin: "#f6cfb0",
    back: <circle cx="32" cy="9" r="6.5" fill="#dcdfe8" />,
    front: (
      <>
        <path d="M17 32c-5-25 35-25 30 0-2-7-7-11-15-11s-13 4-15 11z" fill="#dcdfe8" />
        {eyes(31)}
        <circle cx="26" cy="31" r="5" fill="none" />
        <circle cx="38" cy="31" r="5" fill="none" />
        {line("M27 40q5 3 11-2")}
      </>
    ),
  },
  {
    skin: "#8a5636",
    back: <path d="M21 26L9 20l9-3-5-8 12 3 4-8 7 8 9-5-1 9 7 4-7 8z" fill={INK} />,
    front: (
      <>
        <path d="M19 26q13-7 26 0v-5q-13-8-26 0z" fill="#e2523a" />
        {eyes(31)}
        <path d="M25 37q8 2 14-1-2 7-8 7-5 0-6-6z" fill="#fff" strokeWidth="1.6" />
      </>
    ),
  },
  {
    skin: "#e8a57c",
    front: (
      <>
        <path d="M18 25V8h28v17z" fill="#b5432e" />
        {line("M18 14h28M18 19.5h28M27 8v6M37 8v6M32 14v5.5M23 14v5.5M41 14v5.5", 1.4)}
        {line("M22 28l8 1M42 28l-8 1", 2.8)}
        {eyes(32)}
        <path d="M32 36c-5-1-12 0-14 6 6 1 11 0 14-2 3 2 8 3 14 2-2-6-9-7-14-6z" fill="#5a2a22" />
      </>
    ),
  },
  {
    skin: "#d99a6c",
    front: (
      <>
        <path d="M18 31c0 24 28 24 28 0-2 5-6 5-14 5s-12 0-14-5z" fill="#e9e4d6" />
        {line("M28 41q4 2 8 0")}
        {eyes(30)}
        {line("M19 24l24 9", 1.6)}
        <circle cx="37.5" cy="29.5" r="4" fill={INK} />
        <path d="M14 21c1-13 35-13 36 0z" fill="#fff8e6" />
        <path d="M17 20h30l-3 5H20z" fill="#2f4b8f" />
        <circle cx="32" cy="16" r="2.6" fill="#ffd23f" strokeWidth="1.5" />
      </>
    ),
  },
  {
    skin: "#e6ecf7",
    back: <path d="M32 6C14 6 14 26 13 50l6-4 3 7 5-5h10l5 5 3-7 6 4C50 26 50 6 32 6z" fill="#fff" />,
    front: (
      <>
        <path d="M18 31q2-12 17-16 8 3 11 16 3-22-14-23-16 1-14 23z" fill="#fff" />
        {line("M22 25l8 3M42 25l-8 3", 2.4)}
        {eyes(31)}
        <path d="M27 40q5-3 10 0-5 3-10 0z" fill="#4a7fb5" strokeWidth="1.5" />
      </>
    ),
  },
  {
    skin: "#c98d62",
    back: <path d="M20 20c-9-4-14 4-10 8-5 5 1 12 9 9h26c8 3 14-4 9-9 4-4-1-12-10-8z" fill="#dcdfe8" />,
    front: (
      <>
        {eyes(30)}
        <path d="M20 26h10v8H20zM34 26h10v8H34z" fill="none" />
        {line("M30 29h4M23 22q4-3 7-1M41 22q-4-3-7-1")}
        <path d="M28 41h8l-4 9z" fill="#dcdfe8" />
      </>
    ),
  },
  {
    skin: "#f2c39c",
    back: (
      <path
        d="M20 24c-9 2-9 9-7 13-4 5-2 10 1 13l3 5 4-6c2-4 1-8-1-11zM44 24c9 2 9 9 7 13 4 5 2 10-1 13l-3 5-4-6c-2-4-1-8 1-11z"
        fill="#e0a030"
      />
    ),
    front: (
      <>
        <path d="M18 29c-1-21 29-21 28 0-3-6-7-8-14-11-7 3-11 5-14 11z" fill="#e0a030" />
        {line("M22 27l8 2M42 27l-8 2", 2.6)}
        {eyes(32)}
        <path d="M26 38h12v4H26z" fill="#fff" strokeWidth="1.6" />
        {line("M30 38v4M34 38v4", 1.2)}
        <path d="M39 34l5 2-1 3-5-2z" fill="#fff8e6" strokeWidth="1.3" />
      </>
    ),
  },
  {
    skin: "#dfe3d6",
    back: <path d="M10 53l1-24 14 17h14l14-17 1 24z" fill="#c21f3a" />,
    front: (
      <>
        <path d="M18 31C15 5 49 5 46 31c-1-6-3-9-6-11l-8 7-8-7c-3 2-5 5-6 11z" fill={INK} />
        {eyes(32)}
        {line("M25 39h14")}
        <path d="M27 39l1.5 4 1.5-4zM34 39l1.5 4 1.5-4z" fill="#fff" strokeWidth="1.2" />
      </>
    ),
  },
  {
    skin: "#a86f48",
    front: (
      <>
        <path d="M21 20V6.5h22V20z" fill="#1b1b1f" />
        <path d="M21 15h22v5H21z" fill="#d9a521" />
        <path d="M12 20h40v4H12z" fill="#1b1b1f" />
        <path d="M20 28h24l-2 7h-7l-3-5-3 5h-7z" fill="#1b1b1f" />
        <path d="M25 39h14q-2 5-7 5t-7-5z" fill="#fff" strokeWidth="1.6" />
        <path d="M34 39h3v3.5h-3z" fill="#ffd23f" strokeWidth="1" />
      </>
    ),
  },
];

function Face({ step }: { step: number }) {
  const { skin, back, front } = FACES[step],
    [shirt, shorts] = RIVALS[step].kit;
  return (
    <svg className="rv-face" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="30.5" className="rv-disc" />
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        {back}
        <path d="M11 54c4-6 11-7 21-7s17 1 21 7a30.5 30.5 0 0 1-42 0z" fill={shirt} />
        <path d="M25 44v4q7 7 14 0v-4z" fill={skin} />
        <path d="M24 47q8 10 16 0" fill="none" stroke={shorts} strokeWidth="2.5" />
        <path d="M19 27c0-16 26-16 26 0v6c0 17-26 17-26 0z" fill={skin} />
        {front}
      </g>
      <circle cx="32" cy="32" r="30.5" fill="none" stroke={INK} strokeWidth="3" />
    </svg>
  );
}
const paint = (step: number) => ({ "--a": RIVALS[step].kit[0], "--b": RIVALS[step].kit[1] }) as CSSProperties;

/** Covers its parent for two seconds, then goes; a tap sends it off early. */
export function RivalIntro({ streak, ground, onGone }: { streak: number; ground: string; onGone?: () => void }) {
  const [on, setOn] = useState(true),
    r = rivalFor(streak),
    step = streak % RIVALS.length,
    round = Math.floor(streak / RIVALS.length) + 1;
  useEffect(() => {
    const t = setTimeout(() => setOn(false), 2000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!on) onGone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  if (!on) return null;
  return (
    <div className="rv-intro" style={paint(step)} role="status" onClick={() => setOn(false)}>
      <Face step={step} />
      <div className="rv-say">
        <span className="rv-step">
          {round > 1 && `Round ${round} · `}Rival {step + 1} of {RIVALS.length}
        </span>
        <h2>{r.name}</h2>
        <p>“{r.taunt}”</p>
        <span className="rv-tags">
          <b>{ground}</b>
          <b>{r.style}</b>
          <b>
            Loves <i>{r.power}</i>
          </b>
        </span>
      </div>
    </div>
  );
}

/** Beaten ones are ticked, the next one stands out, the rest stay in the dark. */
export function Ladder({ streak }: { streak: number }) {
  const next = streak % RIVALS.length,
    round = Math.floor(streak / RIVALS.length) + 1,
    r = rivalFor(streak);
  return (
    <section className="rv-ladder" aria-label="Rival ladder">
      <ol>
        {RIVALS.map((x, i) => (
          <li
            key={x.name}
            className={i < next ? "beaten" : i === next ? "next" : "dark"}
            style={{ ...paint(i), "--i": i } as CSSProperties}
            aria-current={i === next ? "step" : undefined}
            aria-label={i < next ? `${x.name}, beaten` : i === next ? `${x.name}, next` : `Rival ${i + 1}`}
          >
            <Face step={i} />
            <b>{i < next ? "✓" : i + 1}</b>
          </li>
        ))}
      </ol>
      <p>
        <span>{round > 1 ? `Round ${round}${next ? "" : ": all ten want revenge"}` : "Next up"}</span>
        <b>{r.name}</b>“{r.taunt}”
      </p>
    </section>
  );
}

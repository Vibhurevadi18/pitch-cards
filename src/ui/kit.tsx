import { useEffect, useRef } from "react";
import { create } from "zustand";
import { AnimatePresence, motion } from "motion/react";
import { ATTR_LABEL, OUTFIELD, GK_KEYS, type AttrKey } from "../engine/ratings";
import { ARCHETYPES } from "../engine/ratings";
import { TIER_INFO, type Card } from "../engine/catalog";
import { CardView } from "./CardView";
import { useGame } from "../store";

/** Bring a screen to the top when it opens and whenever `when` changes: the page keeps the last screen's scroll. */
export function useScrollTo<T extends HTMLElement>(when: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "start" });
  }, [when]);
  return ref;
}

/** autoFocus without the scroll: Safari drags the page down to an autofocused button after useScrollTo has run. */
export const focusStill = (b: HTMLElement | null) => b?.focus({ preventScroll: true });

/* toasts */
const useToasts = create<{ list: { id: number; msg: string }[] }>(() => ({ list: [] }));
let tid = 0;
export function toast(msg: string) {
  const id = ++tid;
  useToasts.setState((s) => ({ list: [...s.list, { id, msg }] }));
  setTimeout(() => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) })), 2800);
}
export function Toasts() {
  const list = useToasts((s) => s.list);
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div
            key={t.id}
            className="toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
          >
            {t.msg}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* sound: tiny Web Audio synth, no files */
let ac: AudioContext | null = null;
export function sfx(
  kind: "tap" | "flip" | "win" | "lose" | "goal" | "walkout" | "coin" | "bid" | "beat" | "boom" | "whistle" | "crowd",
) {
  if (!useGame.getState().sound || typeof AudioContext === "undefined") return;
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") ac.resume();
  } catch {
    return;
  }
  const t = ac.currentTime;
  const tone = (f: number, d: number, type: OscillatorType, g: number, at = 0, slide = 0) => {
    const o = ac!.createOscillator(),
      e = ac!.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t + at);
    if (slide) o.frequency.exponentialRampToValueAtTime(f + slide, t + at + d);
    e.gain.setValueAtTime(0, t + at);
    e.gain.linearRampToValueAtTime(g, t + at + 0.01);
    e.gain.exponentialRampToValueAtTime(0.001, t + at + d);
    o.connect(e).connect(ac!.destination);
    o.start(t + at);
    o.stop(t + at + d + 0.05);
  };
  if (kind === "tap") tone(520, 0.05, "triangle", 0.05);
  if (kind === "flip") tone(300, 0.16, "triangle", 0.08, 0, 500);
  if (kind === "coin") {
    tone(988, 0.08, "square", 0.04);
    tone(1319, 0.2, "square", 0.04, 0.07);
  }
  if (kind === "win") [523, 659, 784].forEach((f, i) => tone(f, 0.22, "square", 0.05, i * 0.08));
  if (kind === "lose") tone(220, 0.35, "sawtooth", 0.05, 0, -90);
  if (kind === "goal") {
    [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, "square", 0.05, i * 0.07));
    tone(80, 0.6, "sine", 0.2);
  }
  if (kind === "bid") {
    tone(140, 0.12, "square", 0.07, 0, -60);
    tone(880, 0.06, "triangle", 0.05, 0.01, 440);
  }
  if (kind === "beat") {
    tone(62, 0.14, "sine", 0.35);
    tone(55, 0.16, "sine", 0.28, 0.18);
  }
  if (kind === "boom") {
    tone(70, 0.9, "sine", 0.4, 0, -40);
    tone(1400, 0.5, "triangle", 0.03, 0.05, -900);
  }
  if (kind === "whistle")
    [0, 0.28].forEach((at) => {
      tone(2900, 0.22, "sine", 0.05, at, 120);
      tone(3050, 0.22, "sine", 0.03, at);
    });
  if (kind === "crowd") {
    // stadium roar: band-passed noise that swells and fades
    const n = ac.sampleRate * 2.4,
      buf = ac.createBuffer(1, n, ac.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    src.buffer = buf;
    f.type = "bandpass";
    f.frequency.value = 900;
    f.Q.value = 0.6;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.3);
    src.connect(f).connect(g).connect(ac.destination);
    src.start(t);
    src.stop(t + 2.4);
  }
  if (kind === "walkout") {
    tone(110, 1.4, "sawtooth", 0.06, 0, 330);
    [659, 880, 1175].forEach((f, i) => tone(f, 0.6, "sine", 0.05, 0.9 + i * 0.12));
  }
}

/* "are you sure?" in the game's own style. A native <dialog>: it traps focus and closes on Escape by itself. */
interface Ask {
  title: string;
  text: string;
  yes: string;
  no: string;
  coins?: number;
  cards?: Card[];
  onYes: () => void;
}
const useAsk = create<{ q: Ask | null }>(() => ({ q: null }));
export const ask = (q: Ask) => {
  sfx("tap");
  useAsk.setState({ q });
};
export function AskModal() {
  const q = useAsk((s) => s.q),
    ref = useRef<HTMLDialogElement>(null),
    close = () => useAsk.setState({ q: null });
  useEffect(() => {
    if (q) ref.current?.showModal();
  }, [q]);
  if (!q) return null;
  return (
    <dialog
      ref={ref}
      className="ask"
      aria-labelledby="ask-t"
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="askbox">
        {!!q.cards?.length && (
          <div className="askfan" aria-hidden="true">
            {q.cards.slice(0, 5).map((c, i, a) => (
              <span key={c.id + i} style={{ "--r": `${(i - (a.length - 1) / 2) * 9}deg` } as React.CSSProperties}>
                <CardView card={c} size="sm" tilt={false} />
              </span>
            ))}
          </div>
        )}
        <h2 id="ask-t">{q.title}</h2>
        <p className="muted">{q.text}</p>
        {q.coins !== undefined && (
          <p className="askcoins num">
            +<Coin /> {q.coins.toLocaleString()}
          </p>
        )}
        <div className="row center wrap">
          <button className="btn big" autoFocus onClick={close}>
            {q.no}
          </button>
          <button
            className="btn go big"
            onClick={() => {
              close();
              q.onYes();
            }}
          >
            {q.yes}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/* player detail */
const useDetail = create<{ card: Card | null; uid?: string }>(() => ({ card: null }));
export const openDetail = (card: Card, uid?: string) => useDetail.setState({ card, uid });
const color = (v: number) =>
  v >= 85 ? "#b6f24a" : v >= 75 ? "#5ee08c" : v >= 65 ? "#ffcf4a" : v >= 50 ? "#ff9f43" : "#ff5f6d";
export function DetailModal() {
  const { card, uid } = useDetail();
  const sell = useGame((s) => s.sell);
  if (!card) return null;
  const keys: AttrKey[] =
    card.positions[0] === "GK"
      ? [
          ...GK_KEYS,
          "reactions",
          "composure",
          "acceleration",
          "sprintSpeed",
          "shortPassing",
          "longPassing",
          "jumping",
          "strength",
        ]
      : [...OUTFIELD];
  const close = () => useDetail.setState({ card: null });
  return (
    <div
      className="modal"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label={card.name}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <div className="panel" onClick={(e) => e.stopPropagation()}>
        <div className="detail">
          <CardView card={card} size="lg" />
          <div style={{ display: "grid", gap: 12 }}>
            <div className="sidehead">
              <div>
                <h2>{card.name}</h2>
                <span className="muted">
                  {card.positions.join(" / ")} · {card.club} · {card.league} · {card.nation}
                </span>
              </div>
              <button className="btn" onClick={close} autoFocus>
                Close
              </button>
            </div>
            <div className="row">
              <span className="pill">
                Type <b>{ARCHETYPES[card.arch]?.label}</b>
              </span>
              <span className="pill">
                Tier <b>{TIER_INFO[card.tier].label}</b>
              </span>
              <span className="pill">
                Age <b>{card.age}</b>
              </span>
              <span className="pill">
                Foot <b>{card.foot === "L" ? "Left" : "Right"}</b>
              </span>
              <span className="pill">
                Weak foot <b>{card.wf}★</b>
              </span>
              <span className="pill">
                Skills <b>{card.sm}★</b>
              </span>
              <span className="pill">
                Height <b>{card.height}</b>
              </span>
              <span className="pill">
                Value <b>{card.price.toLocaleString()}</b>
              </span>
            </div>
            <div className="row">
              {card.stylesPlus.map((s) => (
                <span key={s} className="tag new">
                  {s}+
                </span>
              ))}
              {card.styles.map((s) => (
                <span key={s} className="tag">
                  {s}
                </span>
              ))}
            </div>
            <div className="attrs">
              {keys.map((k) => (
                <div className="attr" key={k} style={{ "--c": color(card.attrs[k]) } as React.CSSProperties}>
                  <span>{ATTR_LABEL[k]}</span>
                  <div className="bar">
                    <i style={{ width: `${card.attrs[k]}%` }} />
                  </div>
                  <b>{card.attrs[k]}</b>
                </div>
              ))}
            </div>
            {uid && (
              <div>
                <button
                  className="btn danger"
                  onClick={() => {
                    const c = sell([uid]);
                    toast(`Sold for ${c.toLocaleString()} coins`);
                    sfx("coin");
                    close();
                  }}
                >
                  Quick sell for {Math.round(card.price * 0.35).toLocaleString()}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export const Coin = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="9" fill="#ffcf4a" />
    <circle cx="10" cy="10" r="6" fill="none" stroke="#b8860b" strokeWidth="2" />
  </svg>
);

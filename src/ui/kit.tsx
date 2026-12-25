import { useEffect, useRef } from "react";
import { create } from "zustand";
import { AnimatePresence, motion } from "motion/react";
import { ATTR_LABEL, OUTFIELD, GK_KEYS, type AttrKey } from "../engine/ratings";
import { ARCHETYPES } from "../engine/ratings";
import { TIER_INFO, type Card } from "../engine/catalog";
import { CardView } from "./CardView";
import { sellValue, useGame } from "../store";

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

/* sound: tiny Web Audio synth, no files. Everything is a sine or filtered noise behind one low-pass: soft and low. */
let ac: AudioContext | null = null;
let out: GainNode;
const busy: Record<string, number> = {};
/** The one audio context and its soft master; nothing while muted. */
export function audio() {
  if (!useGame.getState().sound || typeof AudioContext === "undefined") return;
  try {
    if (!ac) {
      ac = new AudioContext();
      const lp = ac.createBiquadFilter();
      lp.frequency.value = 1100;
      out = ac.createGain();
      out.gain.value = 0.5; // master volume
      out.connect(lp).connect(ac.destination);
    }
    if (ac.state === "suspended") ac.resume().catch(() => {});
    return { ac, out };
  } catch {
    return;
  }
}
export function sfx(
  kind: "tap" | "flip" | "win" | "lose" | "goal" | "walkout" | "coin" | "bid" | "beat" | "boom" | "whistle" | "crowd",
) {
  if (!audio() || !ac) return;
  const t = ac.currentTime;
  if (t < (busy[kind] ?? 0)) return; // a sound never overlaps itself
  busy[kind] = t + 0.12;
  const play = (
    src: AudioScheduledSourceNode,
    d: number,
    g: number,
    at: number,
    attack: number,
    from: AudioNode = src,
  ) => {
    const e = ac!.createGain();
    e.gain.setValueAtTime(0, t + at);
    e.gain.linearRampToValueAtTime(g, t + at + attack);
    e.gain.exponentialRampToValueAtTime(0.0001, t + at + d);
    from.connect(e).connect(out);
    src.start(t + at);
    src.stop(t + at + d);
    busy[kind] = Math.max(busy[kind], t + at + d);
  };
  const tone = (f: number, to: number, d: number, g: number, at = 0, attack = 0.012) => {
    const o = ac!.createOscillator();
    // 1.7x: phone speakers barely play anything under 300 Hz
    o.frequency.setValueAtTime(f * 1.7, t + at);
    o.frequency.exponentialRampToValueAtTime(to * 1.7, t + at + d);
    play(o, d, g, at, attack);
  };
  const noise = (d: number, g: number, at = 0, attack = d / 3) => {
    const buf = ac!.createBuffer(1, ac!.sampleRate * d, ac!.sampleRate),
      src = ac!.createBufferSource(),
      lp = ac!.createBiquadFilter();
    buf.getChannelData(0).forEach((_, i, a) => {
      a[i] = Math.random() * 2 - 1;
    });
    src.buffer = buf;
    lp.frequency.value = 600;
    src.connect(lp);
    play(src, d, g, at, attack, lp);
  };
  if (kind === "tap") tone(230, 170, 0.05, 0.03);
  if (kind === "flip") noise(0.14, 0.14);
  if (kind === "coin") {
    tone(210, 170, 0.08, 0.06);
    tone(260, 210, 0.1, 0.05, 0.08);
  }
  if (kind === "bid") tone(190, 130, 0.08, 0.08);
  if (kind === "beat") tone(150, 110, 0.09, 0.08);
  if (kind === "lose") tone(170, 110, 0.35, 0.05, 0, 0.04);
  if (kind === "win") [196, 247, 294].forEach((f, i) => tone(f, f, 0.8, 0.05, i * 0.09, 0.12));
  if (kind === "goal") {
    tone(120, 60, 0.4, 0.16);
    [196, 247, 294].forEach((f) => tone(f, f, 1.1, 0.05, 0.05, 0.2));
  }
  if (kind === "boom") {
    tone(110, 50, 0.4, 0.18);
    noise(0.45, 0.12, 0, 0.03);
  }
  if (kind === "whistle") noise(0.35, 0.16);
  if (kind === "crowd") noise(2.2, 0.2, 0, 0.5);
  if (kind === "walkout") [110, 165, 220].forEach((f) => tone(f, f * 1.12, 1.4, 0.04, 0, 0.5));
}

/** Not autoFocus: that moves the focus before the dialog opens, and the browser then forgets where to put it back. */
export const openModal = (d: HTMLDialogElement | null) => {
  d?.showModal();
  d?.querySelector<HTMLElement>(".row .btn, .sidehead .btn")?.focus({ preventScroll: true });
};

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
    close = () => {
      ref.current?.close();
      useAsk.setState({ q: null });
    };
  useEffect(() => {
    if (q) openModal(ref.current);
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
          <button className="btn big" onClick={close}>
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
export const closeDetail = () => useDetail.setState({ card: null });
const color = (v: number) =>
  v >= 85 ? "#b6f24a" : v >= 75 ? "#5ee08c" : v >= 65 ? "#ffcf4a" : v >= 50 ? "#ff9f43" : "#ff5f6d";
export function DetailModal() {
  const { card, uid } = useDetail();
  const sell = useGame((s) => s.sell),
    ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (card) openModal(ref.current);
  }, [card]);
  const close = () => ref.current?.close(); // the browser hands focus back to the card you came from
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
  return (
    <dialog ref={ref} className="modal" onClick={close} aria-label={card.name} onClose={closeDetail}>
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
              <button className="btn" onClick={close}>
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
                  onClick={() =>
                    ask({
                      title: `Sell ${card.short}?`,
                      text: "He leaves your collection for good.",
                      yes: "Sell",
                      no: "Keep him",
                      cards: [card],
                      coins: sellValue([card]),
                      onYes: () => {
                        toast(`Sold for ${sell([uid]).toLocaleString()} coins`);
                        sfx("coin");
                        closeDetail();
                      },
                    })
                  }
                >
                  Quick sell for {sellValue([card]).toLocaleString()}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}

export const Coin = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="9" fill="#ffcf4a" />
    <circle cx="10" cy="10" r="6" fill="none" stroke="#b8860b" strokeWidth="2" />
  </svg>
);

/* Auction Draft: two players, same device or online. Players come up one at a time, you
   bid against each other (live, or sealed bids). When both XIs are full the stronger one wins. */
import { rivalFor } from "../engine/rivals";
import { Ladder } from "../ui/Rivals";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { getCard, type Card } from "../engine/catalog";
import { FORMATIONS } from "../engine/squad";
import {
  BUDGETS,
  FIRST,
  INCS,
  NOM_WINDOW,
  RESETS,
  SEAL_WINDOW,
  STAR_REVEAL,
  aiMove,
  amountFor,
  auctionReducer,
  canBid,
  canBidAmount,
  canSeal,
  minNext,
  canUse,
  eligible,
  maxBid,
  newAuction,
  opening,
  recentAfter,
  squadOf,
  type AAction,
  type AState,
  type AuctionSetup,
  type Bidder,
  type Buy,
  validAction,
  validAuction,
} from "../engine/auction";
import { bandOf } from "../engine/draft";
import { CardView, cutUrl, Crest, Flag } from "../ui/CardView";
import { Pyro } from "../ui/Pyro";
import { Confetti, glowOf } from "../ui/PackOpening";
import { ask, Coin, focusStill, openDetail, sfx, toast } from "../ui/kit";
import { useDriver } from "../ui/useDriver";
import { FullTime, Highlights } from "../ui/Highlights";
import { PlayMatch } from "../ui/PlayMatch";
import { LuckyDraw } from "../ui/LuckyDraw";
import { preloadRoom, useRoom } from "../net/room";
import { useGame } from "../store";

const KEYS = [
  { bid: ["a", "s", "d"], pass: "f" },
  { bid: ["j", "k", "l"], pass: ";" },
] as const;
const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : String(n));
const card = (id: string) => getCard(id)!;
const avgOf = (cs: ({ overall: number } | undefined)[]) => {
  const o = cs.filter(Boolean).map((c) => c!.overall);
  return o.length ? Math.round(o.reduce((a, b) => a + b, 0) / o.length) : "–";
};
/** With no name set you are "You": "You sign", "Your XI", not "You signs", "You's XI". */
const does = (n: string, you: string, they: string) => `${n} ${n === "You" ? you : they}`;
const whose = (n: string, start = false) => (n !== "You" ? `${n}'s` : start ? "Your" : "your");
const SETUP_KEY = "pitch-cards-auction-setup",
  RECENT_KEY = "deadline-day-recent";
const loadRecent = (): string[] => {
  try {
    const r = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(r) ? r.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const defaultSetup = (): AuctionSetup => {
  try {
    const s = JSON.parse(localStorage.getItem(SETUP_KEY) ?? "");
    if (s?.formation && s?.bidding) return RESETS.some((x) => x.ms === s.reset) ? s : { ...s, reset: 8000 };
  } catch {
    /* none */
  }
  return {
    names: ["Player 1", "Player 2"],
    budget: 30000,
    formation: "4-3-3",
    bidding: "live",
    nominate: "random",
    reset: 8000,
  };
};

type Mode =
  | { kind: "solo"; setup: AuctionSetup; auto?: boolean }
  | { kind: "lucky"; name: string }
  | { kind: "local"; setup: AuctionSetup }
  | { kind: "host"; setup: AuctionSetup }
  | { kind: "guest"; code: string; name: string };
type Msg = { t: "hello"; name: string } | { t: "state"; s: AState; n: number } | { t: "act"; a: AAction };

export default function Auction() {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    scrollTo({ top: 0 });
  }, [mode]); // a focused button lower down must not scroll phones past the top
  if (!mode) return <Lobby onGo={setMode} />;
  const leave = () => setMode(null);
  if (mode.kind === "lucky") return <LuckyDraw name={mode.name} onLeave={leave} />;
  if (mode.kind === "solo") return <SoloGame setup={mode.setup} auto={mode.auto} onLeave={leave} />;
  if (mode.kind === "local") return <LocalGame setup={mode.setup} onLeave={leave} />;
  if (mode.kind === "host") return <HostGame setup={mode.setup} onLeave={leave} />;
  return <GuestGame code={mode.code} name={mode.name} onLeave={leave} />;
}

/* ── lobby ── */
function Lobby({ onGo }: { onGo: (m: Mode) => void }) {
  const profile = useGame((g) => g.profile);
  const [s, setS] = useState<AuctionSetup>(() => {
    const d = defaultSetup();
    return profile?.name ? { ...d, names: [profile.name, d.names[1]] } : d;
  });
  const [code, setCode] = useState("");
  useEffect(() => {
    if (profile?.name) setS((p) => ({ ...p, names: [profile.name, p.names[1]] }));
  }, [profile?.name]);
  const myName = (fallback: string) =>
    s.names[0].trim() && s.names[0].trim() !== "Player 1" ? s.names[0].trim() : profile?.name || fallback;
  // opened from an invite link (#join=CODE): go straight into the friend's room
  useEffect(() => {
    const m = location.hash.match(/^#join=([A-Z0-9]{4})$/i);
    if (location.hash === "#lucky") {
      // the Lucky draw button on Home
      history.replaceState(history.state, "", location.pathname);
      return onGo({ kind: "lucky", name: myName("You") });
    }
    if (!m) return;
    history.replaceState(history.state, "", location.pathname);
    onGo({ kind: "guest", code: m[1].toUpperCase(), name: myName("Player 2") });
  }, []);
  // fetch the online code while you read the lobby, so a room opens the moment you tap
  useEffect(() => preloadRoom(), []);
  const up = (p: Partial<AuctionSetup>) => setS({ ...s, ...p });
  const clean = (): AuctionSetup => {
    const n = { ...s, names: [s.names[0].trim() || "Player 1", s.names[1].trim() || "Player 2"] as [string, string] };
    localStorage.setItem(SETUP_KEY, JSON.stringify(n));
    return { ...n, recent: loadRecent() };
  };
  const solo = (auto = false) =>
    onGo({
      kind: "solo",
      auto,
      setup: {
        ...clean(),
        names: [myName("You"), rivalFor(useGame.getState().aucStreak).name],
        ai: [false, true],
      },
    });
  const summary = `${k(s.budget)} · ${s.formation} · ${s.bidding === "live" ? "Live" : "Sealed"} · ${s.nominate === "random" ? "Random lots" : "Nominate"}${s.bidding === "live" ? ` · ${RESETS.find((r) => r.ms === s.reset)?.label ?? ""}` : ""}`;
  return (
    <div className="hero">
      <section className="herocopy">
        <span className="onair big">Transfer window open</span>
        <h1>
          Outbid them.
          <br />
          <span>Build the best{"\u00a0"}XI.</span>
        </h1>
        <p className="lead">
          Players go under the hammer one at a time: prime Messi, CR7, Maradona and 500 more. Every bid resets the
          clock. Fill 11 slots before the money runs out, then take them into the match.
        </p>
        <div className="heroctas">
          <button className="btn go big pulse" onClick={() => solo()} autoFocus>
            Play vs AI
          </button>
          <button className="btn big" onClick={() => solo(true)}>
            ⚡ Auto bid
          </button>
          <button className="btn big lk-in" onClick={() => onGo({ kind: "lucky", name: myName("You") })}>
            🎰 Lucky draw
            <small>Straight to the match</small>
          </button>
          <button className="btn big hot" onClick={() => onGo({ kind: "host", setup: clean() })}>
            Challenge a friend
          </button>
        </div>
        <div className="herojoin">
          <span>Got a code?</span>
          <input
            className="codein"
            placeholder="CODE"
            aria-label="Room code"
            maxLength={4}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            onKeyDown={(e) =>
              e.key === "Enter" && code.length === 4 && onGo({ kind: "guest", code, name: myName("Player 2") })
            }
          />
          <button
            className="btn go"
            disabled={code.length !== 4}
            onClick={() => onGo({ kind: "guest", code, name: myName("Player 2") })}
          >
            Join
          </button>
          <button className="btn ghost" onClick={() => onGo({ kind: "local", setup: clean() })}>
            2 players, 1 device
          </button>
        </div>
        <details className="settings">
          <summary>
            <b>Match settings</b>
            <span>{summary}</span>
          </summary>
          <div className="setgrid">
            <b>Budget</b>
            <div className="row">
              {BUDGETS.map((b) => (
                <button key={b} className="chip" aria-pressed={s.budget === b} onClick={() => up({ budget: b })}>
                  {k(b)}
                </button>
              ))}
            </div>
            <b>Formation</b>
            <div className="row">
              {Object.keys(FORMATIONS).map((f) => (
                <button key={f} className="chip" aria-pressed={s.formation === f} onClick={() => up({ formation: f })}>
                  {f}
                </button>
              ))}
            </div>
            <b>Bidding</b>
            <div className="row">
              <button className="chip" aria-pressed={s.bidding === "live"} onClick={() => up({ bidding: "live" })}>
                Live auction
              </button>
              <button className="chip" aria-pressed={s.bidding === "sealed"} onClick={() => up({ bidding: "sealed" })}>
                Sealed bids
              </button>
            </div>
            <b>Lots</b>
            <div className="row">
              <button
                className="chip"
                aria-pressed={s.nominate === "random"}
                onClick={() => up({ nominate: "random" })}
              >
                Random
              </button>
              <button className="chip" aria-pressed={s.nominate === "turns"} onClick={() => up({ nominate: "turns" })}>
                Take turns nominating
              </button>
            </div>
            {s.bidding === "live" && (
              <>
                <b>Clock</b>
                <div className="row">
                  {RESETS.map((r) => (
                    <button
                      key={r.ms}
                      className="chip"
                      aria-pressed={s.reset === r.ms}
                      onClick={() => up({ reset: r.ms })}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </>
            )}
            <b>Names</b>
            <div className="row">
              {[0, 1].map((i) => (
                <label key={i} className={`aucname p${i}`}>
                  <span>{i === 0 ? "You" : "Player 2 (same device)"}</span>
                  <input
                    value={s.names[i]}
                    maxLength={14}
                    onChange={(e) => {
                      const n = [...s.names] as [string, string];
                      n[i] = e.target.value;
                      up({ names: n });
                    }}
                  />
                  <small>
                    Keys: {KEYS[i].bid.map((x) => x.toUpperCase()).join(" ")} bid · {KEYS[i].pass.toUpperCase()} pass
                  </small>
                </label>
              ))}
            </div>
          </div>
          <p className="muted small">
            {s.bidding === "live"
              ? "Live: bid up in steps, every bid resets the clock. Going once, going twice, sold."
              : "Sealed: both secretly lock in one bid. Highest wins and pays what they bid. Bluff or overpay."}{" "}
            {s.nominate === "turns"
              ? "You take turns choosing who goes up: nominate players your rival needs to drain their budget."
              : ""}
          </p>
        </details>
        <ul className="herohow">
          <li>Every bid resets the clock</li>
          <li>Same club, league or nation adds chemistry</li>
          <li>Out of money? A lucky dip fills your XI</li>
        </ul>
      </section>
      <Showcase />
    </div>
  );
}

// the first eight with real player art make the ring
const SHOW = [
  "cristiano-ronaldo-goat",
  "jude-bellingham",
  "lionel-messi-goat",
  "neymar-goat",
  "erling-haaland",
  "diego-maradona-goat",
  "kylian-mbappe",
  "harry-kane-prime",
  "lamine-yamal",
  "vinicius-junior-prime",
  "mohamed-salah",
];
/** 3D stage: the best cards orbit over a stadium floor; the whole scene leans toward the pointer. */
function Showcase() {
  const ref = useRef<HTMLDivElement>(null);
  const cards = useMemo(
    () =>
      (SHOW.map(getCard).filter(Boolean) as Card[])
        .filter(cutUrl)
        .slice(0, matchMedia("(max-width: 900px)").matches ? 6 : 8),
    [],
  ); // only cards with real player art; fewer on phones
  // Safari skips lazy pictures on moving 3D cards, which left empty cards in the ring
  useEffect(() => {
    ref.current?.querySelectorAll("img").forEach((i) => {
      i.loading = "eager";
    });
  }, []);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--px", String((e.clientX - r.left) / r.width - 0.5));
    el.style.setProperty("--py", String((e.clientY - r.top) / r.height - 0.5));
  };
  return (
    <div
      className="stage3d"
      ref={ref}
      onPointerMove={move}
      onPointerLeave={() => {
        ref.current?.style.setProperty("--px", "0");
        ref.current?.style.setProperty("--py", "0");
      }}
      aria-hidden="true"
    >
      <div className="tilt3d">
        <i className="floor3d" />
        <div className="orbit" style={{ "--n": cards.length } as React.CSSProperties}>
          {cards.map((c, i) => (
            <div key={c.id} className="slot" style={{ "--i": i } as React.CSSProperties}>
              <CardView card={c} size="md" tilt={false} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── the four ways to run a game ── */
const TICK = 100; // ms: the clock bar glides between ticks, so phones redraw half as often as at 50
const AUTO_SPEED = 20;
const AI_REACT = 0.12; // chance per tick that the AI acts: about 0.8s reaction time

function SoloGame({ setup, auto = false, onLeave }: { setup: AuctionSetup; auto?: boolean; onLeave: () => void }) {
  // auto bid: both sides are the AI, so the clock runs AUTO_SPEED times faster and you are at the match in seconds
  const fast = useRef(auto),
    skew = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (fast.current) skew.current += TICK * (AUTO_SPEED - 1);
    }, TICK);
    return () => clearInterval(id);
  }, []);
  const [st, dispatch] = useDriver(
    () => newAuction(setup, Date.now()),
    (s: AState, a: AAction, real) => {
      const now = real + skew.current;
      let n = auctionReducer(s, forceSide(a, 0), now);
      if (a.type !== "tick") return n;
      for (const side of fast.current ? ([0, 1] as const) : ([1] as const))
        if (Math.random() < (fast.current ? 0.6 : AI_REACT)) {
          const m = aiMove(n, side);
          if (m) n = auctionReducer(n, m, now);
        }
      return n;
    },
    { type: "tick" } as AAction,
    TICK,
  );
  return (
    <AuctionView
      st={st}
      me={[0]}
      send={dispatch}
      onLeave={onLeave}
      startAuto={auto}
      onAuto={(on) => {
        fast.current = on;
      }}
    />
  );
}
function LocalGame({ setup, onLeave }: { setup: AuctionSetup; onLeave: () => void }) {
  const [st, dispatch] = useDriver(
    () => newAuction(setup, Date.now()),
    auctionReducer,
    { type: "tick" } as AAction,
    TICK,
  );
  return <AuctionView st={st} me={[0, 1]} send={dispatch} onLeave={onLeave} local />;
}

const forceSide = (a: AAction, side: 0 | 1): AAction => {
  if ("side" in a) return { ...a, side } as AAction;
  return a;
};

function HostGame({ setup, onLeave }: { setup: AuctionSetup; onLeave: () => void }) {
  const [st, dispatch, replace] = useDriver<AState | null, AAction>(
    () => null,
    (s, a, now) => (s ? auctionReducer(s, a, now) : s),
    { type: "tick" },
    TICK,
  );
  const stRef = useRef(st);
  stRef.current = st;
  const room = useRoom<Msg>("host", "", (m) => {
    if (m.t === "hello" && !stRef.current)
      replace(newAuction({ ...setup, names: [setup.names[0], String(m.name).slice(0, 14) || "Guest"] }, Date.now()));
    if (m.t === "act" && validAction(m.a)) dispatch(forceSide(m.a, 1));
  });
  // Send only real changes (plus a 2s heartbeat): the clock is just `now` moving, which the guest runs itself.
  // This cuts traffic from ~20 messages a second to one per bid or lot, so rooms stay fast on any network.
  const sent = useRef({ key: "", at: 0, n: 0 });
  useEffect(() => {
    if (!st || room.status !== "connected") return;
    const s = { ...st, setup: { ...st.setup, recent: undefined } }; // the guest never needs our history
    const key = JSON.stringify({ ...s, now: 0 }),
      t = Date.now(),
      p = sent.current;
    if (key === p.key && t - p.at < 2000) return;
    sent.current = { key, at: t, n: p.n + 1 };
    room.send({ t: "state", s, n: p.n + 1 });
  });
  const [copied, setCopied] = useState(false);
  if (!st)
    return (
      <section className="stagebox panel waitroom">
        <span className="eyebrow">Online room</span>
        {room.status === "error" ? (
          <>
            <h2>Couldn't open a room</h2>
            <p className="muted">{room.error}. Check your internet and try again.</p>
          </>
        ) : room.code ? (
          <>
            <p className="muted">Send this code to your friend</p>
            <button
              className="roomcode num"
              onClick={() => {
                navigator.clipboard?.writeText(room.code);
                setCopied(true);
              }}
              title="Copy"
            >
              {room.code}
            </button>
            <span className="muted small">
              {copied ? "Copied!" : "Tap to copy"} ·{" "}
              {room.status === "connected" ? "Friend connected, starting…" : "Waiting for them to join…"}
            </span>
            <p className="muted small">Or send a link: they tap it and land straight in your room.</p>
            <InviteButtons code={room.code} name={setup.names[0]} />
          </>
        ) : (
          <h2>Opening room…</h2>
        )}
        <button className="btn" onClick={onLeave}>
          Cancel
        </button>
      </section>
    );
  return (
    <>
      {room.status !== "connected" && <Banner text="Your friend disconnected." />}
      <NetBadge via={room.via} />
      <AuctionView st={st} me={[0]} send={dispatch} onLeave={onLeave} />
    </>
  );
}

function GuestGame({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const [st, setSt] = useState<AState | null>(null);
  const roomRef = useRef<{ send: (m: Msg) => void } | null>(null);
  // newest state wins (they can arrive out of order while switching relay → direct); remember the host's clock offset
  const last = useRef({ n: 0, off: 0 });
  const room = useRoom<Msg>(
    "guest",
    code,
    (m) => {
      if (m.t !== "state" || !(m.n > last.current.n) || !validAuction(m.s)) return;
      last.current = { n: m.n, off: m.s.now - Date.now() };
      setSt(m.s);
    },
    () => roomRef.current?.send({ t: "hello", name }),
  );
  roomRef.current = room;
  // run the clock locally so the countdown is smooth between messages
  const [, frame] = useState(0);
  useEffect(() => {
    if (!st) return;
    const id = setInterval(() => frame((x) => x + 1), TICK);
    return () => clearInterval(id);
  }, [!!st]);
  // keep saying hello until the host starts the game, in case the first one got lost
  useEffect(() => {
    if (st || room.status !== "connected") return;
    const id = setInterval(() => roomRef.current?.send({ t: "hello", name }), 2000);
    return () => clearInterval(id);
  }, [!!st, room.status, name]);
  // show our own bid at once (same pure reducer the host runs); the host's next state confirms or corrects it
  const act = (a: AAction) => {
    roomRef.current?.send({ t: "act", a });
    if (a.type !== "rematch" && a.type !== "tick")
      setSt((p) => (p ? auctionReducer(p, a, Date.now() + last.current.off) : p));
  };
  if (!st)
    return (
      <section className="stagebox panel waitroom">
        <span className="eyebrow">Room {code}</span>
        {room.status === "error" ? (
          <>
            <h2>Couldn't join</h2>
            <p className="muted">{room.error}</p>
          </>
        ) : (
          <h2>{room.status === "connected" ? "Connected! Waiting for the host…" : "Connecting…"}</h2>
        )}
        <button className="btn" onClick={onLeave}>
          Back
        </button>
      </section>
    );
  return (
    <>
      {room.status !== "connected" && <Banner text="Lost connection to the host." />}
      <NetBadge via={room.via} />
      <AuctionView st={{ ...st, now: Date.now() + last.current.off }} me={[1]} send={act} onLeave={onLeave} />
    </>
  );
}

const SITE = "https://transferwindowfc.vercel.app";
/** Share text, through the phone's share sheet when there is one, else WhatsApp or the clipboard. */
export function shareOut(text: string, url: string, setDone: (s: string) => void) {
  if (navigator.share) {
    navigator.share({ text, url }).catch(() => {});
    return;
  }
  navigator.clipboard?.writeText(`${text} ${url}`).then(
    () => setDone("Copied! Paste it anywhere."),
    () => setDone(url),
  );
}
function InviteButtons({ code, name }: { code: string; name: string }) {
  const [done, setDone] = useState(""),
    url = `${SITE}/#join=${code}`;
  const text = `⚽ ${name} challenges you to a football transfer auction in the Transfer Window. Outbid me for Messi, Ronaldo and the rest:`;
  return (
    <div className="row center wrap">
      <button className="btn go" onClick={() => shareOut(text, url, setDone)}>
        📨 Send invite link
      </button>
      <a
        className="btn"
        href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
        target="_blank"
        rel="noreferrer"
      >
        WhatsApp
      </a>
      {done && <span className="muted small">{done}</span>}
    </div>
  );
}
function ShareResult({ st, me, headline }: { st: AState; me: (0 | 1)[]; headline: string }) {
  const [done, setDone] = useState("");
  const side = me[0] ?? 0,
    other = (1 - side) as 0 | 1,
    r = st.result!,
    won = r.winner === side;
  const stars = st.buys
    .filter((b) => b.side === side)
    .map((b) => card(b.cardId))
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 3);
  const text = `📰 "${headline.toUpperCase()}"\n${won ? "🏆 Beat" : "😤 Lost to"} ${st.bidders[other].name} ${r.score[side]}-${r.score[other]}${r.pens ? ` (pens ${r.pens[side]}-${r.pens[other]})` : ""} in the Transfer Window ⚽\nMy XI: ${stars.map((c) => `${c.short} ${c.overall}`).join(", ")}\nThink you can build a better team?`;
  return (
    <div className="row center wrap">
      <button className="btn" onClick={() => shareOut(text, SITE, setDone)}>
        📤 Share result
      </button>
      <a
        className="btn"
        href={`https://wa.me/?text=${encodeURIComponent(`${text} ${SITE}`)}`}
        target="_blank"
        rel="noreferrer"
      >
        WhatsApp
      </a>
      {done && <span className="muted small">{done}</span>}
    </div>
  );
}

export const NetBadge = ({ via }: { via: string }) =>
  via ? (
    <span
      className={`netbadge ${via}`}
      title={via === "direct" ? "Connected straight to your friend" : "Connected through the relay server"}
    >
      {via === "direct" ? "⚡ Direct" : "🌐 Relay"}
    </span>
  ) : null;
export const Banner = ({ text }: { text: string }) => <div className="banner">{text}</div>;

/* ── the game, whoever runs it ── */
function AuctionView({
  st,
  me,
  send,
  onLeave,
  local = false,
  startAuto = false,
  onAuto,
}: {
  st: AState;
  me: (0 | 1)[];
  send: (a: AAction) => void;
  onLeave: () => void;
  local?: boolean;
  startAuto?: boolean;
  /** vs AI the game bids for you itself, at high speed; online this screen does it at normal speed */
  onAuto?: (on: boolean) => void;
}) {
  const [auto, setAuto] = useState(startAuto);
  const now = useRef({ st, send });
  now.current = { st, send };
  const side = me[0];
  useEffect(() => {
    if (!auto || onAuto) return;
    const id = setInterval(() => {
      const m = Math.random() < 0.3 && aiMove(now.current.st, side);
      if (m) now.current.send(m);
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, side]);
  const toggle = local
    ? undefined
    : () => {
        onAuto?.(!auto);
        setAuto(!auto);
      };
  useAuctionSounds(st, auto && !!onAuto);
  // remember every player put up, lot by lot (not just at the end: people often leave mid-auction)
  useEffect(() => {
    if (st.setup.recent) localStorage.setItem(RECENT_KEY, JSON.stringify(recentAfter(st)));
  }, [st.used.length]);
  // a rematch starts at the top, not where the result page was scrolled to
  useEffect(() => {
    document.documentElement.scrollTop = 0;
  }, [st.stage]);
  if (st.stage === "auction")
    return <AuctionRoom st={st} me={me} send={send} onLeave={onLeave} local={local} auto={auto} onAuto={toggle} />;
  return <Result st={st} me={me} send={send} onLeave={onLeave} local={local} />;
}

export const WIN_COINS = 8000,
  LOSS_COINS = 3000;
/** Each win in a row adds 2,000 more, up to 10,000. */
const streakBonus = (streak: number) => Math.min(5, Math.max(0, streak - 1)) * 2000;
/** Every finished auction pays coins and counts towards objectives on this device. */
export function AuctionReward({ won, local = false }: { won: boolean; local?: boolean }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const g = useGame.getState(),
      streak = won ? g.aucStreak + 1 : 0;
    // on one device somebody here always wins: that is not a streak
    if (!local) g.set({ aucStreak: streak, aucBest: Math.max(g.aucBest, streak) });
    toast(g.grant({ kind: "coins", n: won ? WIN_COINS + (local ? 0 : streakBonus(streak)) : LOSS_COINS }));
    g.progress({ auctions: 1, auctionWins: won ? 1 : 0 }).forEach(toast);
  }, [won]);
  const streak = useGame((g) => g.aucStreak),
    best = useGame((g) => g.aucBest);
  if (local) return <p className="muted">+{WIN_COINS.toLocaleString()} coins</p>;
  return (
    <div className="streak">
      {won ? (
        <>
          <b className="num">{streak}</b>
          <span>
            win{streak === 1 ? "" : "s"} in a row
            {streak > 1 && streak === best ? " · your best ever" : ` · best ${best}`}
            <small>
              +{(WIN_COINS + streakBonus(streak)).toLocaleString()} coins. Win the next one for +
              {(WIN_COINS + streakBonus(streak + 1)).toLocaleString()}
            </small>
          </span>
        </>
      ) : (
        <span>
          Streak over. Best run: {best}
          <small>+{LOSS_COINS.toLocaleString()} coins. Next win starts a new one</small>
        </span>
      )}
    </div>
  );
}

/** `quiet`: fast auto bid, only big signings make a noise. */
function useAuctionSounds(st: AState, quiet: boolean) {
  const prev = useRef({ phase: st.phase, lot: st.lotNo, bid: st.bid?.amount, sec: 0, dip: st.dip?.at });
  useEffect(() => {
    const p = prev.current;
    if (quiet) {
      if (st.phase === "sold" && p.phase !== "sold" && st.lot && card(st.lot.cardId).overall >= 87) sfx("coin");
      prev.current = { phase: st.phase, lot: st.lotNo, bid: st.bid?.amount, sec: 0, dip: st.dip?.at };
      return;
    }
    if (st.lotNo !== p.lot && st.lot) {
      const b = bandOf(card(st.lot.cardId));
      sfx(b === "legend" || b === "star" ? "walkout" : "flip");
    }
    if (st.phase !== p.phase) {
      if (st.phase === "sold" && p.phase !== "sealreveal")
        sfx(st.sold?.side == null ? "lose" : st.lot && card(st.lot.cardId).overall >= 87 ? "goal" : "coin");
      if (st.phase === "sold" && st.sold?.side != null) sfx("boom");
      if (st.phase === "sealreveal") sfx("walkout");
      if (st.phase === "nominate") sfx("flip");
    }
    if (st.dip && st.dip.at !== p.dip) sfx("walkout");
    if (st.bid && st.bid.amount !== p.bid) sfx("bid");
    // heartbeat each second while "going once / twice"
    const sec =
      st.phase === "bidding" && st.setup.bidding === "live" && st.bid ? Math.ceil((st.deadline - st.now) / 1000) : 0;
    if (sec > 0 && sec <= 3 && sec !== p.sec) sfx("beat");
    prev.current = { phase: st.phase, lot: st.lotNo, bid: st.bid?.amount, sec, dip: st.dip?.at };
  }, [st]);
}

function AuctionRoom({
  st,
  me,
  send,
  onLeave,
  local,
  auto,
  onAuto,
}: {
  st: AState;
  me: (0 | 1)[];
  send: (a: AAction) => void;
  onLeave: () => void;
  local: boolean;
  auto: boolean;
  onAuto?: () => void;
}) {
  const f = st.setup.formation;
  const sendRef = useRef(send);
  sendRef.current = send;
  const meKey = me.join();
  // keyboard: local = two keymaps; online = your side on the left keys
  useEffect(() => {
    if (st.setup.bidding !== "live") return;
    const sides = meKey.split(",").map(Number) as (0 | 1)[];
    const h = (e: KeyboardEvent) => {
      // Cmd+D is a bookmark, not a bid; a held key is one bid, not ten
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement)?.tagName === "INPUT" || document.querySelector(".modal, dialog[open]")) return;
      const key = e.key.toLowerCase();
      const maps: [0 | 1, (typeof KEYS)[number]][] = local
        ? [
            [0, KEYS[0]],
            [1, KEYS[1]],
          ]
        : [[sides[0], KEYS[0]]];
      for (const [side, km] of maps) {
        const i = (km.bid as readonly string[]).indexOf(key);
        if (i >= 0) {
          e.preventDefault();
          sendRef.current({ type: "bid", side, inc: INCS[i] });
        }
        if (key === km.pass) {
          e.preventDefault();
          sendRef.current({ type: "pass", side });
        }
      }
    };
    addEventListener("keydown", h);
    return () => removeEventListener("keydown", h);
  }, [st.setup.bidding, local, meKey]);

  const lotCard = st.lot ? card(st.lot.cardId) : null;
  const left = Math.max(0, st.deadline - st.now);
  const win =
    st.phase === "nominate"
      ? NOM_WINDOW
      : st.setup.bidding === "sealed"
        ? SEAL_WINDOW
        : st.bid
          ? st.setup.reset
          : FIRST;
  const call =
    st.phase !== "bidding"
      ? ""
      : st.setup.bidding === "sealed"
        ? `${st.sealed.filter((x) => x != null).length}/2 bids locked`
        : left < 1500
          ? "Going twice…"
          : left < 3000
            ? "Going once…"
            : st.bid
              ? does(st.bidders[st.bid.side].name, "lead", "leads")
              : "Opening bid";
  const band = lotCard ? bandOf(lotCard) : "solid";
  const glow = lotCard ? glowOf(lotCard) : "#fff";
  const total = FORMATIONS[f].length * 2,
    filled = st.buys.length;
  const say = useTaunt(st);
  const danger = st.phase === "bidding" && st.setup.bidding === "live" && !!st.bid && left < 3000;
  const star = band === "legend" || band === "star";
  const tease = st.phase === "reveal" && star && lotCard ? Math.floor((STAR_REVEAL - (st.until - st.now)) / 850) : 99; // 0 flag, 1 position, 2 club, then the card
  // every bid kicks the stage
  const mid = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = mid.current;
    if (!el || !st.bid) return;
    el.classList.remove("kick");
    void el.offsetWidth;
    el.classList.add("kick");
  }, [st.bid?.amount]);

  return (
    <div
      className={`auc ${me.length === 1 ? "one" : ""} ${st.phase === "nominate" ? "nom" : ""} ${danger ? "danger" : ""} ${st.phase === "sold" && st.sold?.side != null && star ? "glitch" : ""}`}
    >
      <div className="auchead tvbar">
        <span className="onair">● LIVE</span>
        <b className="tvtitle">Transfer Window</b>
        <span className={`wclock num ${total - filled <= 3 ? "late" : ""}`}>{windowClock(filled, total)}</span>
        <span className="eyebrow">
          Lot {st.lotNo} · {filled}/{total} signed · {st.setup.bidding === "sealed" ? "Sealed bids" : "Live"}
          {st.setup.ai ? " · vs AI" : local ? "" : " · Online"}
        </span>
        {onAuto && (
          <button className="btn autobid" aria-pressed={auto} onClick={onAuto}>
            ⚡ Auto{auto ? " on" : ""}
          </button>
        )}
        <button
          className="btn danger"
          onClick={() => {
            ask({
              title: "Leave this auction?",
              text: "You lose your squad and this match.",
              yes: "Leave",
              no: "Stay",
              onYes: onLeave,
            });
          }}
        >
          Leave
        </button>
      </div>
      <div className="aucroom">
        {([0, 1] as const).map((side) => (
          <BidderPanel
            key={side}
            st={st}
            side={side}
            mine={me.includes(side)}
            send={send}
            local={local}
            say={side === 1 ? say : null}
          />
        ))}
        <section ref={mid} className="aucmid" style={{ "--glow": glow } as React.CSSProperties}>
          <AnimatePresence>
            {st.phase === "reveal" && lotCard && tease >= 3 && (
              <motion.div
                key={`brk${st.lotNo}`}
                className="breaking"
                initial={{ x: "-110%" }}
                animate={{ x: 0 }}
                exit={{ x: "110%" }}
                transition={{ type: "spring", stiffness: 260, damping: 24 }}
              >
                <b>BREAKING</b>
                <span>{breakingLine(lotCard, st.lot!.pos)}</span>
              </motion.div>
            )}
          </AnimatePresence>
          {st.bid && (
            <motion.i
              key={st.bid.amount}
              className={`bidflash p${st.bid.side}`}
              initial={{ opacity: 0.5 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
            />
          )}
          {st.phase === "nominate" && st.nomOpts ? (
            <div className="nominate">
              <span className={`eyebrow p${st.nominator}`} style={{ color: "var(--pc)" }}>
                {does(st.bidders[st.nominator].name, "nominate", "nominates")}
              </span>
              {me.includes(st.nominator) ? (
                <p className="muted small">
                  Pick who goes up for auction. Tip: put up a star your rival needs and make them overpay.
                </p>
              ) : (
                <p className="muted small">Waiting for {st.bidders[st.nominator].name} to choose…</p>
              )}
              <div className="nomopts">
                {st.nomOpts.map((l, i) => (
                  <motion.div
                    key={l.cardId}
                    className="nomopt"
                    initial={{ y: 30, opacity: 0, rotateY: 90 }}
                    animate={{ y: 0, opacity: 1, rotateY: 0 }}
                    transition={{ delay: i * 0.1 }}
                  >
                    <CardView
                      card={card(l.cardId)}
                      size="md"
                      onClick={
                        me.includes(st.nominator)
                          ? () => send({ type: "nominate", side: st.nominator, idx: i })
                          : () => openDetail(card(l.cardId))
                      }
                      label={`Nominate ${card(l.cardId).name}`}
                    />
                    <span className="muted small">
                      {l.pos} · needed by{" "}
                      {[0, 1]
                        .filter((s) => canUse(st.bidders[s], f, l.pos))
                        .map((s) => st.bidders[s].name)
                        .join(" & ")}
                    </span>
                  </motion.div>
                ))}
              </div>
              <div className="clock">
                <i style={{ transform: `scaleX(${left / win})` }} />
              </div>
            </div>
          ) : (
            <>
              <AnimatePresence mode="wait">
                {lotCard && tease < 3 && (
                  <motion.div
                    key={`tease${tease}`}
                    className="tease"
                    initial={{ scale: 2.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 220, damping: 16 }}
                  >
                    {tease === 0 ? (
                      <>
                        <Flag nation={lotCard.nation} className="teaseflag" />
                        <span>{lotCard.nation}</span>
                      </>
                    ) : tease === 1 ? (
                      <b>{lotCard.positions[0]}</b>
                    ) : (
                      <>
                        <Crest club={lotCard.club} className="teasecrest" />
                        <span>{lotCard.club}</span>
                      </>
                    )}
                  </motion.div>
                )}
                {lotCard && st.lot && tease >= 3 && (
                  <motion.div
                    key={lotCard.id}
                    className="lotcard"
                    initial={{ y: -40, opacity: 0, rotateY: 180, scale: 0.7 }}
                    animate={{ y: 0, opacity: 1, rotateY: 0, scale: 1 }}
                    exit={{ y: 60, opacity: 0, scale: 0.8 }}
                    transition={{ type: "spring", stiffness: 120, damping: 15 }}
                  >
                    {lotCard.tier === "goat" ? (
                      <span className="hype goat">🐐 GOAT LOT · PRIME</span>
                    ) : lotCard.tier === "prime" ? (
                      <span className="hype prime">👑 PRIME LOT</span>
                    ) : (
                      (band === "legend" || band === "star") && (
                        <span className={`hype ${band}`}>{band === "legend" ? "🔥 LEGEND LOT" : "⭐ STAR LOT"}</span>
                      )
                    )}
                    <CardView card={lotCard} size="lg" onClick={() => openDetail(lotCard)} />
                    <span className="lotpos">
                      For a <b>{st.lot.pos}</b> · {st.setup.bidding === "sealed" ? "minimum" : "opens at"}{" "}
                      <b>{opening(st).toLocaleString()}</b>
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="gavel">
                <div className="clock" aria-hidden="true">
                  <i
                    style={{
                      transform: `scaleX(${st.phase === "bidding" ? left / win : st.phase === "reveal" ? 1 : 0})`,
                    }}
                    className={left < 1500 && st.phase === "bidding" ? "hot" : ""}
                  />
                </div>
                {st.phase === "sealreveal" ? (
                  <div className="sealshow">
                    {([0, 1] as const).map((s) => (
                      <motion.div
                        key={s}
                        className={`p${s} ${st.sold?.side === s ? "won" : ""}`}
                        initial={{ rotateX: 90, opacity: 0 }}
                        animate={{ rotateX: 0, opacity: 1 }}
                        transition={{ delay: 0.3 + s * 0.6 }}
                      >
                        <span>{st.bidders[s].name}</span>
                        <b className="num">{st.sealed[s] ? st.sealed[s]!.toLocaleString() : "Pass"}</b>
                      </motion.div>
                    ))}
                    {st.sold?.tie && <em>Tie! Coin toss…</em>}
                  </div>
                ) : (
                  <div className="curbid num">
                    {st.bid ? (
                      <motion.span
                        key={st.bid.amount}
                        className={`p${st.bid.side}`}
                        initial={{ scale: 1.8, rotate: -6 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 14 }}
                      >
                        <Coin />
                        {st.bid.amount.toLocaleString()}
                      </motion.span>
                    ) : st.phase === "reveal" ? (
                      "Get ready"
                    ) : st.phase === "bidding" ? (
                      st.setup.bidding === "sealed" ? (
                        "🔒 Sealed"
                      ) : (
                        "No bids"
                      )
                    ) : (
                      ""
                    )}
                  </div>
                )}
                <div className={`call ${left < 1500 && st.setup.bidding === "live" ? "hot" : ""}`}>{call}</div>
              </div>
            </>
          )}
          <AnimatePresence>
            {st.phase === "sold" && st.sold && (
              <motion.div
                className={`soldbang ${st.sold.side == null ? "unsold" : `p${st.sold.side}`}`}
                initial={{ scale: 3, opacity: 0, rotate: -12 }}
                animate={{ scale: 1, opacity: 1, rotate: -6 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 14 }}
              >
                {st.sold.side == null ? (
                  "UNSOLD"
                ) : (
                  <>
                    {star ? "HERE WE GO! 🚨" : "SOLD!"}
                    <small>
                      ✍️ {st.bidders[st.sold.side].name} · {st.sold.price.toLocaleString()}
                    </small>
                    {star && lotCard && (
                      <span className="contract">
                        <em>
                          Contract · {lotCard.name} · {st.sold.price.toLocaleString()}
                        </em>
                        <svg viewBox="0 0 300 50" aria-hidden="true">
                          <text x="10" y="38">
                            {lotCard.name}
                          </text>
                        </svg>
                      </span>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          {lotCard && tease >= 3 && lotCard.overall >= 88 && (
            <Pyro key={`py${st.lotNo}`} color={glow} big={lotCard.overall >= 92} mode="entrance" />
          )}
          {st.phase === "sold" && st.sold?.side != null && lotCard && lotCard.overall >= 87 && (
            <Confetti color={glow} n={40} />
          )}
          <AnimatePresence>
            {st.dip && st.now - st.dip.at < 3500 && (
              <motion.div
                key={`dip${st.dip.at}`}
                className={`soldbang dipbang p${st.dip.side}`}
                initial={{ scale: 3, opacity: 0, rotate: 10 }}
                animate={{ scale: 1, opacity: 1, rotate: 4 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 240, damping: 14 }}
              >
                🎲 LUCKY DIP
                <small>
                  {does(st.bidders[st.dip.side].name, "are", "is")} low on cash: last {st.dip.n} slot
                  {st.dip.n === 1 ? "" : "s"} filled at random
                </small>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
      <Feed st={st} />
      <Ticker st={st} />
    </div>
  );
}

const BREAK = [
  (n: string, c: string) => `${c} open talks over ${n}`,
  (n: string) => `${n} is ON THE MARKET`,
  (n: string, c: string) => `${c} accept bids for ${n}`,
  (n: string) => `${n}'s agent spotted at the training ground`,
  (n: string) => `Medical team on standby for ${n}`,
];
const breakingLine = (c: { name: string; club: string; overall: number }, pos: string) =>
  `${BREAK[(c.name.length + c.overall) % BREAK.length](c.name, c.club)} · ${pos} · ${c.overall} OVR`;

/** Live feed: every bid as a "source", every signing joins the club group chat. */
const CHAT = [
  "Medical done ✅",
  "Who's my partner up front?",
  "Ready to work 💪",
  "What's the WiFi password?",
  "Let's win this",
  "Which shirt number is free?",
  "Here to win trophies 🏆",
  "Gaffer, where do I sit?",
];
function Feed({ st }: { st: AState }) {
  const [items, setItems] = useState<{ k: string; side: 0 | 1; t: string; join?: boolean }[]>([]);
  const add = (i: { k: string; side: 0 | 1; t: string; join?: boolean }) =>
    setItems((p) => (p.some((x) => x.k === i.k) ? p : [i, ...p].slice(0, 5)));
  useEffect(() => {
    if (st.bid && st.lot)
      add({
        k: `b${st.lotNo}-${st.bid.amount}`,
        side: st.bid.side,
        t: `🔴 Sources: ${st.bidders[st.bid.side].name} bid ${st.bid.amount.toLocaleString()} for ${card(st.lot.cardId).short}`,
      });
  }, [st.bid?.amount, st.lotNo]);
  const last = st.buys[st.buys.length - 1];
  useEffect(() => {
    if (!last) return;
    const c = card(last.cardId);
    add({
      k: `j${st.buys.length}`,
      side: last.side,
      join: true,
      t: `${c.short} joined ${whose(st.bidders[last.side].name)} chat${c.tier === "goat" ? " 🐐" : c.overall >= 87 ? " 🔥" : ""} · "${CHAT[(c.overall + st.buys.length) % CHAT.length]}"`,
    });
  }, [st.buys.length]);
  if (!items.length) return null;
  return (
    <div className="feed" aria-live="polite">
      {items.map((i) => (
        <motion.div
          key={i.k}
          className={`p${i.side} ${i.join ? "join" : ""}`}
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {i.t}
        </motion.div>
      ))}
    </div>
  );
}

/** Transfer window clock: 23:00 when the auction opens, 23:59 on the last signing. */
const windowClock = (filled: number, total: number) =>
  `23:${String(Math.min(59, Math.floor((filled / total) * 59))).padStart(2, "0")}`;

function Ticker({ st }: { st: AState }) {
  const items = st.buys.length
    ? [...st.buys].reverse().map((b) => {
        const c = card(b.cardId);
        return b.dip
          ? `🎲 LUCKY DIP: ${does(st.bidders[b.side].name, "get", "gets")} ${c.name} (${c.overall})`
          : `${c.overall >= 87 ? "🚨 HERE WE GO: " : "✍️ "}${does(st.bidders[b.side].name, "sign", "signs")} ${c.name} (${c.overall}) for ${b.price.toLocaleString()}`;
      })
    : [
        "Transfer window is OPEN",
        "Both clubs need a full XI before 23:59",
        "Every bid resets the clock",
        "Chemistry counts: same club, league, nation",
      ];
  let line = items.join("   •   ");
  while (line.length < 220) line += `   •   ${line}`; // long enough to fill wide screens
  return (
    <div className="ticker" aria-hidden="true">
      <span className="tkbadge">BREAKING</span>
      <div className="tkrun">
        <span>{line} • </span>
        <span>{line} • </span>
      </div>
    </div>
  );
}

/* The AI rival talks: it reacts when it outbids you, gives up, wins or loses a lot. */
const LINES = {
  outbid: ["Not today.", "He's mine.", "Too slow!", "You can't afford him.", "Keep up!", "My chairman says yes."],
  pass: ["Too rich for me.", "Overpaying much?", "Enjoy the debt.", "He's all yours… for that price?"],
  won: ["Here we go! 🖊️", "Medical booked.", "Get in!", "Thanks for warming him up."],
  lost: ["Fine. Overrated anyway.", "Robbery.", "I'll remember that.", "Hope he was worth it."],
};
function useTaunt(st: AState) {
  const [say, setSay] = useState<{ t: string; n: number } | null>(null);
  const prev = useRef({ bid: st.bid?.side, passed: st.passed[1], phase: st.phase, n: 0 });
  useEffect(() => {
    if (!st.setup.ai?.[1]) return;
    const p = prev.current,
      pick = (k: keyof typeof LINES) => LINES[k][Math.floor(Math.random() * LINES[k].length)];
    let t: string | null = null;
    if (st.bid?.side === 1 && p.bid === 0) t = pick("outbid");
    else if (st.passed[1] && !p.passed && st.bid?.side === 0) t = pick("pass");
    else if (
      st.phase === "sold" &&
      p.phase !== "sold" &&
      st.sold?.side != null &&
      st.lot &&
      card(st.lot.cardId).overall >= 84
    )
      t = pick(st.sold.side === 1 ? "won" : "lost");
    prev.current = { bid: st.bid?.side, passed: st.passed[1], phase: st.phase, n: p.n + (t ? 1 : 0) };
    if (t && Math.random() < 0.8) {
      const n = p.n + 1;
      setSay({ t, n });
      setTimeout(() => setSay((x) => (x?.n === n ? null : x)), 2600);
    }
  }, [st]);
  return say;
}

function BidderPanel({
  st,
  side,
  mine,
  send,
  local,
  say,
}: {
  st: AState;
  side: 0 | 1;
  mine: boolean;
  send: (a: AAction) => void;
  local: boolean;
  say?: { t: string; n: number } | null;
}) {
  const f = st.setup.formation;
  const b: Bidder = st.bidders[side];
  const sq = squadOf(b, f);
  const buys: Buy[] = st.buys.filter((x) => x.side === side);
  const lot = st.lot;
  const leading = st.bid?.side === side;
  const passed = st.passed[side];
  const el = eligible(st, side);
  const why =
    !lot || st.phase === "nominate" ? "" : !canUse(b, f, lot.pos) ? `${lot.pos} filled` : !el ? "Out of budget" : "";
  const keysFor = local ? KEYS[side] : KEYS[0];
  return (
    <section className={`bidder p${side} ${mine ? "mine" : ""} ${leading ? "leading" : ""} ${passed ? "passed" : ""}`}>
      <AnimatePresence>
        {say && (
          <motion.div
            key={say.n}
            className="taunt"
            initial={{ scale: 0.4, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            {say.t}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="bhead">
        <b>{b.name}</b>
        {!mine && !local && <span className="tag">RIVAL</span>}
        {leading && <span className="tag new">HIGHEST</span>}
        {passed && <span className="tag">PASSED</span>}
        {st.setup.bidding === "sealed" && st.phase === "bidding" && st.sealed[side] != null && el && (
          <span className="tag new">🔒 LOCKED</span>
        )}
      </div>
      <div className="bbudget num">
        <Coin />
        {b.budget.toLocaleString()}
      </div>
      <div className="bmeta">
        <span>
          Max bid <b>{maxBid(b, f).toLocaleString()}</b>
        </span>
        <span>
          Avg <b>{avgOf(sq.cards)}</b>
        </span>
        <span>
          Chem <b>{sq.chem.total}</b>
        </span>
      </div>
      {mine && st.setup.bidding === "live" && (
        <div className="bbtns">
          {!local && (
            <div className="barinfo num">
              <span>
                You <b>{b.budget.toLocaleString()}</b>
              </span>
              <span>
                Max bid <b>{maxBid(b, f).toLocaleString()}</b>
              </span>
              <span>
                Rival <b>{st.bidders[side ? 0 : 1].budget.toLocaleString()}</b>
              </span>
            </div>
          )}
          {INCS.map((inc, i) => (
            <button
              key={inc}
              className="btn bidbtn"
              disabled={!canBid(st, side, inc)}
              onClick={() => send({ type: "bid", side, inc })}
            >
              <span>{!st.bid && i === 0 ? "Bid" : `+${k(inc)}`}</span>
              <b>{amountFor(st, inc).toLocaleString()}</b>
              <kbd>{keysFor.bid[i].toUpperCase()}</kbd>
            </button>
          ))}
          <button
            className="btn passbtn"
            disabled={st.phase !== "bidding" || !el || leading || passed}
            onClick={() => send({ type: "pass", side })}
          >
            Pass <kbd>{keysFor.pass.toUpperCase()}</kbd>
          </button>
          <TypedBid st={st} side={side} send={send} />
        </div>
      )}
      {mine && st.setup.bidding === "sealed" && canSeal(st, side) && (
        <SealBox key={st.lotNo} st={st} side={side} send={send} hidden={local} />
      )}
      {why && <p className="bwhy">{why}: can't bid on this one</p>}
      <div className="bslots">
        {sq.slots.map((s, i) => {
          const c = sq.cards[i];
          const buy = c && buys.find((x) => x.cardId === c.id),
            paid = buy?.price;
          return (
            <div
              key={s.id}
              className={`bslot ${c ? "full" : ""} ${lot && !c && s.pos === lot.pos && st.phase !== "nominate" ? "want" : ""}`}
            >
              <em>{s.pos}</em>
              {c ? (
                <>
                  <span>{c.short}</span>
                  <b>{c.overall}</b>
                  <small>{buy?.dip ? "🎲" : paid ? k(paid) : ""}</small>
                </>
              ) : (
                <span className="muted">—</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Live auction: type any amount and bid it in one go. */
function TypedBid({ st, side, send }: { st: AState; side: 0 | 1; send: (a: AAction) => void }) {
  const [v, setV] = useState("");
  const amount = Number(v),
    min = minNext(st),
    max = maxBid(st.bidders[side], st.setup.formation);
  const ok = canBidAmount(st, side, amount);
  return (
    <form
      className="typedbid"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) {
          send({ type: "bid", side, inc: 0, amount });
          setV("");
        }
      }}
    >
      <input
        type="number"
        inputMode="numeric"
        aria-label="Your bid"
        placeholder={`${min.toLocaleString()} – ${max.toLocaleString()}`}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <button className="btn bidbtn" disabled={!ok}>
        Bid
      </button>
    </form>
  );
}

/** Sealed bid entry. On a shared screen the amount stays hidden unless you hold to peek. */
function SealBox({ st, side, send, hidden }: { st: AState; side: 0 | 1; send: (a: AAction) => void; hidden: boolean }) {
  const max = maxBid(st.bidders[side], st.setup.formation),
    min = Math.min(opening(st), max);
  const [amt, setAmt] = useState(min);
  const [peek, setPeek] = useState(false);
  const add = (d: number) => setAmt((a) => Math.max(min, Math.min(max, a + d)));
  const show = !hidden || peek;
  return (
    <div className="sealbox">
      <div
        className="sealamt num"
        onPointerDown={() => setPeek(true)}
        onPointerUp={() => setPeek(false)}
        onPointerLeave={() => setPeek(false)}
      >
        <Coin />
        {show ? amt.toLocaleString() : "● ● ● ●"}
        {!hidden && <em>of {max.toLocaleString()}</em>}
        {hidden && !peek && <small>hold to peek</small>}
      </div>
      <div className="bbtns">
        <button className="btn bidbtn" onClick={() => add(-500)}>
          <span>−500</span>
        </button>
        <button className="btn bidbtn" onClick={() => add(500)}>
          <span>+500</span>
        </button>
        <button className="btn bidbtn" onClick={() => add(2000)}>
          <span>+2k</span>
        </button>
        <button className="btn bidbtn" onClick={() => add(-100)}>
          <span>−100</span>
        </button>
        <button className="btn bidbtn" onClick={() => add(100)}>
          <span>+100</span>
        </button>
        <button className="btn bidbtn" onClick={() => setAmt(max)}>
          <span>Max</span>
        </button>
        <button
          className="btn go"
          style={{ gridColumn: "1 / 3" }}
          onClick={() => send({ type: "seal", side, amount: amt })}
        >
          🔒 Lock in
        </button>
        <button className="btn" onClick={() => send({ type: "pass", side })}>
          Pass
        </button>
      </div>
    </div>
  );
}

/* ── squads side by side ── */
function MiniXI({ st, side }: { st: AState; side: 0 | 1 }) {
  const b = st.bidders[side];
  const sq = squadOf(b, st.setup.formation);
  const mine = st.buys.filter((x) => x.side === side);
  const spent = mine.reduce((a, x) => a + x.price, 0);
  const steal = [...mine].sort(
    (a, z) => card(z.cardId).overall * 100 - z.price / 10 - (card(a.cardId).overall * 100 - a.price / 10),
  )[0];
  return (
    <section className={`panel xi p${side}`}>
      <div className="sidehead">
        <h2>{b.name}</h2>
        <div className="row">
          <span className="pill">
            Strength <b>{sq.strength}</b>
          </span>
          <span className="pill">
            Rating <b>{sq.rating}</b>
          </span>
          <span className="pill">
            Chem <b>{sq.chem.total}/33</b>
          </span>
          <span className="pill">
            Spent <b>{k(spent)}</b>
          </span>
        </div>
      </div>
      <div className="pitch">
        <i className="circle" />
        {sq.slots.map((s, i) => {
          const c = sq.cards[i];
          return (
            <div key={s.id} className="pslot" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
              {c && <CardView card={c} tilt={false} onClick={() => openDetail(c)} />}
              <span className="lbl">
                {s.pos}
                <span className="ch">
                  {[0, 1, 2].map((q) => (
                    <i key={q} className={q < sq.chem.per[i] ? "on" : ""} />
                  ))}
                </span>
              </span>
            </div>
          );
        })}
      </div>
      {steal && (
        <p className="muted" style={{ margin: "10px 0 0" }}>
          Steal of the auction:{" "}
          <b style={{ color: "var(--lime)" }}>
            {card(steal.cardId).short} ({card(steal.cardId).overall})
          </b>{" "}
          for {steal.price.toLocaleString()}
        </p>
      )}
    </section>
  );
}
function Result(props: { st: AState; me: (0 | 1)[]; send: (a: AAction) => void; onLeave: () => void; local: boolean }) {
  const { st, me } = props;
  // highlights first (each device watches or skips on its own); the result is already decided
  const [watching, setWatching] = useState(true);
  const streak = useGame((g) => g.aucStreak);
  if (watching && st.setup.ai?.[1])
    return (
      <PlayMatch
        bs={st.bidders}
        formation={st.setup.formation}
        streak={streak}
        onDone={(result) => {
          props.send({ type: "played", result });
          setWatching(false);
        }}
        onSkip={(started) => {
          // walking off a live match is a 0-3 defeat, so nobody skips out of losing
          if (started)
            props.send({
              type: "played",
              result: { ...st.result!, score: [0, 3], goals: [], winner: 1, pens: undefined },
            });
          setWatching(false);
        }}
      />
    );
  if (watching)
    return (
      <Highlights
        bs={st.bidders}
        formation={st.setup.formation}
        result={st.result!}
        me={me}
        onDone={() => setWatching(false)}
      />
    );
  return <FinalResult {...props} />;
}
function FinalResult({
  st,
  me,
  send,
  onLeave,
  local,
}: {
  st: AState;
  me: (0 | 1)[];
  send: (a: AAction) => void;
  onLeave: () => void;
  local: boolean;
}) {
  const r = st.result!,
    w = r.winner,
    l = (1 - w) as 0 | 1,
    n = st.bidders;
  const streak = useGame((g) => g.aucStreak);
  const profile = useGame((g) => g.profile);
  const clubOf = (s: 0 | 1) =>
    profile?.club && n[s].name === profile.name ? profile.club : `${whose(n[s].name, true)} XI`;
  const margin = Math.abs(r.score[0] - r.score[1]);
  const verb = r.pens ? "SURVIVE SHOOTOUT v" : margin >= 3 ? "HUMILIATE" : margin === 2 ? "CRUISE PAST" : "EDGE";
  const hero = st.buys
    .filter((b) => b.side === w)
    .map((b) => card(b.cardId))
    .sort((a, b) => b.overall - a.overall)[0];
  const scorers = [...new Set(r.goals.filter((g) => g.side === w).map((g) => card(g.cardId).short))];
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const headline = `${clubOf(w)} ${verb} ${n[l].name} ${r.score[w]}–${r.score[l]}`;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <motion.section
        className={`paper p${w}`}
        initial={{ rotate: -540, scale: 0.1, opacity: 0 }}
        animate={{ rotate: 0, scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 70, damping: 13 }}
      >
        <Confetti color={w === 0 ? "#4cc9ff" : "#ff5f6d"} n={70} />
        <header>
          <b>The Deadline</b>
          <span>{today} · Late edition · Full time</span>
        </header>
        <h1>{headline}</h1>
        <div className="papercols">
          {hero && (
            <figure>
              <CardView card={hero} size="md" onClick={() => openDetail(hero)} />
              <figcaption>
                {hero.short} ({hero.overall}) led the way
              </figcaption>
            </figure>
          )}
          <div className="paperbody">
            <div className="ftscore num">
              <span className="p0">{n[0].name}</span>
              <b>
                {r.score[0]} – {r.score[1]}
              </b>
              <span className="p1">{n[1].name}</span>
            </div>
            {r.pens && (
              <p>
                <b>
                  {r.pens[0]}–{r.pens[1]} on penalties.
                </b>
              </p>
            )}
            <p>
              {scorers.length
                ? `Goals from ${scorers.join(", ")} sealed it`
                : r.pens
                  ? "A tight, cagey night was settled from the spot"
                  : `${n[l].name} walked off and the points were handed over`}{" "}
              as {whose(n[w].name)} transfer-window spending paid off. {n[l].name} were left asking where the money
              went.
            </p>
            {r.goals.length > 0 && (
              <ul className="ftgoals">
                {r.goals.map((g, i) => (
                  <li key={i} className={`p${g.side}`}>
                    ⚽ {g.min}' {card(g.cardId).short}
                  </li>
                ))}
              </ul>
            )}
            <p className="small">
              Strength {r.strength[0]} vs {r.strength[1]} (rating plus chemistry) · Series {st.wins[0]}–{st.wins[1]}
            </p>
          </div>
        </div>
      </motion.section>
      <section className="panel" style={{ display: "grid", gap: 12, justifyItems: "center" }}>
        <h2 style={{ margin: 0 }}>{does(n[w].name, "win", "wins")}! 🏆</h2>
        <AuctionReward key={st.wins.join("-")} won={me.includes(w)} local={local} />
        {st.setup.ai?.[1] && <Ladder streak={streak} />}
        <div className="row center">
          {local || me.includes(0) ? (
            <button className="btn go big" onClick={() => send({ type: "rematch" })} ref={focusStill}>
              {st.setup.ai ? "Play again" : "Rematch"}
            </button>
          ) : (
            <span className="muted">The host can start a rematch</span>
          )}
          <button className="btn big" onClick={onLeave}>
            Leave
          </button>
        </div>
        <ShareResult st={st} me={me} headline={headline} />
      </section>
      <FullTime bs={st.bidders} formation={st.setup.formation} result={r} />
      <div className="grid2">
        {([0, 1] as const).map((s) => (
          <MiniXI key={s} st={st} side={s} />
        ))}
      </div>
    </div>
  );
}

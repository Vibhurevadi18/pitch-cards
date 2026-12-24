/* My XI vs Your XI: pick eleven of the cards you own, then play a friend online or the AI.
   Online: the host's device keeps the room (names, both XIs, round, seed) and sends it whole, like the auction.
   When both XIs are in, the host rolls a seed; each device then plays the same match from the two XIs and
   that seed (engine/xi.ts playXI), so the score and highlights are identical on both. */
import { ROUND_SKILL } from "../engine/draft";
import { ManagerList, MgrFace } from "../ui/Managers";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { getCard, type Card } from "../engine/catalog";
import {
  DUEL_ORDER,
  PRIZE,
  XI_FORMATION,
  XI_SLOTS,
  aiXI,
  autoXI,
  cleanXI,
  isFull,
  optionsFor,
  place,
  playXI,
  playsAt,
  prizeFor,
  validTeam,
  xiSquad,
  type Team,
} from "../engine/xi";
import type { Slot } from "../engine/squad";
import { mulberry32 } from "../engine/rng";
import { norm } from "../data/careers";
import { getManager } from "../data/managers";
import { CardView } from "../ui/CardView";
import { Confetti } from "../ui/PackOpening";
import { FullTime, Highlights } from "../ui/Highlights";
import { Coin, openDetail, sfx, useScrollTo } from "../ui/kit";
import { useRoom } from "../net/room";
import { useGame } from "../store";
import { Banner, NetBadge, shareOut } from "./Auction";

const card = (id: string) => getCard(id)!;
const RIVALS = ["Marco Vella", "Lena Okafor", "Ivo Brandt", "Rui Tavares", "Sofia Lind", "Kenji Mori"];
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
const k = (n: number) => `${n / 1000}k`;

type Mode = null | { kind: "ai" } | { kind: "host" } | { kind: "guest"; code: string };

export default function XI({ goPacks }: { goPacks: () => void }) {
  // opened from an invite link (#xi=CODE): straight into the friend's room
  const [mode, setMode] = useState<Mode>(() => {
    const m = location.hash.match(/^#xi=([A-Z0-9]{4})$/i);
    return m ? { kind: "guest", code: m[1].toUpperCase() } : null;
  });
  useEffect(() => {
    if (location.hash.startsWith("#xi=")) history.replaceState(history.state, "", location.pathname);
  }, []);
  // first visit, also straight from an invite: start from the best XI you own
  const { cards, team, players, setTeam } = useMyXI();
  useEffect(() => {
    if (!xiSquad(team).cards.some(Boolean) && players >= 11) setTeam(autoXI(cards));
  }, []);
  const leave = () => setMode(null);
  if (mode?.kind === "ai") return <AIGame onLeave={leave} />;
  if (mode)
    return <Online role={mode.kind} code={mode.kind === "guest" ? mode.code : ""} onLeave={leave} goPacks={goPacks} />;
  return <Lobby onGo={setMode} goPacks={goPacks} />;
}

/** Your owned cards and remembered XI (minus anything you no longer own). */
function useMyXI() {
  const club = useGame((s) => s.club),
    saved = useGame((s) => s.xi),
    hired = useGame((s) => s.managers);
  const cards = useMemo(() => club.map((o) => getCard(o.cardId)).filter(Boolean) as Card[], [club]);
  const owned = useMemo(() => new Set(cards.map((c) => c.id)), [cards]);
  const team = useMemo(() => cleanXI(saved, owned, hired), [saved, owned, hired]);
  const players = useMemo(() => new Set(cards.map((c) => c.baseId)).size, [cards]);
  return {
    cards,
    team,
    players,
    setTeam: (t: Team) => useGame.getState().set({ xi: team.mgr ? { ...t, mgr: team.mgr } : t }),
  };
}

/* ── picking the XI ── */
function Picker({ locked = false }: { locked?: boolean }) {
  const { cards, team, setTeam } = useMyXI();
  const [sel, setSel] = useState<Slot | null>(null);
  const sq = xiSquad(team);
  return (
    <div className="xi-picker">
      <div className="pitch xi-pitch">
        <i className="circle" />
        {sq.slots.map((s, i) => {
          const c = sq.cards[i],
            off = c ? playsAt(c, s.pos) - c.overall : 0;
          return (
            <div
              key={s.id}
              className={`pslot ${sel?.id === s.id ? "sel" : ""}`}
              style={{ left: `${s.x}%`, top: `${s.y}%` }}
            >
              {c ? (
                <CardView
                  card={c}
                  tilt={false}
                  onClick={() => (locked ? openDetail(c) : setSel(s))}
                  label={locked ? undefined : `${s.pos}: ${c.name}. Tap to change`}
                />
              ) : (
                <button
                  className="slotbtn"
                  disabled={locked}
                  onClick={() => setSel(s)}
                  aria-label={`Pick your ${s.pos}`}
                >
                  +
                </button>
              )}
              <span className={`lbl ${off ? "off" : ""}`}>
                {s.pos}
                {off ? ` ${off}` : ""}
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
      {sel && (
        <Chooser
          slot={sel}
          cards={cards}
          team={team}
          onPick={(id) => {
            setTeam(place(team, sel.id, id));
            setSel(null);
            sfx("flip");
          }}
          onClear={() => {
            const t = { ...team };
            delete t[sel.id];
            setTeam(t);
            setSel(null);
          }}
          onClose={() => setSel(null)}
        />
      )}
    </div>
  );
}

function Chooser({
  slot,
  cards,
  team,
  onPick,
  onClear,
  onClose,
}: {
  slot: Slot;
  cards: Card[];
  team: Team;
  onPick: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const inXI = new Set(Object.values(team));
  const opts = useMemo(() => {
    const t = norm(q);
    return optionsFor(cards, slot.pos)
      .filter(({ c }) => !t || norm(`${c.name} ${c.short} ${c.club} ${c.nation}`).includes(t))
      .slice(0, 60);
  }, [cards, slot.pos, q]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <section
        className="stagebox panel xi-chooser"
        role="dialog"
        aria-modal="true"
        aria-label={`Pick your ${slot.pos}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sidehead">
          <h2>Pick your {slot.pos}</h2>
          <div className="row">
            {team[slot.id] && (
              <button className="btn" onClick={onClear}>
                Empty slot
              </button>
            )}
            <button className="btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <input
          type="search"
          className="xi-search"
          placeholder="Search your cards"
          aria-label="Search your cards"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
        <p className="muted small">
          Natural {slot.pos}s first. Anyone can play here, but out of position they lose rating and chemistry.
        </p>
        <div className="xi-opts">
          {opts.map(({ c, fit: f, r }) => (
            <div key={c.id} className={`xi-opt ${f}`}>
              <CardView
                card={c}
                size="sm"
                tilt={false}
                onClick={() => onPick(c.id)}
                badge={team[slot.id] === c.id ? "HERE" : inXI.has(c.id) ? "IN XI" : undefined}
                label={`${c.name}, plays ${r} at ${slot.pos}${f === "off" ? ", out of position" : ""}`}
              />
              <span className={`xi-fit ${f}`}>
                {f === "natural" ? `✓ ${r}` : f === "close" ? `~ ${r}` : `${r} (−${c.overall - r})`}
              </span>
            </div>
          ))}
          {!opts.length && <div className="empty">No cards match.</div>}
        </div>
      </section>
    </div>
  );
}

function XIStats({ team }: { team: Team }) {
  const sq = xiSquad(team),
    n = sq.cards.filter(Boolean).length;
  return (
    <div className="row wrap xi-stats">
      <span className="pill">
        Rating <b>{n ? sq.rating : "–"}</b>
      </span>
      <span className="pill">
        Chemistry <b>{sq.chem.total}/33</b>
      </span>
      <span className="pill">
        Players <b>{n}/11</b>
      </span>
    </div>
  );
}

/* ── manager ── */
const pct = (n: number) => `${Math.round(n * 100)}%`;
function ManagerBox({ team, locked = false }: { team: Team; locked?: boolean }) {
  const [open, setOpen] = useState(false);
  const coins = useGame((s) => s.coins),
    m = getManager(team.mgr);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open]);
  return (
    <>
      <button className="mgr-box" disabled={locked} onClick={() => setOpen(true)}>
        {m ? (
          <MgrFace name={m.name} />
        ) : (
          <span className="mgr-face" aria-hidden="true">
            +
          </span>
        )}
        <span>
          <b>{m ? m.name : "Hire a manager"}</b>
          <small>{m ? `+${pct(m.atk)} attack · +${pct(m.def)} defence` : "Boost your attack or defence"}</small>
        </span>
      </button>
      {/* on <body>: the side panel would otherwise trap the overlay */}
      {open &&
        createPortal(
          <div className="overlay" onClick={() => setOpen(false)}>
            <section
              className="stagebox panel xi-chooser"
              role="dialog"
              aria-modal="true"
              aria-label="Choose your manager"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sidehead">
                <h2>Choose your manager</h2>
                <button className="btn" autoFocus onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
              <p className="muted small">
                Hire once, keep forever. Players from your manager's country make the team stronger. You have{" "}
                {coins.toLocaleString()} coins.
              </p>
              <ManagerList onPick={() => setOpen(false)} />
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}

function Streak() {
  const s = useGame((g) => g.xiStreak),
    best = useGame((g) => g.xiBest);
  return (
    <p className={`xi-streak ${s ? "hot" : ""}`}>
      {s ? `🔥 ${s} win streak` : "No win streak yet"} <span className="muted">· best {best}</span>
    </p>
  );
}

/* ── lobby ── */
function Lobby({ onGo, goPacks }: { onGo: (m: Mode) => void; goPacks: () => void }) {
  const { cards, team, players, setTeam } = useMyXI();
  const [code, setCode] = useState("");
  useEffect(() => {
    useGame.getState().xiSettle();
  }, []); // a match left half-watched pays out here
  const join = () => code.length === 4 && onGo({ kind: "guest", code });
  if (players < 11)
    return (
      <section className="stagebox panel xi-empty">
        <span className="eyebrow">My XI vs Your XI</span>
        <h2>You need 11 players</h2>
        <p className="muted">
          Pick a starting XI from the cards you own, then take on a friend for {PRIZE.online.toLocaleString()} coins or
          the AI for {PRIZE.ai.toLocaleString()}. You own {players} different player{players === 1 ? "" : "s"} so far:
          open {11 - players} more to fill a team.
        </p>
        <button className="btn go big" onClick={goPacks}>
          Open packs
        </button>
      </section>
    );
  const full = isFull(team);
  return (
    <div className="xi-wrap">
      <Picker />
      <aside className="panel xi-side">
        <span className="eyebrow">My XI vs Your XI</span>
        <h2>Your starting XI</h2>
        <XIStats team={team} />
        <button
          className="btn"
          onClick={() => {
            setTeam(autoXI(cards));
            sfx("flip");
          }}
        >
          ⚡ Auto-pick best XI
        </button>
        <ManagerBox team={team} />
        <Streak />
        <button className="btn go big" disabled={!full} onClick={() => onGo({ kind: "ai" })}>
          Play vs AI{" "}
          <small className="xi-win">
            <Coin /> win {k(PRIZE.ai)}
          </small>
        </button>
        <button className="btn big hot" disabled={!full} onClick={() => onGo({ kind: "host" })}>
          Challenge a friend{" "}
          <small className="xi-win">
            <Coin /> win {k(PRIZE.online)}
          </small>
        </button>
        <div className="herojoin xi-join">
          <span>Got a code?</span>
          <input
            className="codein"
            placeholder="CODE"
            aria-label="Room code"
            maxLength={4}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && join()}
          />
          <button className="btn go" disabled={code.length !== 4} onClick={join}>
            Join
          </button>
        </div>
        {!full && <p className="muted small">Fill all 11 slots to play. Tap an empty slot, or auto-pick.</p>}
        <p className="muted small">Draws go to penalties. Your XI is saved for next time.</p>
      </aside>
    </div>
  );
}

/* ── the match, on any device ── */
interface MatchProps {
  names: [string, string];
  teams: [Team, Team];
  seed: number;
  me: 0 | 1;
  online: boolean;
  id: string;
  onRematch: () => void;
  onLeave: () => void;
  leaveLabel?: string;
  note?: string;
}
function Match(p: MatchProps) {
  const [{ bs, result }] = useState(() => playXI(p.names, p.teams, p.seed));
  const [phase, setPhase] = useState<"faceoff" | "live" | "final">("faceoff");
  const top = useScrollTo<HTMLDivElement>(phase);
  useEffect(() => {
    useGame.getState().xiStart(p.id, result.winner === p.me, p.online);
  }, [p.id]);
  if (phase === "faceoff")
    return (
      <FaceOff
        names={p.names}
        teams={p.teams}
        onDone={() => {
          setPhase("live");
        }}
      />
    );
  if (phase === "live")
    return <Highlights bs={bs} formation={XI_FORMATION} result={result} me={[p.me]} onDone={() => setPhase("final")} />;
  const won = result.winner === p.me,
    them = (1 - p.me) as 0 | 1,
    r = result;
  return (
    <div className="xi-end" ref={top}>
      <Final won={won} prize={prizeFor(p.online, won)} />
      <section className={`panel xi-result ${won ? "win" : "lose"}`}>
        <div className="xi-score num">
          <span className="p0">{p.names[0]}</span>
          <b>
            {r.score[0]} – {r.score[1]}
          </b>
          <span className="p1">{p.names[1]}</span>
        </div>
        {r.pens && (
          <p className="xi-pens">
            Level at full time. <b>{p.names[r.winner]}</b> win {r.pens[r.winner]}–{r.pens[1 - r.winner]} on penalties.
          </p>
        )}
        {p.teams.some((t) => t.mgr) && (
          <p className="muted small">Managers: {p.teams.map((t) => getManager(t.mgr)?.name ?? "none").join(" vs ")}</p>
        )}
        <p className="muted small">
          Strength {r.strength[p.me]} vs {r.strength[them]} (rating plus chemistry)
        </p>
        <Streak />
        <div className="row center wrap">
          <button className="btn go big" onClick={p.onRematch} autoFocus>
            Rematch
          </button>
          <button className="btn big" onClick={p.onLeave}>
            {p.leaveLabel ?? "Change XI"}
          </button>
        </div>
        {p.note && <p className="muted small">{p.note}</p>}
      </section>
      <FullTime bs={bs} formation={XI_FORMATION} result={result} />
    </div>
  );
}

/** The big moment: pays the pending match (once) and makes some noise. */
function Final({ won, prize }: { won: boolean; prize: number }) {
  useEffect(() => {
    useGame.getState().xiSettle();
    sfx(won ? "win" : "lose");
    if (won) setTimeout(() => sfx("coin"), 500);
  }, []);
  return (
    <motion.section
      className={`xi-final ${won ? "win" : "lose"}`}
      role="status"
      initial={{ scale: 0.4, opacity: 0, rotate: won ? -6 : 0 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 160, damping: 12 }}
    >
      {won && <Confetti color="#ffcf4a" n={90} />}
      <span className="eyebrow">Full time</span>
      <h1>{won ? "You win!" : "Defeat"}</h1>
      <motion.b
        className="xi-prize num"
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5 }}
      >
        {won ? (
          <>
            <Coin /> +{prize.toLocaleString()}
          </>
        ) : (
          "No coins this time"
        )}
      </motion.b>
    </motion.section>
  );
}

/** Before kick-off: the two XIs meet position by position, both cards flip, the better one takes the duel. */
function FaceOff({ names, teams, onDone }: { names: [string, string]; teams: [Team, Team]; onDone: () => void }) {
  const duels = useMemo(
    () =>
      DUEL_ORDER.map((id) => {
        const slot = XI_SLOTS.find((s) => s.id === id)!,
          a = card(teams[0][id]),
          b = card(teams[1][id]);
        const ra = playsAt(a, slot.pos),
          rb = playsAt(b, slot.pos);
        return { slot, a, b, ra, rb, w: ra > rb ? 0 : rb > ra ? 1 : -1 };
      }),
    [teams],
  );
  const [step, setStep] = useState(0); // duels revealed so far
  const top = useScrollTo<HTMLElement>(0);
  const done = step >= duels.length;
  useEffect(() => {
    const t = setTimeout(
      () => {
        if (done) onDone();
        else {
          setStep(step + 1);
          sfx("flip");
        }
      },
      done ? 2600 : step ? 900 : 600,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  const tally = [0, 1].map((s) => duels.slice(0, step).filter((d) => d.w === s).length);
  const cur = duels[step - 1];
  return (
    <section className="panel xi-faceoff" ref={top}>
      <span className="eyebrow">Line-up face-off</span>
      <div className="xi-fohead">
        <b className="p0">{names[0]}</b>
        <span className="num" aria-live="polite">
          {tally[0]} – {tally[1]}
        </span>
        <b className="p1">{names[1]}</b>
      </div>
      <div className="xi-spot">
        {cur ? (
          <>
            {([0, 1] as const).map((s) => (
              <motion.div
                key={`${step}${s}`}
                className={`xi-duelcard p${s} ${cur.w === s ? "won" : cur.w === -1 ? "" : "lost"}`}
                initial={{ rotateY: 90, opacity: 0 }}
                animate={{ rotateY: 0, opacity: 1 }}
                transition={{ delay: s * 0.12, duration: 0.35 }}
              >
                <CardView card={s ? cur.b : cur.a} size="md" tilt={false} />
                <b className="num">{s ? cur.rb : cur.ra}</b>
              </motion.div>
            ))}
            <span className="xi-dpos" style={{ order: 1 }}>
              {cur.slot.pos}
              <small>{cur.w === -1 ? "Even" : `${names[cur.w]} edge it`}</small>
            </span>
          </>
        ) : (
          <span className="xi-back" aria-hidden="true">
            TW
          </span>
        )}
      </div>
      <ol className="xi-duels" aria-label="Position duels">
        {duels.map((d, i) => (
          <li key={d.slot.id} className={i < step ? `on w${d.w}` : ""}>
            <span className="num">{i < step ? d.ra : "?"}</span>
            <em>{d.slot.pos}</em>
            <span className="num">{i < step ? d.rb : "?"}</span>
          </li>
        ))}
      </ol>
      {done && (
        <p className="xi-verdict">
          {tally[0] === tally[1]
            ? "Dead even on paper."
            : `${names[tally[0] > tally[1] ? 0 : 1]} win the line-up battle ${Math.max(...tally)}–${Math.min(...tally)}.`}{" "}
          Now it's on the pitch.
        </p>
      )}
      <div className="row center">
        <button className="btn go big" onClick={onDone}>
          {done ? "Kick off" : "Skip to kick-off"}
        </button>
      </div>
    </section>
  );
}

/* ── vs AI ── */
function AIGame({ onLeave }: { onLeave: () => void }) {
  const { team } = useMyXI();
  const streak = useGame((g) => g.xiStreak);
  const name = (useGame((s) => s.profile.name) || "You").slice(0, 14);
  const [m, setM] = useState(() => {
    const seed = newSeed(),
      rand = mulberry32(seed);
    return {
      mine: team,
      rival: RIVALS[Math.floor(rand() * RIVALS.length)],
      ai: aiXI(xiSquad(team).rating, rand, !!team.mgr, ROUND_SKILL[Math.min(3, streak)]),
      seed,
    };
  });
  if (!isFull(m.mine)) return null; // shortcut: the lobby only starts with a full XI; guards a stale tab
  return (
    <Match
      key={m.seed}
      names={[name, m.rival]}
      teams={[m.mine, m.ai]}
      seed={m.seed}
      me={0}
      online={false}
      id={`ai-${m.seed}`}
      onRematch={() => setM({ ...m, seed: newSeed() })}
      onLeave={onLeave}
      note={`Rematch: same ${m.rival} XI, new match.`}
    />
  );
}

/* ── online ── */
interface XRoom {
  names: [string, string];
  teams: [Team | null, Team | null];
  round: number;
  seed: number | null;
}
type Msg =
  | { t: "hello"; name: string }
  | { t: "state"; s: XRoom; n: number }
  | { t: "ready"; team: Team | null }
  | { t: "rematch"; round: number };
const validRoom = (s: XRoom | undefined): s is XRoom =>
  !!s &&
  Array.isArray(s.names) &&
  s.names.length === 2 &&
  s.names.every((x) => typeof x === "string") &&
  Array.isArray(s.teams) &&
  typeof s.round === "number" &&
  s.teams.length === 2 &&
  s.teams.every((t) => t === null || validTeam(t)) &&
  (s.seed === null || typeof s.seed === "number");
const same = (a: Team | null, b: Team | null) => JSON.stringify(a) === JSON.stringify(b);

function Online({
  role,
  code,
  onLeave,
  goPacks,
}: {
  role: "host" | "guest";
  code: string;
  onLeave: () => void;
  goPacks: () => void;
}) {
  const myName = (useGame((s) => s.profile.name) || (role === "host" ? "Host" : "Guest")).slice(0, 14);
  const { team, players } = useMyXI();
  const me = role === "host" ? 0 : 1;
  const [st, setSt] = useState<XRoom | null>(
    role === "host" ? { names: [myName, ""], teams: [null, null], round: 0, seed: null } : null,
  );
  const stRef = useRef(st);
  stRef.current = st;
  const teamRef = useRef(team);
  teamRef.current = team;
  /** host only: change the room; once both XIs are in, roll the match seed */
  const apply = (f: (s: XRoom) => XRoom) => {
    const s = stRef.current;
    if (!s) return;
    let n = f(s);
    if (n.teams[0] && n.teams[1] && n.seed === null) n = { ...n, seed: newSeed() };
    stRef.current = n;
    setSt(n);
  };
  /** host only: leave a finished round (if it still is the current one) for the next, ready or not */
  const next = (round: number, meReady: boolean, guestAsked = false) =>
    apply((s) => {
      const b: XRoom =
        s.round === round && s.seed !== null ? { ...s, round: s.round + 1, teams: [null, null], seed: null } : s;
      if (guestAsked || b.seed !== null) return b;
      return { ...b, teams: [meReady ? teamRef.current : null, b.teams[1]] };
    });
  const last = useRef(0);
  const roomRef = useRef<{ send: (m: Msg) => void } | null>(null);
  const room = useRoom<Msg>(
    role,
    code,
    (m) => {
      if (role === "guest") {
        if (m.t === "state" && m.n > last.current && validRoom(m.s)) {
          last.current = m.n;
          setSt(m.s);
        }
        return;
      }
      if (m.t === "hello")
        apply((s) => (s.names[1] ? s : { ...s, names: [s.names[0], String(m.name ?? "").slice(0, 14) || "Guest"] }));
      if (m.t === "ready" && (m.team === null || validTeam(m.team)))
        apply((s) => (s.seed === null ? { ...s, teams: [s.teams[0], m.team] } : s));
      if (m.t === "rematch" && typeof m.round === "number") next(m.round, false, true);
    },
    () => {
      if (role === "guest") roomRef.current?.send({ t: "hello", name: myName });
    },
  );
  roomRef.current = room;

  // host: send the whole room on every change, plus a heartbeat (the relay only keeps the newest)
  const n = useRef(0);
  useEffect(() => {
    if (role !== "host" || room.status !== "connected") return;
    const send = () => stRef.current && roomRef.current?.send({ t: "state", s: stRef.current, n: ++n.current });
    send();
    const id = setInterval(send, 2000);
    return () => clearInterval(id);
  }, [st, room.status]);
  // guest: say hello until the room arrives
  useEffect(() => {
    if (role !== "guest" || st || room.status !== "connected") return;
    const id = setInterval(() => roomRef.current?.send({ t: "hello", name: myName }), 2000);
    return () => clearInterval(id);
  }, [!!st, room.status]);

  // the match being watched here: kept until you leave it, even when the room moves on to a rematch
  const [show, setShow] = useState<{
    round: number;
    seed: number;
    names: [string, string];
    teams: [Team, Team];
  } | null>(null);
  const shown = useRef(-1);
  useEffect(() => {
    if (st && st.seed !== null && st.teams[0] && st.teams[1] && st.round !== shown.current) {
      shown.current = st.round;
      setShow({ round: st.round, seed: st.seed, names: st.names, teams: [st.teams[0], st.teams[1]] });
      sfx("whistle");
    }
  }, [st]);

  // guest: what we want the host to hold for us; resent until the room shows it (messages can drop on the relay)
  const [want, setWant] = useState<Team | null>(null);
  const finished = !!st && st.seed !== null && st.round === shown.current; // back from a match the room hasn't left yet
  useEffect(() => {
    if (role !== "guest" || !st || show) return;
    const msg: Msg | null = finished
      ? { t: "rematch", round: st.round }
      : st.seed === null && !same(st.teams[1], want)
        ? { t: "ready", team: want }
        : null;
    if (!msg) return;
    roomRef.current?.send(msg);
    const id = setInterval(() => roomRef.current?.send(msg), 1500);
    return () => clearInterval(id);
  }, [st, want, show, finished]);

  const back = (ready: boolean) => {
    if (!show) return;
    if (role === "host") next(show.round, ready);
    else setWant(ready ? team : null);
    setShow(null);
  };
  if (show)
    return (
      <>
        {room.status !== "connected" && (
          <Banner text={role === "host" ? "Your friend disconnected." : "Lost connection to the host."} />
        )}
        <Match
          key={show.round}
          names={show.names}
          teams={show.teams}
          seed={show.seed}
          me={me}
          online
          id={`on-${room.code}-${show.round}-${show.seed}`}
          onRematch={() => back(true)}
          onLeave={() => back(false)}
          note="Rematch keeps your XI; the match starts when you're both ready."
        />
      </>
    );

  const full = isFull(team);
  const mineReady = role === "host" ? !!st?.teams[0] : !!want;
  const them = st ? st.names[1 - me] : "",
    theirReady = !!st?.teams[1 - me];
  const toggle = () => {
    if (role === "host") apply((s) => (s.seed === null ? { ...s, teams: [s.teams[0] ? null : team, s.teams[1]] } : s));
    else setWant(want ? null : team);
    sfx("tap");
  };
  const connected = room.status === "connected";
  return (
    <>
      {st && !connected && room.status !== "waiting" && (
        <Banner text={role === "host" ? "Your friend disconnected." : "Lost connection to the host."} />
      )}
      <NetBadge via={room.via} />
      <div className="xi-wrap">
        <Picker locked={mineReady} />
        <aside className="panel xi-side">
          <span className="eyebrow">Online · win {PRIZE.online.toLocaleString()} coins</span>
          {room.status === "error" ? (
            <>
              <h2>{role === "host" ? "Couldn't open a room" : "Couldn't join"}</h2>
              <p className="muted">{room.error}</p>
            </>
          ) : role === "host" ? (
            room.code ? (
              <InviteBox code={room.code} name={myName} joined={!!st?.names[1]} />
            ) : (
              <h2>Opening room…</h2>
            )
          ) : (
            <h2>{st ? `Room ${code}` : connected ? "Connected! Waiting for the host…" : `Joining ${code}…`}</h2>
          )}
          <XIStats team={team} />
          <ManagerBox team={team} locked={mineReady} />
          {st && (
            <ul className="xi-ready">
              <li className={mineReady ? "ok" : ""}>
                <b>{myName} (you)</b>
                <span>{mineReady ? "Ready ✓" : "Picking XI"}</span>
              </li>
              <li className={theirReady ? "ok" : ""}>
                <b>{them || "Your friend"}</b>
                <span>{!them ? "Not here yet" : finished ? "Finished" : theirReady ? "Ready ✓" : "Picking XI"}</span>
              </li>
            </ul>
          )}
          {finished && <p className="muted small">Waiting for the room to start the next match…</p>}
          <button
            className={`btn big ${mineReady ? "" : "go"}`}
            disabled={!st || finished || (!full && !mineReady)}
            onClick={toggle}
          >
            {mineReady ? "Not ready (change XI)" : "Ready"}
          </button>
          {players < 11 ? (
            <p className="muted small">
              You need 11 different players to play.{" "}
              <button className="btn" onClick={goPacks}>
                Open packs
              </button>
            </p>
          ) : (
            !full && <p className="muted small">Fill all 11 slots to get ready.</p>
          )}
          <button className="btn" onClick={onLeave}>
            Leave room
          </button>
        </aside>
      </div>
    </>
  );
}

function InviteBox({ code, name, joined }: { code: string; name: string; joined: boolean }) {
  const [done, setDone] = useState(""),
    url = `${location.origin}/#xi=${code}`;
  const text = `⚽ ${name} challenges you: my XI vs your XI in the Transfer Window. Winner takes ${PRIZE.online.toLocaleString()} coins:`;
  return (
    <>
      <p className="muted">
        {joined ? "Friend joined. Pick your XIs and get ready." : "Send this code to your friend"}
      </p>
      <button
        className="roomcode num"
        onClick={() => {
          navigator.clipboard?.writeText(code);
          setDone("Code copied");
        }}
        title="Copy"
      >
        {code}
      </button>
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
      </div>
      {done && <span className="muted small">{done}</span>}
    </>
  );
}

/* Six-a-side Showdown (Quiz tab): a country and a position come up, both sides name a player who fits, then the numbers drop.
   Online: the host's device keeps the game and sends it whole, like the auction; the guest only sends picks. */
import { ROUND_SKILL } from "../engine/draft";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  CATS,
  DUEL_PRIZE,
  LINE_NAME,
  MISS,
  NAMES,
  ROUND_SECONDS,
  SLOTS,
  autoName,
  byName,
  newDuel,
  pick,
  problem,
  roundsDone,
  show,
  total,
  validDuel,
  winner,
  type CatId,
  type Duel,
} from "../engine/showdown";
import { suggest } from "../data/careers";
import { CardView, Flag, cutUrl } from "../ui/CardView";
import { Confetti } from "../ui/PackOpening";
import { Coin, sfx, toast, useScrollTo } from "../ui/kit";
import { useRoom } from "../net/room";
import { useGame } from "../store";
import { Banner, NetBadge, shareOut } from "./Auction";

type Mode = null | { kind: "ai" | "local" | "host"; cat: CatId } | { kind: "guest"; code: string };
type Side = 0 | 1;
const RIVALS = ["Marco Vella", "Lena Okafor", "Ivo Brandt", "Rui Tavares", "Sofia Lind", "Kenji Mori"];
const REVEAL_MS = 2600;
const useName = (fallback: string) => (useGame((s) => s.profile.name) || fallback).slice(0, 14);

export default function Showdown({ code }: { code?: string }) {
  const [mode, setMode] = useState<Mode>(code ? { kind: "guest", code } : null);
  const leave = () => setMode(null);
  if (!mode) return <Lobby onGo={setMode} />;
  if (mode.kind === "host" || mode.kind === "guest")
    return (
      <Online
        role={mode.kind}
        code={mode.kind === "guest" ? mode.code : ""}
        cat={mode.kind === "host" ? mode.cat : "speed"}
        onLeave={leave}
      />
    );
  return <Offline kind={mode.kind} cat={mode.cat} onLeave={leave} />;
}

function Lobby({ onGo }: { onGo: (m: Mode) => void }) {
  const [cat, setCat] = useState<CatId>("speed"),
    [code, setCode] = useState("");
  const join = () => code.length === 4 && onGo({ kind: "guest", code });
  return (
    <section className="panel sd-lobby">
      <h2>Six-a-side Showdown</h2>
      <p className="muted">
        A country comes up. Name a player from it before the clock runs out. No answer means 0 for that spot. Numbers
        stay hidden until you've both picked, and the best six-player total wins.
      </p>
      <div className="sd-cats" role="radiogroup" aria-label="What wins">
        {(Object.keys(CATS) as CatId[]).map((c) => (
          <button
            key={c}
            role="radio"
            aria-checked={cat === c}
            className={cat === c ? "on" : ""}
            onClick={() => {
              setCat(c);
              sfx("tap");
            }}
          >
            <b>{CATS[c].title}</b>
            <small>{CATS[c].ask}</small>
          </button>
        ))}
      </div>
      <div className="row wrap">
        <button className="btn go big" onClick={() => onGo({ kind: "host", cat })}>
          Challenge a friend{" "}
          <small>
            <Coin /> {DUEL_PRIZE.online.toLocaleString()}
          </small>
        </button>
        <button className="btn big" onClick={() => onGo({ kind: "ai", cat })}>
          Play vs AI{" "}
          <small>
            <Coin /> {DUEL_PRIZE.ai.toLocaleString()}
          </small>
        </button>
        <button className="btn big" onClick={() => onGo({ kind: "local", cat })}>
          2 players, 1 device
        </button>
      </div>
      <div className="herojoin">
        <span>Got a code?</span>
        <input
          className="codein"
          placeholder="CODE"
          aria-label="Showdown room code"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && join()}
        />
        <button className="btn go" disabled={code.length !== 4} onClick={join}>
          Join
        </button>
      </div>
    </section>
  );
}

function Offline({ kind, cat, onLeave }: { kind: "ai" | "local"; cat: CatId; onLeave: () => void }) {
  const name = useName(kind === "ai" ? "You" : "Player 1");
  const [d, setD] = useState(() =>
    newDuel(cat, [name, kind === "ai" ? RIVALS[Math.floor(Math.random() * RIVALS.length)] : "Player 2"], Math.random),
  );
  const onPick = (side: Side, round: number, n: string) =>
    setD((x) => {
      const y = pick(x, side, round, n);
      return kind === "ai" && y !== x
        ? pick(y, 1, round, autoName(y, 1, Math.random, ROUND_SKILL[Math.min(3, y.game - 1)]))
        : y;
    });
  return (
    <Board
      key={d.game}
      d={d}
      mine={kind === "ai" ? [0] : [0, 1]}
      prize={kind === "ai" ? DUEL_PRIZE.ai : 0}
      onPick={onPick}
      onAgain={() => setD(newDuel(cat, d.names, Math.random, d.game + 1))}
      onLeave={onLeave}
    />
  );
}

type Msg =
  | { t: "state"; d: Duel; n: number }
  | { t: "hello"; name: string }
  | { t: "pick"; game: number; round: number; name: string }
  | { t: "again"; game: number };
function Online({
  role,
  code,
  cat,
  onLeave,
}: {
  role: "host" | "guest";
  code: string;
  cat: CatId;
  onLeave: () => void;
}) {
  const me: Side = role === "host" ? 0 : 1,
    name = useName(role === "host" ? "Host" : "Guest");
  const [d, setD] = useState<Duel | null>(null);
  const [want, setWant] = useState<Msg | null>(null); // guest: what we asked for; resent until the host's game shows it
  const last = useRef(0),
    n = useRef(0),
    send = useRef<(m: Msg) => void>(() => {});
  const again = (game: number) =>
    setD((x) =>
      x && x.game === game && roundsDone(x) === SLOTS.length ? newDuel(x.cat, x.names, Math.random, game + 1) : x,
    );
  const room = useRoom<Msg>(role, code, (m) => {
    if (role === "guest") {
      if (m.t === "state" && m.n > last.current && validDuel(m.d)) {
        last.current = m.n;
        setD(m.d);
      }
      return;
    }
    if (m.t === "hello")
      setD((x) => x ?? newDuel(cat, [name, String(m.name ?? "").slice(0, 14) || "Guest"], Math.random));
    if (m.t === "pick") setD((x) => (x && x.game === m.game ? pick(x, 1, m.round, String(m.name)) : x));
    if (m.t === "again") again(m.game);
  });
  send.current = room.send;
  const on = room.status === "connected";
  useEffect(() => {
    // host: the whole game on every change, plus a heartbeat
    if (role !== "host" || !on || !d) return;
    const go = () => send.current({ t: "state", d, n: ++n.current });
    go();
    const id = setInterval(go, 2000);
    return () => clearInterval(id);
  }, [d, on]);
  const landed =
    !want ||
    (!!d &&
      (want.t === "pick"
        ? d.game !== want.game || d.picks[1].length > want.round
        : want.t === "again"
          ? d.game > want.game
          : true));
  useEffect(() => {
    if (role !== "guest" || !on) return;
    const msg: Msg | null = !d ? { t: "hello", name } : landed ? null : want;
    if (!msg) return;
    send.current(msg);
    const id = setInterval(() => send.current(msg), 1500);
    return () => clearInterval(id);
  }, [on, !!d, want, landed]);
  if (!d)
    return (
      <section className="panel sd-lobby sd-wait">
        {room.status === "error" ? (
          <>
            <h2>Couldn't connect</h2>
            <p className="muted">{room.error}</p>
          </>
        ) : role === "guest" ? (
          <h2>Joining {code}…</h2>
        ) : !room.code ? (
          <h2>Opening room…</h2>
        ) : (
          <Invite
            code={room.code}
            link="duel"
            text={`⚽ ${name} challenges you to a Six-a-side Showdown: ${CATS[cat].ask.toLowerCase()}!`}
          />
        )}
        <button className="btn" onClick={onLeave}>
          Leave
        </button>
      </section>
    );
  // the guest's own pick shows as locked in right away, before the host confirms it
  const view = role === "guest" && want?.t === "pick" && want.game === d.game ? pick(d, 1, want.round, want.name) : d;
  return (
    <>
      {!on && <Banner text={role === "host" ? "Your friend disconnected." : "Lost connection to the host."} />}
      <NetBadge via={room.via} />
      <Board
        key={d.game}
        d={view}
        mine={[me]}
        prize={DUEL_PRIZE.online}
        onLeave={onLeave}
        onPick={(side, round, nm) =>
          role === "host"
            ? setD((x) => x && pick(x, side, round, nm))
            : setWant({ t: "pick", game: d.game, round, name: nm })
        }
        onAgain={() => (role === "host" ? again(d.game) : setWant({ t: "again", game: d.game }))}
      />
    </>
  );
}
export function Invite({ code, link, text }: { code: string; link: "duel" | "who" | "cxi" | "pb"; text: string }) {
  const [done, setDone] = useState(""),
    url = `${location.origin}/#${link}=${code}`;
  return (
    <>
      <p className="muted">Send this code to your friend</p>
      <button
        className="roomcode num"
        title="Copy"
        onClick={() => {
          navigator.clipboard?.writeText(code);
          setDone("Code copied");
        }}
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

/* ── the game, on any device ── */
interface BoardProps {
  d: Duel;
  mine: Side[];
  prize: number;
  onPick: (side: Side, round: number, name: string) => void;
  onAgain: () => void;
  onLeave: () => void;
}
function Board({ d, mine, prize, onPick, onAgain, onLeave }: BoardProps) {
  const [seen, setSeen] = useState(() => roundsDone(d)); // rounds whose numbers have been shown
  const done = roundsDone(d),
    revealing = done > seen,
    over = seen === SLOTS.length,
    cat = CATS[d.cat];
  const shown = revealing ? seen + 1 : seen,
    prompt = d.prompts[Math.min(seen, SLOTS.length - 1)];
  const turn = over || revealing ? undefined : mine.find((s) => d.picks[s].length === seen); // whose pick this device is waiting for
  const tot = ([0, 1] as const).map((s) => total(d, s, shown)),
    win = winner(d);
  useEffect(() => {
    if (!revealing) return;
    sfx("boom");
    const t = setTimeout(() => setSeen((x) => x + 1), REVEAL_MS);
    return () => clearTimeout(t);
  }, [revealing, seen]);
  const top = useScrollTo<HTMLElement>(seen);
  const iWon = mine.length === 1 && win === mine[0],
    paid = useRef(false);
  useEffect(() => {
    if (!over || paid.current) return;
    paid.current = true;
    sfx(mine.length === 2 || iWon ? "win" : "lose");
    if (iWon && prize) toast(useGame.getState().grant({ kind: "coins", n: prize }));
  }, [over]);
  return (
    <section className="sd" ref={top}>
      <header className="sd-head">
        {([0, 1] as const).map((s) => (
          <div key={s} className={`sd-tot p${s} ${shown && tot[s] > tot[1 - s] ? "lead" : ""}`}>
            <span>{d.names[s]}</span>
            <b className="num" aria-live="polite">
              {show(d.cat, tot[s])}
            </b>
            <small>{cat.unit}</small>
          </div>
        ))}
        <h2>{cat.ask}</h2>
      </header>
      <div className="sd-pitches">
        {([0, 1] as const).map((s) => (
          <div key={s} className={`sd-pitch p${s}`}>
            {SLOTS.map((sl, i) => {
              const nm = d.picks[s][i],
                c = nm && i < shown ? byName(nm) : undefined,
                cut = c && cutUrl(c);
              return (
                <div
                  key={i}
                  className={`sd-slot ${i === seen && !over ? "now" : ""}`}
                  style={{ left: `${sl.x}%`, top: `${sl.y}%` }}
                >
                  {c ? (
                    <motion.div
                      className="sd-man"
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 220, damping: 16 }}
                    >
                      {cut ? <img src={cut} alt="" /> : <CardView card={c} size="xs" tilt={false} />}
                      <b>{c.short}</b>
                      <em className="num">{show(d.cat, cat.of(c))}</em>
                    </motion.div>
                  ) : (
                    <span className={`sd-empty ${nm === MISS && i < shown ? "miss" : ""}`}>
                      {nm === MISS && i < shown ? (
                        <>
                          0<small>No answer</small>
                        </>
                      ) : nm !== undefined ? (
                        "✓"
                      ) : (
                        sl.line
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {!over && (
          <motion.div
            key={seen}
            className="sd-flag"
            initial={{ rotateY: 180, scale: 0.5 }}
            animate={{ rotateY: 0, scale: 1 }}
          >
            <Flag nation={prompt.nation} />
          </motion.div>
        )}
      </div>
      {over ? (
        <div className="panel sd-end" role="status">
          {(iWon || mine.length === 2) && win !== -1 && <Confetti color="#ffcf4a" n={70} />}
          <h2>
            {win === -1 ? "Dead level!" : mine.length === 2 ? `${d.names[win]} wins!` : iWon ? "You win!" : "Beaten"}
          </h2>
          <p className="muted">
            {win === -1 ? "Same total. Run it back." : `Won by ${show(d.cat, Math.abs(tot[0] - tot[1]))} ${cat.unit}.`}
            {iWon && prize > 0 && ` +${prize.toLocaleString()} coins.`}
          </p>
          <div className="row center wrap">
            <button className="btn go big" onClick={onAgain} autoFocus>
              Play again
            </button>
            <button className="btn big" onClick={onLeave}>
              Change game
            </button>
          </div>
          <p className="muted small">Numbers are this game's own ratings, not official measurements.</p>
        </div>
      ) : (
        <div className="panel sd-ask">
          <p className="sd-prompt">
            Round {seen + 1} of {SLOTS.length}: name a <b>{LINE_NAME[prompt.line]}</b> from <b>{prompt.nation}</b>
          </p>
          {turn !== undefined ? (
            <Pick
              key={`${seen}${turn}`}
              d={d}
              side={turn}
              who={mine.length === 2 ? d.names[turn] : ""}
              onPick={(n) => onPick(turn, seen, n)}
            />
          ) : (
            <p className="muted" role="status">
              {revealing ? "Numbers in…" : `Locked in. Waiting for ${d.names[1 - mine[0]]}…`}
            </p>
          )}
          <button className="btn ghost" onClick={onLeave}>
            Leave game
          </button>
        </div>
      )}
    </section>
  );
}

function Pick({ d, side, who, onPick }: { d: Duel; side: Side; who: string; onPick: (n: string) => void }) {
  const [q, setQ] = useState(""),
    [err, setErr] = useState(""),
    [at, setAt] = useState(0),
    [left, setLeft] = useState(ROUND_SECONDS),
    lid = useId();
  const list = useMemo(() => suggest(q, NAMES, 5), [q]);
  const go = (n: string) => {
    const p = problem(d, side, n);
    if (p) {
      setErr(p);
      setQ("");
      setAt(0);
      sfx("tap");
    } else {
      sfx("flip");
      onPick(n);
    }
  };
  useEffect(() => {
    const end = Date.now() + ROUND_SECONDS * 1000,
      id = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!left) {
      sfx("lose");
      onPick(MISS);
    } else if (left <= 5) sfx("beat");
  }, [left]); // out of time: empty slot, 0 points
  return (
    <form
      className="sd-pick"
      onSubmit={(e) => {
        e.preventDefault();
        if (list[at]) go(list[at]);
        else if (q.trim()) setErr("No player by that name in the game");
      }}
    >
      <b className={`sd-clock num ${left <= 5 ? "hot" : ""}`} role="timer" aria-label={`${left} seconds left`}>
        {left}
      </b>
      <div className="qcombo">
        <input
          value={q}
          autoFocus
          autoComplete="off"
          placeholder={who ? `${who}: type a player` : "Type a player"}
          aria-label="Player name"
          role="combobox"
          aria-expanded={list.length > 0}
          aria-controls={lid}
          aria-activedescendant={list.length ? `${lid}${at}` : undefined}
          onChange={(e) => {
            setQ(e.target.value);
            setErr("");
            setAt(0);
          }}
          onKeyDown={(e) => {
            const k = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
            if (k && list.length) {
              e.preventDefault();
              setAt((at + k + list.length) % list.length);
            }
          }}
        />
        {list.length > 0 && (
          <ul className="qlist" id={lid} role="listbox">
            {list.map((n, i) => (
              <li
                key={n}
                id={`${lid}${i}`}
                role="option"
                aria-selected={i === at}
                className={i === at ? "on" : ""}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(n);
                }}
              >
                {n}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button className="btn go big" disabled={!list.length}>
        Lock in
      </button>
      {err && (
        <p className="sd-err" role="alert">
          {err}. Try another.
        </p>
      )}
    </form>
  );
}

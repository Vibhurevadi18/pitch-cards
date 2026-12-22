/* Who's this? 1v1 online. The host's device keeps the game and sends it whole; the guest only sends guesses. */
import { useEffect, useRef, useState } from "react";
import {
  CLUES,
  ROUNDS,
  ROUND_SECONDS,
  TRIES,
  careerAt,
  endRound,
  guess,
  isOver,
  newRace,
  score,
  tried,
  validRace,
  winner,
  type Race,
  type Side,
} from "../engine/who";
import { DUEL_PRIZE } from "../engine/showdown";
import { CareerBoard, GuessBox } from "../ui/CareerBoard";
import { Confetti } from "../ui/PackOpening";
import { sfx, toast, useScrollTo } from "../ui/kit";
import { useRoom } from "../net/room";
import { useGame } from "../store";
import { Banner, NetBadge } from "./Auction";
import { Invite } from "./Showdown";

export interface Duel {
  role: "host" | "guest";
  code: string;
}
type Msg =
  | { t: "state"; r: Race; n: number }
  | { t: "hello"; name: string }
  | { t: "guess"; game: number; round: number; name: string }
  | { t: "again"; game: number };
const REVEAL_MS = 4000;

export default function WhoDuel({ role, code, onLeave }: Duel & { onLeave: () => void }) {
  const me: Side = role === "host" ? 0 : 1,
    name = (useGame((s) => s.profile.name) || (role === "host" ? "Host" : "Guest")).slice(0, 14);
  const [r, setR] = useState<Race | null>(null),
    [want, setWant] = useState<Msg | null>(null); // guest: resent until the host's game shows it
  const last = useRef(0),
    n = useRef(0),
    send = useRef<(m: Msg) => void>(() => {});
  const again = (game: number) =>
    setR((x) => (x && x.game === game && isOver(x) ? newRace(x.names, Math.random, game + 1, x.players) : x));
  const room = useRoom<Msg>(role, code, (m) => {
    if (role === "guest") {
      if (m.t === "state" && m.n > last.current && validRace(m.r)) {
        last.current = m.n;
        setR(m.r);
      }
      return;
    }
    if (m.t === "hello") setR((x) => x ?? newRace([name, String(m.name ?? "").slice(0, 14) || "Guest"], Math.random));
    if (m.t === "guess") setR((x) => (x && x.game === m.game ? guess(x, 1, m.round, String(m.name).slice(0, 40)) : x));
    if (m.t === "again") again(m.game);
  });
  send.current = room.send;
  const on = room.status === "connected";
  useEffect(() => {
    // host: the whole game on every change, plus a heartbeat
    if (role !== "host" || !on || !r) return;
    const go = () => send.current({ t: "state", r, n: ++n.current });
    go();
    const id = setInterval(go, 2000);
    return () => clearInterval(id);
  }, [r, on]);
  const landed =
    !want ||
    (!!r &&
      (want.t === "guess"
        ? r.game !== want.game || r.results.length > want.round || tried(r, 1, want.name)
        : want.t === "again"
          ? r.game > want.game
          : true));
  useEffect(() => {
    if (role !== "guest" || !on) return;
    const msg: Msg | null = !r ? { t: "hello", name } : landed ? null : want;
    if (!msg) return;
    send.current(msg);
    const id = setInterval(() => send.current(msg), 1500);
    return () => clearInterval(id);
  }, [on, !!r, want, landed]);
  if (!r)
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
            link="who"
            text={`⚽ ${name} challenges you to Who's this? First to name the player wins.`}
          />
        )}
        <button className="btn" onClick={onLeave}>
          Leave
        </button>
      </section>
    );
  return (
    <>
      {!on && <Banner text={role === "host" ? "Your friend disconnected." : "Lost connection to the host."} />}
      <NetBadge via={room.via} />
      <Game
        key={r.game}
        r={r}
        me={me}
        onLeave={onLeave}
        onGuess={(round, g) =>
          role === "host"
            ? setR((x) => x && guess(x, 0, round, g))
            : setWant({ t: "guess", game: r.game, round, name: g.slice(0, 40) })
        }
        onTimeout={(round) => role === "host" && setR((x) => x && endRound(x, round, -1))}
        onAgain={() => (role === "host" ? again(r.game) : setWant({ t: "again", game: r.game }))}
      />
    </>
  );
}

function Game({
  r,
  me,
  onGuess,
  onTimeout,
  onAgain,
  onLeave,
}: {
  r: Race;
  me: Side;
  onGuess: (round: number, g: string) => void;
  onTimeout: (round: number) => void;
  onAgain: () => void;
  onLeave: () => void;
}) {
  const [seen, setSeen] = useState(() => r.results.length),
    [t, setT] = useState(0); // rounds whose answer has been shown; seconds into this one
  const revealing = r.results.length > seen,
    over = seen === ROUNDS,
    round = Math.min(seen, ROUNDS - 1),
    shown = seen + (revealing ? 1 : 0);
  const p = careerAt(r, round),
    got = r.results[round],
    wrong = revealing || over ? [] : r.wrong[me],
    left = TRIES - wrong.length,
    them = r.names[1 - me];
  useEffect(() => {
    if (!revealing) return;
    sfx(r.results[seen] === me ? "coin" : "lose");
    const id = setTimeout(() => {
      setT(0);
      setSeen((x) => x + 1);
    }, REVEAL_MS);
    return () => clearTimeout(id);
  }, [revealing, seen]);
  useEffect(() => {
    if (revealing || over) return;
    const t0 = Date.now(),
      id = setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000);
        setT(s);
        if (s >= ROUND_SECONDS) onTimeout(seen);
      }, 250);
    return () => clearInterval(id);
  }, [revealing, over, seen]);
  const win = winner(r),
    paid = useRef(false);
  useEffect(() => {
    if (!over || paid.current) return;
    paid.current = true;
    sfx(win === me ? "win" : "lose");
    if (win === me) toast(useGame.getState().grant({ kind: "coins", n: DUEL_PRIZE.online }));
  }, [over]);
  const top = useScrollTo<HTMLElement>(seen);
  const clock = Math.max(0, ROUND_SECONDS - t);
  return (
    <section className="panel quiz" ref={top}>
      <header className="sd-head">
        {([0, 1] as const).map((s) => (
          <div key={s} className={`sd-tot p${s} ${score(r, s, shown) > score(r, s ? 0 : 1, shown) ? "lead" : ""}`}>
            <span>{r.names[s]}</span>
            <b className="num" aria-live="polite">
              {score(r, s, shown)}
            </b>
          </div>
        ))}
        <h2>{over ? "Full time" : `Round ${seen + 1} of ${ROUNDS}`}</h2>
      </header>
      {over ? (
        <div className="sd-end" role="status">
          {win === me && <Confetti color="#ffcf4a" n={70} />}
          <h2>{win === -1 ? "Dead level!" : win === me ? "You win!" : `${them} wins`}</h2>
          <p className="muted">{win === me ? `+${DUEL_PRIZE.online.toLocaleString()} coins.` : "Run it back?"}</p>
          <div className="row center wrap">
            <button className="btn go big" onClick={onAgain} autoFocus>
              Play again
            </button>
            <button className="btn big" onClick={onLeave}>
              Leave
            </button>
          </div>
        </div>
      ) : (
        <>
          <CareerBoard key={seen} p={p} over={revealing} initials={t >= CLUES.initials} clubs={t >= CLUES.clubs} />
          {wrong.length > 0 && (
            <div className="hints">
              {wrong.map((w) => (
                <span key={w} className="pill wrong">
                  ✗ {w}
                </span>
              ))}
            </div>
          )}
          {revealing ? (
            <div className="qend" role="status">
              <b className={got === me ? "won" : "lost"}>
                {got === me ? "You got it!" : got === -1 ? "Nobody got it." : `${them} got it.`} {p.name}
              </b>
            </div>
          ) : (
            <>
              <div className="whoclock">
                <b
                  className={`sd-clock num ${clock <= 5 ? "hot" : ""}`}
                  role="timer"
                  aria-label={`${clock} seconds left`}
                >
                  {clock}
                </b>
                <span className="muted small">
                  {t < CLUES.initials
                    ? `Initials in ${CLUES.initials - t}s`
                    : t < CLUES.clubs
                      ? `Club names in ${CLUES.clubs - t}s`
                      : "Last chance"}
                </span>
              </div>
              {left > 0 ? (
                <GuessBox key={seen} onGuess={(g) => onGuess(seen, g)} left={left} focus />
              ) : (
                <p className="muted" role="status">
                  Out of guesses. {them} can still get it.
                </p>
              )}
            </>
          )}
          <button className="btn ghost" onClick={onLeave}>
            Leave game
          </button>
        </>
      )}
    </section>
  );
}

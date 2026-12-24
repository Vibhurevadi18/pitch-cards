/* Combined XI: two clubs, eleven positions, two secret votes a round (rules in engine/combined.ts).
   Online the host's device keeps the debate and sends it sealed, so nobody sees an open vote. */
import { useEffect, useRef, useState } from "react";
import {
  CLUB_NAMES,
  ROUNDS,
  ROUND_SLOTS,
  aiVote,
  newDebate,
  pairAt,
  resultAt,
  roundsDone,
  score,
  sealed,
  validDebate,
  vote,
  type Debate,
  type Side,
} from "../engine/combined";
import { CLUBS } from "../data/clubs";
import { CardView, Crest, Face, cutUrl } from "../ui/CardView";
import { sfx, useScrollTo } from "../ui/kit";
import { useRoom } from "../net/room";
import { useGame } from "../store";
import { Banner, NetBadge, shareOut } from "./Auction";
import { Invite } from "./Showdown";
import "./combined.css";

type Mode = null | { kind: "ai" | "local" | "host" } | { kind: "guest"; code: string };
type Msg =
  | { t: "state"; d: Debate; n: number }
  | { t: "hello"; name: string }
  | { t: "vote"; game: number; round: number; club: Side }
  | { t: "again"; game: number };
const REVEAL_MS = 2200;
const colour = (c: string) => CLUBS[c]?.colors[0] ?? "#8fc0ff";

export default function Combined() {
  const [mode, setMode] = useState<Mode>(() => {
    const m = location.hash.match(/^#cxi=([A-Z0-9]{4})$/i);
    return m ? { kind: "guest", code: m[1].toUpperCase() } : null;
  });
  const [code, setCode] = useState("");
  const [clubs, setClubs] = useState<[string, string]>(["Arsenal", "Real Madrid"]);
  useEffect(() => {
    if (location.hash.startsWith("#cxi=")) history.replaceState(history.state, "", location.pathname);
  }, []);
  const leave = () => setMode(null);
  if (mode?.kind === "host" || mode?.kind === "guest")
    return <Online role={mode.kind} code={mode.kind === "guest" ? mode.code : ""} clubs={clubs} onLeave={leave} />;
  if (mode) return <Local ai={mode.kind === "ai"} clubs={clubs} onLeave={leave} />;
  return (
    <section className="panel cx-lobby">
      <h2>Combined XI</h2>
      <p className="muted">Two clubs, eleven positions. You both vote in secret, and the most votes wins the shirt.</p>
      <div className="cx-clubs">
        {([0, 1] as const).map((s) => (
          <label key={s}>
            <Crest club={clubs[s]} className="cx-crest" />
            <span className="muted">Club {s + 1}</span>
            <select
              value={clubs[s]}
              onChange={(e) => setClubs((c) => (s ? [c[0], e.target.value] : [e.target.value, c[1]]))}
            >
              {CLUB_NAMES.filter((c) => c !== clubs[1 - s]).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="row center wrap">
        <button className="btn go big" onClick={() => setMode({ kind: "host" })}>
          Invite a friend
        </button>
        <button className="btn big" onClick={() => setMode({ kind: "local" })}>
          Share this device
        </button>
        <button className="btn big" onClick={() => setMode({ kind: "ai" })}>
          Play the AI
        </button>
      </div>
      <div className="herojoin">
        <span>Got a code?</span>
        <input
          className="codein"
          placeholder="CODE"
          aria-label="Combined XI room code"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && code.length === 4 && setMode({ kind: "guest", code })}
        />
        <button className="btn go" disabled={code.length !== 4} onClick={() => setMode({ kind: "guest", code })}>
          Join
        </button>
      </div>
    </section>
  );
}

function Local({ ai, clubs, onLeave }: { ai: boolean; clubs: [string, string]; onLeave: () => void }) {
  const mine = useGame((s) => s.profile.name) || "You";
  const [d, setD] = useState(() => newDebate(clubs, [mine, ai ? "The AI" : "Player 2"]));
  return (
    <Game
      key={d.game}
      d={d}
      voters={ai ? [0] : [0, 1]}
      onLeave={onLeave}
      onAgain={() => setD(newDebate(clubs, d.names, d.game + 1))}
      onVote={(who, round, club) =>
        setD((x) => {
          const y = vote(x, who, round, club);
          return ai && y !== x ? vote(y, 1, round, aiVote(y, round, Math.random)) : y;
        })
      }
    />
  );
}

function Online({
  role,
  code,
  clubs,
  onLeave,
}: {
  role: "host" | "guest";
  code: string;
  clubs: [string, string];
  onLeave: () => void;
}) {
  const me: Side = role === "host" ? 0 : 1,
    name = (useGame((s) => s.profile.name) || (role === "host" ? "Host" : "Guest")).slice(0, 14);
  const [d, setD] = useState<Debate | null>(null),
    [want, setWant] = useState<Msg | null>(null); // guest: resent until the host's debate shows it
  const last = useRef(0),
    n = useRef(0),
    send = useRef<(m: Msg) => void>(() => {});
  const again = (game: number) =>
    setD((x) => (x && x.game === game && roundsDone(x) === ROUNDS ? newDebate(x.clubs, x.names, game + 1) : x));
  const room = useRoom<Msg>(role, code, (m) => {
    if (role === "guest") {
      if (m.t === "state" && m.n > last.current && validDebate(m.d)) {
        last.current = m.n;
        setD(m.d);
      }
      return;
    }
    if (m.t === "hello") setD((x) => x ?? newDebate(clubs, [name, String(m.name ?? "").slice(0, 14) || "Guest"]));
    if (m.t === "vote" && (m.club === 0 || m.club === 1))
      setD((x) => {
        if (!x || x.game !== m.game) return x;
        return vote(x, 1, m.round, m.club);
      });
    if (m.t === "again") again(m.game);
  });
  send.current = room.send;
  const on = room.status === "connected";
  useEffect(() => {
    // host: the whole debate on every change, plus a heartbeat
    if (role !== "host" || !on || !d) return;
    const go = () => send.current({ t: "state", d: sealed(d), n: ++n.current });
    go();
    const id = setInterval(go, 2000);
    return () => clearInterval(id);
  }, [d, on]);
  const landed =
    !want ||
    (!!d &&
      (want.t === "vote"
        ? d.game !== want.game || d.votes[1].length > want.round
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
            link="cxi"
            text={`⚽ ${clubs[0]} or ${clubs[1]}? ${name} wants to settle the Combined XI with you.`}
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
        key={d.game}
        d={d}
        voters={[me]}
        onLeave={onLeave}
        onAgain={() => (role === "host" ? again(d.game) : setWant({ t: "again", game: d.game }))}
        onVote={(_, round, club) =>
          role === "host"
            ? setD((x) => x && vote(x, 0, round, club))
            : setWant({ t: "vote", game: d.game, round, club })
        }
      />
    </>
  );
}

/** voters: whose votes this device casts (both when sharing a phone). */
function Game({
  d,
  voters,
  onVote,
  onAgain,
  onLeave,
}: {
  d: Debate;
  voters: Side[];
  onVote: (who: Side, round: number, club: Side) => void;
  onAgain: () => void;
  onLeave: () => void;
}) {
  const [seen, setSeen] = useState(() => roundsDone(d)),
    [cast, setCast] = useState(-1),
    [copied, setCopied] = useState(""); // rounds already revealed; round this device last voted in
  const revealing = roundsDone(d) > seen,
    over = seen === ROUNDS,
    round = Math.min(seen, ROUNDS - 1),
    shown = seen + (revealing ? 1 : 0);
  const pts = score(d, shown),
    pair = pairAt(d, round),
    slot = ROUND_SLOTS[round],
    res = revealing ? resultAt(d, round) : -1;
  const who =
    over || revealing
      ? undefined
      : voters.find((v) => d.votes[v].length === seen && (voters.length > 1 || cast !== seen));
  useEffect(() => {
    if (!revealing) return;
    sfx(resultAt(d, seen) === -1 ? "lose" : "coin");
    const id = setTimeout(() => setSeen((x) => x + 1), REVEAL_MS);
    return () => clearTimeout(id);
  }, [revealing, seen]);
  useEffect(() => {
    if (over) sfx("win");
  }, [over]);
  const top = useScrollTo<HTMLElement>(over);
  const lead = pts[0] === pts[1] ? "Dead level" : `${d.clubs[pts[0] > pts[1] ? 0 : 1]} win it`;
  return (
    <section
      ref={top}
      className="panel cx"
      style={{ "--a": colour(d.clubs[0]), "--b": colour(d.clubs[1]) } as React.CSSProperties}
    >
      <header className="cx-score" aria-live="polite">
        <span>
          <Crest club={d.clubs[0]} className="cx-crest" />
          <em>{d.clubs[0]}</em>
        </span>
        <b className="num">
          {pts[0]} – {pts[1]}
        </b>
        <span>
          <em>{d.clubs[1]}</em>
          <Crest club={d.clubs[1]} className="cx-crest" />
        </span>
      </header>
      <div className="cx-body">
        <div className="cx-main">
          {over ? (
            <div className="cx-end" role="status">
              <h2>{lead}</h2>
              <p className="muted">
                {pts[0]} – {pts[1]} after {ROUNDS} positions.
              </p>
              <div className="row center wrap">
                <button className="btn go big" onClick={onAgain} autoFocus>
                  Play again
                </button>
                <button
                  className="btn big"
                  onClick={() =>
                    shareOut(
                      `Our Combined XI: ${d.clubs[0]} ${pts[0]} – ${pts[1]} ${d.clubs[1]}. Who's in yours?`,
                      location.origin,
                      setCopied,
                    )
                  }
                >
                  Share result
                </button>
                <button className="btn big" onClick={onLeave}>
                  Leave
                </button>
              </div>
              {copied && <span className="muted small">{copied}</span>}
            </div>
          ) : (
            <>
              <h2>
                {slot.pos}{" "}
                <small>
                  {round + 1} of {ROUNDS}
                </small>
              </h2>
              <div className={`cx-pair ${revealing ? "done" : ""}`} key={`${round}-${who ?? ""}`}>
                {pair.map((c, s) => (
                  <div key={c.id} className={res === s ? "won" : res !== -1 ? "lost" : ""}>
                    <CardView
                      card={c}
                      size="lg"
                      tilt={false}
                      onClick={
                        who === undefined
                          ? undefined
                          : () => {
                              setCast(seen);
                              sfx("flip");
                              onVote(who, seen, s as Side);
                            }
                      }
                      label={`Vote for ${c.name}, ${c.overall}`}
                    />
                    {revealing && (
                      <p>
                        {([0, 1] as const)
                          .filter((v) => d.votes[v][round] === s)
                          .map((v) => (
                            <span key={v} className="pill">
                              {d.names[v]}
                            </span>
                          ))}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <p className="cx-say" role="status">
                {revealing
                  ? res === -1
                    ? "Split! One point each."
                    : `${pair[res].short} takes the shirt.`
                  : who === undefined
                    ? "Vote locked. Waiting for the other one…"
                    : voters.length > 1
                      ? `${d.names[who]}, tap your pick. ${d.names[1 - who]}, look away.`
                      : "Tap your pick."}
              </p>
              <button className="btn ghost" onClick={onLeave}>
                Leave game
              </button>
            </>
          )}
        </div>
        <div className="pitch cx-pitch">
          <i className="circle" />
          {ROUND_SLOTS.map((s, i) => {
            const r = i < shown ? resultAt(d, i) : -1,
              two = pairAt(d, i);
            return (
              <div
                key={s.id}
                className={`cx-slot ${i === round && !over ? "now" : ""}`}
                style={{ left: `${s.x}%`, top: `${s.y}%` }}
              >
                <span className={i < shown && r === -1 ? "two" : ""}>
                  {i < shown
                    ? (r === -1 ? two : [two[r]]).map((c) => (
                        <i key={c.id} style={{ borderColor: colour(c.club) }}>
                          {cutUrl(c) ? <img src={cutUrl(c)} alt="" /> : <Face card={c} />}
                        </i>
                      ))
                    : s.pos}
                </span>
                {i < shown && <em>{(r === -1 ? two : [two[r]]).map((c) => c.short).join(" / ")}</em>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

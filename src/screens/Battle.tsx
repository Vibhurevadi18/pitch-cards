/* Pack Battle: both players open the same packs (dealt from one shared seed) and the better best-XI wins.
   Sandbox: never touches the store's coins or club. */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BATTLE_PACK,
  BATTLE_PACKS,
  battleWinner,
  bestBattleXI,
  catalogFp,
  checkSeed,
  dealPacks,
  newSeed,
} from "../engine/battle";
import { loadFoil, PackOpening } from "../ui/PackOpening";
import { CardView } from "../ui/CardView";
import { useScrollTo } from "../ui/kit";
import { useRoom } from "../net/room";
import { useGame } from "../store";
import { Banner, NetBadge } from "./Auction";
import { Invite } from "./Showdown";
import "./combined.css";

type Mode = null | { kind: "ai"; seed: number } | { kind: "host" } | { kind: "guest"; code: string };
type Msg =
  | { t: "seed"; seed: number; round: number; fp: number; names: [string, string] }
  | { t: "hello"; name: string; nonce: number }
  | { t: "done"; round: number };
type Deal = { seed: number; round: number; names: [string, string] };

export default function Battle() {
  const [mode, setMode] = useState<Mode>(() => {
    const m = location.hash.match(/^#pb=([A-Z0-9]{4})$/i);
    return m ? { kind: "guest", code: m[1].toUpperCase() } : null;
  });
  useEffect(() => {
    if (location.hash.startsWith("#pb=")) history.replaceState(history.state, "", location.pathname);
  }, []);
  useEffect(() => {
    if (import.meta.env.MODE !== "test") loadFoil().catch(() => {});
  }, []); // so the first pack opens without a wait
  const me = (useGame((s) => s.profile.name) || "You").slice(0, 14);
  const [code, setCode] = useState("");
  const leave = () => setMode(null);
  if (mode?.kind === "ai")
    return <Play deal={{ seed: mode.seed, round: 0, names: [me, "The AI"] }} me={0} onLeave={leave} again />;
  if (mode) return <Online role={mode.kind} code={mode.kind === "guest" ? mode.code : ""} name={me} onLeave={leave} />;
  return (
    <section className="panel cx-lobby">
      <h2>Pack Battle</h2>
      <p className="muted">
        Unlimited coins. You each open {BATTLE_PACKS} {BATTLE_PACK.name}s, we pick your best XI, and the higher team
        rating wins. Nothing here touches your real coins or cards.
      </p>
      <div className="row center wrap">
        <button className="btn go big" onClick={() => setMode({ kind: "host" })}>
          Invite a friend
        </button>
        <button className="btn big" onClick={() => setMode({ kind: "ai", seed: newSeed() })}>
          Play the AI
        </button>
      </div>
      <div className="herojoin">
        <span>Got a code?</span>
        <input
          className="codein"
          placeholder="CODE"
          aria-label="Pack Battle room code"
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

function Online({
  role,
  code,
  name,
  onLeave,
}: {
  role: "host" | "guest";
  code: string;
  name: string;
  onLeave: () => void;
}) {
  const [deal, setDeal] = useState<Deal | null>(null),
    [hello, setHello] = useState<{ name: string; nonce: number } | null>(null),
    [doneRound, setDoneRound] = useState(-1),
    [stale, setStale] = useState(false);
  const send = useRef<(m: Msg) => void>(() => {}),
    nonce = useRef(newSeed()), // seed = host nonce ^ guest nonce, so neither side picks it alone
    round = useRef(-1);
  const room = useRoom<Msg>(role, code, (m) => {
    if (role === "guest" && m.t === "seed") {
      const ok = checkSeed(m, round.current);
      if (ok === "mismatch") setStale(true);
      if (ok !== "ok") return;
      round.current = m.round;
      setDeal({
        seed: m.seed,
        round: m.round,
        names: [String(m.names[0]).slice(0, 14), String(m.names[1]).slice(0, 14)],
      });
    }
    if (role === "host" && m.t === "hello" && Number.isInteger(m.nonce))
      setHello((h) => h ?? { name: String(m.name ?? "").slice(0, 14) || "Guest", nonce: m.nonce });
    if (role === "host" && m.t === "done" && Number.isInteger(m.round)) setDoneRound((r) => Math.max(r, m.round));
  });
  send.current = room.send;
  const on = room.status === "connected";
  // host owns the seed and repeats it; a rematch is a higher round with a new seed
  useEffect(() => {
    if (role !== "host" || !hello) return;
    setDeal((d) => d ?? { seed: (nonce.current ^ hello.nonce) >>> 0, round: 0, names: [name, hello.name] });
  }, [hello]);
  const rematch = () =>
    setDeal((d) => d && { ...d, round: d.round + 1, seed: (newSeed() ^ (hello?.nonce ?? 0)) >>> 0 });
  useEffect(() => {
    if (role !== "host" || !on || !deal) return;
    const go = () => send.current({ t: "seed", ...deal, fp: catalogFp() });
    go();
    const id = setInterval(go, 2000);
    return () => clearInterval(id);
  }, [on, deal]);
  useEffect(() => {
    if (role !== "guest" || !on || deal) return;
    const go = () => send.current({ t: "hello", name, nonce: nonce.current });
    go();
    const id = setInterval(go, 1500);
    return () => clearInterval(id);
  }, [on, !!deal]);
  if (!deal)
    return (
      <section className="panel sd-lobby sd-wait">
        {room.status === "error" ? (
          <>
            <h2>Couldn't connect</h2>
            <p className="muted">{room.error}</p>
          </>
        ) : stale ? (
          <h2>Reload to match the host</h2>
        ) : role === "guest" ? (
          <h2>Joining {code}…</h2>
        ) : !room.code ? (
          <h2>Opening room…</h2>
        ) : (
          <Invite code={room.code} link="pb" text={`📦 ${name} wants a Pack Battle. Highest-rated pulls win.`} />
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
      <Play
        key={deal.seed}
        deal={deal}
        me={role === "host" ? 0 : 1}
        onLeave={onLeave}
        onAgain={role === "host" && on ? rematch : undefined}
        canAgain={doneRound >= deal.round}
        onFinished={role === "guest" ? () => send.current({ t: "done", round: deal.round }) : undefined}
      />
    </>
  );
}

function Play({
  deal,
  me,
  onLeave,
  onAgain,
  canAgain = true,
  onFinished,
  again,
}: {
  deal: Deal;
  me: 0 | 1;
  onLeave: () => void;
  onAgain?: () => void;
  canAgain?: boolean;
  onFinished?: () => void;
  again?: boolean;
}) {
  const [seed, setSeed] = useState(deal.seed),
    [i, setI] = useState(0);
  const packs = useMemo(() => [dealPacks(seed, 0), dealPacks(seed, 1)], [seed]);
  const xi = useMemo(() => packs.map((p) => bestBattleXI(p.flat())), [packs]);
  const finished = i >= BATTLE_PACKS;
  const top = useScrollTo<HTMLElement>(finished);
  useEffect(() => {
    if (!finished || !onFinished) return;
    onFinished();
    const id = setInterval(onFinished, 1500); // repeated: the relay can drop a message
    return () => clearInterval(id);
  }, [finished]);
  if (!finished)
    return (
      <>
        <PackOpening
          key={`${seed}-${i}`}
          data={{
            cards: packs[me][i],
            dupes: new Set(),
            pity: false,
            pack: BATTLE_PACK,
            msgs: [],
          }}
          onDone={() => setI(i + 1)}
        />
        <button className="btn bt-leave" onClick={onLeave}>
          Leave
        </button>
      </>
    );
  const w = battleWinner(xi[0].rating, xi[1].rating);
  const star = (s: 0 | 1) => packs[s].flat().sort((a, b) => b.overall - a.overall)[0];
  return (
    <section className="panel cx" ref={top}>
      <h2 aria-live="polite">
        {w === -1 ? "Dead level" : `${deal.names[w]} ${deal.names[w] === "You" ? "win" : "wins"}!`}
      </h2>
      <div className="bt-grid">
        {([0, 1] as const).map((s) => (
          <div key={s} className={`bt-side${w === s ? " win" : ""}`}>
            <h3>{deal.names[s]}</h3>
            <b className="num bt-rating">{xi[s].rating}</b>
            <CardView card={star(s)} size="xs" tilt={false} />
            <ol>
              {xi[s].slots.map((sl, k) => (
                <li key={k}>
                  <span>{sl.pos}</span>
                  <em>{sl.card?.name ?? "-"}</em>
                  <b className="num">{sl.card ? sl.ovr : ""}</b>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <div className="row center wrap">
        {(again || onAgain) && (
          <button
            className="btn go"
            disabled={!canAgain}
            onClick={() => {
              if (onAgain) onAgain();
              else {
                setSeed(newSeed());
                setI(0);
              }
            }}
          >
            Rematch
          </button>
        )}
        <button className="btn" onClick={onLeave}>
          Leave
        </button>
      </div>
    </section>
  );
}

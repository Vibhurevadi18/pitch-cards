/* Pack Battle: both players open the same packs (dealt from one shared seed) and the better best-XI wins.
   Sandbox: never touches the store's coins or club. */
import { useEffect, useMemo, useRef, useState } from "react";
import { BATTLE_PACK, BATTLE_PACKS, battleWinner, bestBattleXI, dealPacks, newSeed } from "../engine/battle";
import { PackOpening } from "../ui/PackOpening";
import { CardView } from "../ui/CardView";
import { useRoom } from "../net/room";
import { useGame } from "../store";
import { Banner, NetBadge } from "./Auction";
import { Invite } from "./Showdown";
import "./combined.css";

type Mode = null | { kind: "ai"; seed: number } | { kind: "host" } | { kind: "guest"; code: string };
type Msg = { t: "seed"; seed: number; names: [string, string] } | { t: "hello"; name: string };
type Deal = { seed: number; names: [string, string] };

export default function Battle() {
  const [mode, setMode] = useState<Mode>(() => {
    const m = location.hash.match(/^#pb=([A-Z0-9]{4})$/i);
    return m ? { kind: "guest", code: m[1].toUpperCase() } : null;
  });
  useEffect(() => {
    if (location.hash.startsWith("#pb=")) history.replaceState(null, "", location.pathname);
  }, []);
  const me = (useGame((s) => s.profile.name) || "You").slice(0, 14);
  const [code, setCode] = useState("");
  const leave = () => setMode(null);
  if (mode?.kind === "ai")
    return <Play deal={{ seed: mode.seed, names: [me, "The AI"] }} me={0} onLeave={leave} again />;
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
      <div className="row center wrap">
        <input
          value={code}
          maxLength={4}
          placeholder="Room code"
          aria-label="Room code"
          style={{
            width: 120,
            minHeight: 48,
            fontSize: 16,
            textTransform: "uppercase",
          }}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <button className="btn" disabled={code.length !== 4} onClick={() => setMode({ kind: "guest", code })}>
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
    [guest, setGuest] = useState("");
  const send = useRef<(m: Msg) => void>(() => {});
  const room = useRoom<Msg>(role, code, (m) => {
    if (role === "guest" && m.t === "seed" && Number.isInteger(m.seed) && Array.isArray(m.names))
      setDeal((d) =>
        d?.seed === m.seed
          ? d
          : {
              seed: m.seed,
              names: [String(m.names[0]).slice(0, 14), String(m.names[1]).slice(0, 14)],
            },
      );
    if (role === "host" && m.t === "hello") setGuest(String(m.name ?? "").slice(0, 14) || "Guest");
  });
  send.current = room.send;
  const on = room.status === "connected";
  // host owns the seed and repeats it; a rematch is just a new seed
  useEffect(() => {
    if (role !== "host" || !on || !guest) return;
    setDeal((d) => d ?? { seed: newSeed(), names: [name, guest] });
  }, [on, guest]);
  useEffect(() => {
    if (role !== "host" || !on || !deal) return;
    const go = () => send.current({ t: "seed", ...deal });
    go();
    const id = setInterval(go, 2000);
    return () => clearInterval(id);
  }, [on, deal]);
  useEffect(() => {
    if (role !== "guest" || !on || deal) return;
    const go = () => send.current({ t: "hello", name });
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
        onAgain={role === "host" ? () => setDeal({ ...deal, seed: newSeed() }) : undefined}
      />
    </>
  );
}

function Play({
  deal,
  me,
  onLeave,
  onAgain,
  again,
}: {
  deal: Deal;
  me: 0 | 1;
  onLeave: () => void;
  onAgain?: () => void;
  again?: boolean;
}) {
  const [seed, setSeed] = useState(deal.seed),
    [i, setI] = useState(0);
  const packs = useMemo(() => [dealPacks(seed, 0), dealPacks(seed, 1)], [seed]);
  const xi = useMemo(() => packs.map((p) => bestBattleXI(p.flat())), [packs]);
  if (i < BATTLE_PACKS)
    return (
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
    );
  const w = battleWinner(xi[0].rating, xi[1].rating);
  const top = (s: 0 | 1) => packs[s].flat().sort((a, b) => b.overall - a.overall)[0];
  return (
    <section className="panel cx">
      <h2 aria-live="polite">{w === -1 ? "Dead level" : `${deal.names[w]} wins!`}</h2>
      <div className="bt-grid">
        {([0, 1] as const).map((s) => (
          <div key={s} className={`bt-side${w === s ? " win" : ""}`}>
            <h3>{deal.names[s]}</h3>
            <b className="num bt-rating">{xi[s].rating}</b>
            <CardView card={top(s)} size="xs" tilt={false} />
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

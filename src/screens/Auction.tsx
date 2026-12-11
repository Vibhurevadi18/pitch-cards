/* Auction Draft: two players, same device or online. Players come up one at a time, you
   bid against each other (live, or sealed bids), then the two XIs play a live match. */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { getCard } from "../engine/catalog";
import { FORMATIONS } from "../engine/squad";
import {
  BUDGETS, INCS, RESETS, aiMove, amountFor, auctionReducer, canBid, canSeal, canUse, eligible, maxBid, newAuction, opening, squadOf,
  type AAction, type AState, type AuctionSetup, type Bidder, type Buy,
} from "../engine/auction";
import { bandOf } from "../engine/draft";
import { CardView } from "../ui/CardView";
import { Confetti, glowOf } from "../ui/PackOpening";
import { LiveMatch } from "../ui/LiveMatch";
import { Coin, openDetail, sfx, toast } from "../ui/kit";
import { useDriver } from "../ui/useDriver";
import { useRoom } from "../net/room";
import { useGame } from "../store";

const KEYS = [{ bid: ["a", "s", "d"], pass: "f" }, { bid: ["j", "k", "l"], pass: ";" }] as const;
const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : String(n));
const card = (id: string) => getCard(id)!;
const SETUP_KEY = "pitch-cards-auction-setup";
const defaultSetup = (): AuctionSetup => {
  try { const s = JSON.parse(localStorage.getItem(SETUP_KEY) ?? ""); if (s?.formation && s?.bidding) return s; } catch { /* none */ }
  return { names: ["Player 1", "Player 2"], budget: 30000, formation: "4-3-3", bidding: "live", nominate: "random", reset: 4500 };
};

type Mode = { kind: "solo"; setup: AuctionSetup } | { kind: "local"; setup: AuctionSetup } | { kind: "host"; setup: AuctionSetup } | { kind: "guest"; code: string; name: string };
type Msg = { t: "hello"; name: string } | { t: "state"; s: AState } | { t: "act"; a: AAction };

export default function Auction() {
  const [mode, setMode] = useState<Mode | null>(null);
  if (!mode) return <Lobby onGo={setMode} />;
  const leave = () => setMode(null);
  if (mode.kind === "solo") return <SoloGame setup={mode.setup} onLeave={leave} />;
  if (mode.kind === "local") return <LocalGame setup={mode.setup} onLeave={leave} />;
  if (mode.kind === "host") return <HostGame setup={mode.setup} onLeave={leave} />;
  return <GuestGame code={mode.code} name={mode.name} onLeave={leave} />;
}

/* ── lobby ── */
function Lobby({ onGo }: { onGo: (m: Mode) => void }) {
  const [s, setS] = useState<AuctionSetup>(defaultSetup);
  const [code, setCode] = useState("");
  const up = (p: Partial<AuctionSetup>) => setS({ ...s, ...p });
  const clean = (): AuctionSetup => { const n = { ...s, names: [s.names[0].trim() || "Player 1", s.names[1].trim() || "Player 2"] as [string, string] }; localStorage.setItem(SETUP_KEY, JSON.stringify(n)); return n; };
  return (
    <div className="landing">
      <section className="panel cta auc-cta">
        <span className="eyebrow">Auction Draft</span>
        <h1>{k(s.budget)} budget.<br /><span>Best XI wins.</span></h1>
        <p className="lead muted">Players come up one at a time and you bid for them, against an AI manager or a friend. Fill your XI, then the two teams play it out, and you make the big calls.</p>
        <div className="aucnames">
          {[0, 1].map((i) => (
            <label key={i} className={`aucname p${i}`}><span>{i === 0 ? "You / Player 1" : "Player 2 (same device)"}</span>
              <input value={s.names[i]} maxLength={14} onChange={(e) => { const n = [...s.names] as [string, string]; n[i] = e.target.value; up({ names: n }); }} />
              <small>Keys: {KEYS[i].bid.map((x) => x.toUpperCase()).join(" ")} bid · {KEYS[i].pass.toUpperCase()} pass</small>
            </label>))}
        </div>
        <div className="setgrid">
          <b>Budget</b><div className="row">{BUDGETS.map((b) => <button key={b} className="chip" aria-pressed={s.budget === b} onClick={() => up({ budget: b })}>{k(b)}</button>)}</div>
          <b>Formation</b><div className="row">{Object.keys(FORMATIONS).map((f) => <button key={f} className="chip" aria-pressed={s.formation === f} onClick={() => up({ formation: f })}>{f}</button>)}</div>
          <b>Bidding</b><div className="row">
            <button className="chip" aria-pressed={s.bidding === "live"} onClick={() => up({ bidding: "live" })}>Live auction</button>
            <button className="chip" aria-pressed={s.bidding === "sealed"} onClick={() => up({ bidding: "sealed" })}>Sealed bids</button></div>
          <b>Lots</b><div className="row">
            <button className="chip" aria-pressed={s.nominate === "random"} onClick={() => up({ nominate: "random" })}>Random</button>
            <button className="chip" aria-pressed={s.nominate === "turns"} onClick={() => up({ nominate: "turns" })}>Take turns nominating</button></div>
          {s.bidding === "live" && <><b>Clock</b><div className="row">{RESETS.map((r) => <button key={r.ms} className="chip" aria-pressed={s.reset === r.ms} onClick={() => up({ reset: r.ms })}>{r.label}</button>)}</div></>}
        </div>
        <p className="muted small">{s.bidding === "live" ? "Live: bid up in steps, every bid resets the clock. Going once, going twice, sold." : "Sealed: both secretly lock in one bid. Highest wins and pays what they bid. Bluff or overpay."}
          {" "}{s.nominate === "turns" ? "You take turns choosing who goes up for auction: nominate players your rival needs to drain their budget." : ""}</p>
        <div className="row">
          <button className="btn go big" onClick={() => onGo({ kind: "solo", setup: { ...clean(), names: [s.names[0].trim() || "You", RIVALS[Math.floor(Math.random() * RIVALS.length)]], ai: [false, true] } })} autoFocus>🤖 Play vs AI</button>
          <button className="btn big" onClick={() => onGo({ kind: "local", setup: clean() })}>Play 2P on this device</button>
          <button className="btn big" onClick={() => onGo({ kind: "host", setup: clean() })}>🌐 Create online room</button>
        </div>
      </section>
      <section className="panel" style={{ display: "grid", gap: 14, alignContent: "start" }}>
        <h3>Join a friend</h3>
        <p className="muted small" style={{ margin: 0 }}>Your friend creates a room and sends you the 4-letter code. Your name is taken from the first box.</p>
        <div className="row"><input className="codein" placeholder="CODE" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
          <button className="btn go" disabled={code.length !== 4} onClick={() => onGo({ kind: "guest", code, name: s.names[0].trim() || "Player 2" })}>Join</button></div>
        <h3 style={{ marginTop: 10 }}>Rules</h3>
        <ol className="how">
          <li>You can't bid for a position you've filled, and you always keep 100 per empty slot.</li>
          <li>Chemistry counts: same club, league or nation makes your team stronger.</li>
          <li>In the match you make the calls at key moments: shoot, pass or dribble; slide, jockey or rush the keeper. Plus a half-time team talk.</li>
          <li>A draw goes to penalties.</li>
        </ol>
      </section>
    </div>
  );
}

/* ── the four ways to run a game ── */
const RIVALS = ["Marco Vella", "Lena Okafor", "Ivo Brandt", "Rui Tavares", "Sofia Lind", "Kenji Mori"];
const AI_REACT = 0.06;   // chance per 50ms tick that the AI acts: about 0.8s reaction time

function SoloGame({ setup, onLeave }: { setup: AuctionSetup; onLeave: () => void }) {
  const [st, dispatch] = useDriver(() => newAuction(setup, Date.now()), (s: AState, a: AAction, now) => {
    let n = auctionReducer(s, forceSide(a, 0), now);
    if (a.type === "tick" && Math.random() < AI_REACT) { const m = aiMove(n, 1); if (m) n = auctionReducer(n, m, now); }
    return n;
  }, { type: "tick" } as AAction);
  return <AuctionView st={st} me={[0]} send={dispatch} onLeave={onLeave} />;
}
function LocalGame({ setup, onLeave }: { setup: AuctionSetup; onLeave: () => void }) {
  const [st, dispatch] = useDriver(() => newAuction(setup, Date.now()), auctionReducer, { type: "tick" } as AAction);
  return <AuctionView st={st} me={[0, 1]} send={dispatch} onLeave={onLeave} local />;
}

const forceSide = (a: AAction, side: 0 | 1): AAction => {
  if (a.type === "live") return { ...a, a: { ...a.a, side } as typeof a.a };
  if ("side" in a) return { ...a, side } as AAction;
  return a;
};

function HostGame({ setup, onLeave }: { setup: AuctionSetup; onLeave: () => void }) {
  const [st, dispatch, replace] = useDriver<AState | null, AAction>(() => null, (s, a, now) => (s ? auctionReducer(s, a, now) : s), { type: "tick" });
  const stRef = useRef(st); stRef.current = st;
  const room = useRoom<Msg>("host", "", (m) => {
    if (m.t === "hello" && !stRef.current) replace(newAuction({ ...setup, names: [setup.names[0], String(m.name).slice(0, 14) || "Guest"] }, Date.now()));
    if (m.t === "act" && m.a.type !== "rematch") dispatch(forceSide(m.a, 1));
  });
  useEffect(() => { if (st && room.status === "connected") room.send({ t: "state", s: st }); });
  const [copied, setCopied] = useState(false);
  if (!st) return (
    <section className="stagebox panel waitroom">
      <span className="eyebrow">Online room</span>
      {room.status === "error" ? <><h2>Couldn't open a room</h2><p className="muted">{room.error}. Check your internet and try again.</p></>
        : room.code ? <><p className="muted">Send this code to your friend</p>
          <button className="roomcode num" onClick={() => { navigator.clipboard?.writeText(room.code); setCopied(true); }} title="Copy">{room.code}</button>
          <span className="muted small">{copied ? "Copied!" : "Tap to copy"} · {room.status === "connected" ? "Friend connected, starting…" : "Waiting for them to join…"}</span></>
        : <h2>Opening room…</h2>}
      <button className="btn" onClick={onLeave}>Cancel</button>
    </section>
  );
  return <>{room.status !== "connected" && <Banner text="Your friend disconnected." />}<AuctionView st={st} me={[0]} send={dispatch} onLeave={onLeave} /></>;
}

function GuestGame({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const [st, setSt] = useState<AState | null>(null);
  const roomRef = useRef<{ send: (m: Msg) => void } | null>(null);
  const room = useRoom<Msg>("guest", code, (m) => { if (m.t === "state") setSt(m.s); }, () => roomRef.current?.send({ t: "hello", name }));
  roomRef.current = room;
  if (!st) return (
    <section className="stagebox panel waitroom">
      <span className="eyebrow">Room {code}</span>
      {room.status === "error" ? <><h2>Couldn't join</h2><p className="muted">{room.error}</p></> : <h2>{room.status === "connected" ? "Connected! Waiting for the host…" : "Connecting…"}</h2>}
      <button className="btn" onClick={onLeave}>Back</button>
    </section>
  );
  return <>{room.status !== "connected" && <Banner text="Lost connection to the host." />}<AuctionView st={st} me={[1]} send={(a) => roomRef.current?.send({ t: "act", a })} onLeave={onLeave} /></>;
}

const Banner = ({ text }: { text: string }) => <div className="banner">{text}</div>;

/* ── the game, whoever runs it ── */
function AuctionView({ st, me, send, onLeave, local = false }: { st: AState; me: (0 | 1)[]; send: (a: AAction) => void; onLeave: () => void; local?: boolean }) {
  useAuctionSounds(st);
  if (st.stage === "auction") return <AuctionRoom st={st} me={me} send={send} onLeave={onLeave} local={local} />;
  if (st.stage === "squads") return <Squads st={st} me={me} send={send} local={local} />;
  const live = st.live!;
  const done = live.phase === "done";
  return (
    <LiveMatch live={live} me={me} onAct={(a) => send({ type: "live", a })} title={`Series · ${st.bidders[0].name} ${st.wins[0]} – ${st.wins[1]} ${st.bidders[1].name}`}
      footer={done && live.winner != null && (
        <motion.section className={`splash good goal winbox p${live.winner}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <Confetti color={live.winner === 0 ? "#4cc9ff" : "#ff5f6d"} n={90} />
          <h1>{st.bidders[live.winner].name} wins! 🏆</h1>
          <p>{live.score[0]}–{live.score[1]}{live.penScore ? ` · ${live.penScore[0]}–${live.penScore[1]} on penalties` : ""}</p>
          <AuctionReward key={st.wins.join("-")} won={me.includes(live.winner)} />
          <div className="row center">{(local || me.includes(0)) ? <button className="btn go big" onClick={() => send({ type: "rematch" })} autoFocus>Rematch</button> : <span className="muted">The host can start a rematch</span>}
            <button className="btn big" onClick={onLeave}>Leave</button></div>
        </motion.section>)} />
  );
}

export const WIN_COINS = 3000, LOSS_COINS = 1000;
/** Every finished auction match pays coins and counts towards objectives on this device. */
function AuctionReward({ won }: { won: boolean }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return; done.current = true;
    const g = useGame.getState();
    toast(g.grant({ kind: "coins", n: won ? WIN_COINS : LOSS_COINS }));
    g.progress({ auctions: 1, auctionWins: won ? 1 : 0 }).forEach(toast);
  }, [won]);
  return <p className="muted">{won ? `+${WIN_COINS.toLocaleString()}` : `+${LOSS_COINS.toLocaleString()}`} coins</p>;
}

function useAuctionSounds(st: AState) {
  const prev = useRef({ phase: st.phase, lot: st.lotNo, bid: st.bid?.amount });
  useEffect(() => {
    const p = prev.current;
    if (st.lotNo !== p.lot && st.lot) { const b = bandOf(card(st.lot.cardId)); sfx(b === "legend" || b === "star" ? "walkout" : "flip"); }
    if (st.phase !== p.phase) {
      if (st.phase === "sold" && p.phase !== "sealreveal") sfx(st.sold?.side == null ? "lose" : st.lot && card(st.lot.cardId).overall >= 88 ? "goal" : "coin");
      if (st.phase === "sealreveal") sfx("walkout");
      if (st.phase === "nominate") sfx("flip");
    }
    if (st.bid && st.bid.amount !== p.bid) sfx("tap");
    prev.current = { phase: st.phase, lot: st.lotNo, bid: st.bid?.amount };
  }, [st]);
}

function AuctionRoom({ st, me, send, onLeave, local }: { st: AState; me: (0 | 1)[]; send: (a: AAction) => void; onLeave: () => void; local: boolean }) {
  const f = st.setup.formation;
  const sendRef = useRef(send); sendRef.current = send;
  const meKey = me.join();
  // keyboard: local = two keymaps; online = your side on the left keys
  useEffect(() => {
    if (st.setup.bidding !== "live") return;
    const sides = meKey.split(",").map(Number) as (0 | 1)[];
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const key = e.key.toLowerCase();
      const maps: [0 | 1, (typeof KEYS)[number]][] = local ? [[0, KEYS[0]], [1, KEYS[1]]] : [[sides[0], KEYS[0]]];
      for (const [side, km] of maps) {
        const i = (km.bid as readonly string[]).indexOf(key);
        if (i >= 0) { e.preventDefault(); sendRef.current({ type: "bid", side, inc: INCS[i] }); }
        if (key === km.pass) { e.preventDefault(); sendRef.current({ type: "pass", side }); }
      }
    };
    addEventListener("keydown", h); return () => removeEventListener("keydown", h);
  }, [st.setup.bidding, local, meKey]);

  const lotCard = st.lot ? card(st.lot.cardId) : null;
  const left = Math.max(0, st.deadline - st.now);
  const win = st.phase === "nominate" ? 15000 : st.setup.bidding === "sealed" ? 15000 : st.bid ? st.setup.reset : 8000;
  const call = st.phase !== "bidding" ? "" : st.setup.bidding === "sealed" ? `${st.sealed.filter((x) => x != null).length}/2 bids locked` : left < 1500 ? "Going twice…" : left < 3000 ? "Going once…" : st.bid ? `${st.bidders[st.bid.side].name} leads` : "Opening bid";
  const band = lotCard ? bandOf(lotCard) : "solid";
  const glow = lotCard ? glowOf(lotCard) : "#fff";
  const total = FORMATIONS[f].length * 2, filled = st.buys.length;

  return (
    <div className="auc">
      <div className="auchead">
        <span className="eyebrow">Auction Draft · Lot {st.lotNo} · {filled}/{total} signed · {st.setup.bidding === "sealed" ? "Sealed bids" : "Live"}{local ? "" : " · Online"}</span>
        <button className="btn danger" onClick={() => { if (confirm("Leave this auction?")) onLeave(); }}>Leave</button>
      </div>
      <div className="aucroom">
        {([0, 1] as const).map((side) => <BidderPanel key={side} st={st} side={side} mine={me.includes(side)} send={send} local={local} />)}
        <section className="aucmid" style={{ "--glow": glow } as React.CSSProperties}>
          {st.phase === "nominate" && st.nomOpts ? (
            <div className="nominate">
              <span className={`eyebrow p${st.nominator}`} style={{ color: "var(--pc)" }}>{st.bidders[st.nominator].name} nominates</span>
              {me.includes(st.nominator) ? <p className="muted small">Pick who goes up for auction. Tip: put up a star your rival needs and make them overpay.</p> : <p className="muted small">Waiting for {st.bidders[st.nominator].name} to choose…</p>}
              <div className="nomopts">{st.nomOpts.map((l, i) => (
                <motion.div key={l.cardId} className="nomopt" initial={{ y: 30, opacity: 0, rotateY: 90 }} animate={{ y: 0, opacity: 1, rotateY: 0 }} transition={{ delay: i * 0.1 }}>
                  <CardView card={card(l.cardId)} size="md" onClick={me.includes(st.nominator) ? () => send({ type: "nominate", side: st.nominator, idx: i }) : () => openDetail(card(l.cardId))} label={`Nominate ${card(l.cardId).name}`} />
                  <span className="muted small">{l.pos} · needed by {[0, 1].filter((s) => canUse(st.bidders[s], f, l.pos)).map((s) => st.bidders[s].name).join(" & ")}</span>
                </motion.div>))}</div>
              <div className="clock"><i style={{ width: `${(left / win) * 100}%` }} /></div>
            </div>
          ) : <>
            <AnimatePresence mode="wait">
              {lotCard && st.lot && (
                <motion.div key={lotCard.id} className="lotcard" initial={{ y: -40, opacity: 0, rotateY: 180, scale: 0.7 }} animate={{ y: 0, opacity: 1, rotateY: 0, scale: 1 }} exit={{ y: 60, opacity: 0, scale: 0.8 }} transition={{ type: "spring", stiffness: 120, damping: 15 }}>
                  {(band === "legend" || band === "star") && <span className={`hype ${band}`}>{band === "legend" ? "🔥 LEGEND LOT" : "⭐ STAR LOT"}</span>}
                  <CardView card={lotCard} size="lg" onClick={() => openDetail(lotCard)} />
                  <span className="lotpos">For a <b>{st.lot.pos}</b> · {st.setup.bidding === "sealed" ? "minimum" : "opens at"} <b>{opening(st).toLocaleString()}</b></span>
                </motion.div>)}
            </AnimatePresence>
            <div className="gavel">
              <div className="clock" aria-hidden="true"><i style={{ width: st.phase === "bidding" ? `${(left / win) * 100}%` : st.phase === "reveal" ? "100%" : "0%" }} className={left < 1500 && st.phase === "bidding" ? "hot" : ""} /></div>
              {st.phase === "sealreveal" ? (
                <div className="sealshow">{([0, 1] as const).map((s) => (
                  <motion.div key={s} className={`p${s} ${st.sold?.side === s ? "won" : ""}`} initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ delay: 0.3 + s * 0.6 }}>
                    <span>{st.bidders[s].name}</span><b className="num">{st.sealed[s] ? st.sealed[s]!.toLocaleString() : "Pass"}</b></motion.div>))}
                  {st.sold?.tie && <em>Tie! Coin toss…</em>}</div>
              ) : <div className="curbid num">{st.bid ? <><Coin />{st.bid.amount.toLocaleString()}</> : st.phase === "reveal" ? "Get ready" : st.phase === "bidding" ? (st.setup.bidding === "sealed" ? "🔒 Sealed" : "No bids") : ""}</div>}
              <div className={`call ${left < 1500 && st.setup.bidding === "live" ? "hot" : ""}`}>{call}</div>
            </div>
          </>}
          <AnimatePresence>
            {st.phase === "sold" && st.sold && (
              <motion.div className={`soldbang ${st.sold.side == null ? "unsold" : `p${st.sold.side}`}`} initial={{ scale: 3, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}>
                {st.sold.side == null ? "UNSOLD" : <>SOLD!<small>to {st.bidders[st.sold.side].name} · {st.sold.price.toLocaleString()}</small></>}
              </motion.div>)}
          </AnimatePresence>
          {st.phase === "sold" && st.sold?.side != null && lotCard && lotCard.overall >= 87 && <Confetti color={glow} n={40} />}
        </section>
      </div>
    </div>
  );
}

function BidderPanel({ st, side, mine, send, local }: { st: AState; side: 0 | 1; mine: boolean; send: (a: AAction) => void; local: boolean }) {
  const f = st.setup.formation; const b: Bidder = st.bidders[side];
  const sq = squadOf(b, f); const buys: Buy[] = st.buys.filter((x) => x.side === side);
  const lot = st.lot; const leading = st.bid?.side === side; const passed = st.passed[side];
  const el = eligible(st, side);
  const why = !lot || st.phase === "nominate" ? "" : !canUse(b, f, lot.pos) ? `${lot.pos} filled` : !el ? "Out of budget" : "";
  const keysFor = local ? KEYS[side] : KEYS[0];
  return (
    <section className={`bidder p${side} ${leading ? "leading" : ""} ${passed ? "passed" : ""}`}>
      <div className="bhead"><b>{b.name}</b>{!mine && !local && <span className="tag">RIVAL</span>}{leading && <span className="tag new">HIGHEST</span>}{passed && <span className="tag">PASSED</span>}
        {st.setup.bidding === "sealed" && st.phase === "bidding" && st.sealed[side] != null && el && <span className="tag new">🔒 LOCKED</span>}</div>
      <div className="bbudget num"><Coin />{b.budget.toLocaleString()}</div>
      <div className="bmeta"><span>Max bid <b>{maxBid(b, f).toLocaleString()}</b></span><span>Rating <b>{sq.rating || "–"}</b></span><span>Chem <b>{sq.chem.total}</b></span></div>
      {mine && st.setup.bidding === "live" && (
        <div className="bbtns">
          {INCS.map((inc, i) => (
            <button key={inc} className="btn bidbtn" disabled={!canBid(st, side, inc)} onClick={() => send({ type: "bid", side, inc })}>
              <span>{!st.bid && i === 0 ? "Bid" : `+${k(inc)}`}</span><b>{amountFor(st, inc).toLocaleString()}</b><kbd>{keysFor.bid[i].toUpperCase()}</kbd>
            </button>))}
          <button className="btn passbtn" disabled={st.phase !== "bidding" || !el || leading || passed} onClick={() => send({ type: "pass", side })}>Pass <kbd>{keysFor.pass.toUpperCase()}</kbd></button>
        </div>)}
      {mine && st.setup.bidding === "sealed" && canSeal(st, side) && <SealBox key={st.lotNo} st={st} side={side} send={send} hidden={local} />}
      {why && <p className="bwhy">{why}: can't bid on this one</p>}
      <div className="bslots">
        {sq.slots.map((s, i) => { const c = sq.cards[i]; const paid = c && buys.find((x) => x.cardId === c.id)?.price; return (
          <div key={s.id} className={`bslot ${c ? "full" : ""} ${lot && !c && s.pos === lot.pos && st.phase !== "nominate" ? "want" : ""}`}>
            <em>{s.pos}</em>{c ? <><span>{c.short}</span><b>{c.overall}</b><small>{paid ? k(paid) : ""}</small></> : <span className="muted">—</span>}
          </div>); })}
      </div>
    </section>
  );
}

/** Sealed bid entry. On a shared screen the amount stays hidden unless you hold to peek. */
function SealBox({ st, side, send, hidden }: { st: AState; side: 0 | 1; send: (a: AAction) => void; hidden: boolean }) {
  const max = maxBid(st.bidders[side], st.setup.formation), min = Math.min(opening(st), max);
  const [amt, setAmt] = useState(min); const [peek, setPeek] = useState(false);
  const add = (d: number) => setAmt((a) => Math.max(min, Math.min(max, a + d)));
  const show = !hidden || peek;
  return (
    <div className="sealbox">
      <div className="sealamt num" onPointerDown={() => setPeek(true)} onPointerUp={() => setPeek(false)} onPointerLeave={() => setPeek(false)}>
        <Coin />{show ? amt.toLocaleString() : "● ● ● ●"}{hidden && !peek && <small>hold to peek</small>}
      </div>
      <div className="bbtns">
        <button className="btn bidbtn" onClick={() => add(-500)}><span>−500</span></button>
        <button className="btn bidbtn" onClick={() => add(500)}><span>+500</span></button>
        <button className="btn bidbtn" onClick={() => add(2000)}><span>+2k</span></button>
        <button className="btn bidbtn" onClick={() => add(-100)}><span>−100</span></button>
        <button className="btn bidbtn" onClick={() => add(100)}><span>+100</span></button>
        <button className="btn bidbtn" onClick={() => setAmt(max)}><span>Max</span></button>
        <button className="btn go" style={{ gridColumn: "1 / 3" }} onClick={() => send({ type: "seal", side, amount: amt })}>🔒 Lock in</button>
        <button className="btn" onClick={() => send({ type: "pass", side })}>Pass</button>
      </div>
    </div>
  );
}

/* ── squads side by side ── */
function MiniXI({ st, side }: { st: AState; side: 0 | 1 }) {
  const b = st.bidders[side]; const sq = squadOf(b, st.setup.formation);
  const mine = st.buys.filter((x) => x.side === side);
  const spent = mine.reduce((a, x) => a + x.price, 0);
  const steal = [...mine].sort((a, z) => (card(z.cardId).overall * 100 - z.price / 10) - (card(a.cardId).overall * 100 - a.price / 10))[0];
  return (
    <section className={`panel xi p${side}`}>
      <div className="sidehead"><h2>{b.name}</h2><div className="row"><span className="pill">Rating <b>{sq.rating}</b></span><span className="pill">Chem <b>{sq.chem.total}/33</b></span><span className="pill">Spent <b>{k(spent)}</b></span></div></div>
      <div className="pitch">
        <i className="circle" />
        {sq.slots.map((s, i) => { const c = sq.cards[i]; return (
          <div key={s.id} className="pslot" style={{ left: s.x + "%", top: s.y + "%" }}>
            {c && <CardView card={c} tilt={false} onClick={() => openDetail(c)} />}
            <span className="lbl">{s.pos}<span className="ch">{[0, 1, 2].map((q) => <i key={q} className={q < sq.chem.per[i] ? "on" : ""} />)}</span></span>
          </div>); })}
      </div>
      {steal && <p className="muted" style={{ margin: "10px 0 0" }}>Steal of the auction: <b style={{ color: "var(--lime)" }}>{card(steal.cardId).short} ({card(steal.cardId).overall})</b> for {steal.price.toLocaleString()}</p>}
    </section>
  );
}
function Squads({ st, me, send, local }: { st: AState; me: (0 | 1)[]; send: (a: AAction) => void; local: boolean }) {
  const mine = me[0];
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="headline good"><span>Auction over</span><h2>The squads</h2><p>Rating and chemistry both matter. In the match you'll make the calls at key moments.</p></div>
      <div className="center row">
        {local ? <button className="btn go big" onClick={() => send({ type: "ready", side: "both" })} autoFocus>Kick off</button>
          : st.ready[mine] ? <span className="pill">Waiting for {st.bidders[1 - mine].name}…</span>
          : <button className="btn go big" onClick={() => send({ type: "ready", side: mine })} autoFocus>Ready</button>}
      </div>
      <div className="grid2">{([0, 1] as const).map((s) => <MiniXI key={s} st={st} side={s} />)}</div>
    </div>
  );
}

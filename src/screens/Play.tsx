/* Draft Cup, FUT Draft style: pay to enter, draft an XI (with rerolls and face-down mystery picks),
   then play four knockout matches yourself. Rewards depend on how many wins you get. */
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useGame, cardOf, type Run, type MatchResult } from "../store";
import type { Card } from "../engine/catalog";
import { FORMATIONS, chemistry, teamRating, fit } from "../engine/squad";
import { ENTRY_FEE, LADDER, ROUNDS, ROUND_SKILL, captainOptions, draftOptions, makeRival, mysteryCard, randomFormations, signingOptions } from "../engine/draft";
import { newLive, playOut } from "../engine/live";
import { PACKS } from "../engine/packs";
import { CardView } from "../ui/CardView";
import { ArcadeMatch, type ArcadeResult } from "../ui/ArcadeMatch";
import { Coin, openDetail, sfx, toast } from "../ui/kit";
import type { ArcadeTeam } from "../engine/arcade";

const LOYALTY = 2;   // your own pulled cards play +2 in Draft Cup matches
const REROLLS = 2;

const teamCards = (team: Record<string, string>) => Object.fromEntries(Object.entries(team).map(([k, v]) => [k, cardOf(v)])) as Record<string, Card>;
function summary(formation: string, team: Record<string, string>) {
  const slots = FORMATIONS[formation]; const cards = slots.map((s) => (team[s.id] ? cardOf(team[s.id]) : undefined));
  const chem = chemistry(slots, cards);
  return { slots, cards, chem, rating: teamRating(cards.filter(Boolean).map((c) => c!.overall)) };
}
const packName = (id?: string) => PACKS.find((p) => p.id === id)?.name;
const newRun = (ticket?: Run["ticket"]): Run => ({ stage: "formation", formations: randomFormations(), team: {}, draftOpts: {}, round: 0, results: [], coinsWon: 0, rerolls: REROLLS, mystery: {}, revealed: [], ticket });

export default function Play({ goPacks }: { goPacks: () => void }) {
  const run = useGame((s) => s.run), setRun = useGame((s) => s.setRun), patch = useGame((s) => s.patchRun);
  if (!run) return <Hub onStart={(t) => { setRun(newRun(t)); sfx("walkout"); }} />;
  if (run.stage === "formation") return <PickFormation run={run} onPick={(f) => { patch({ formation: f, stage: "captain", captainOpts: withOwnCaptain(f, captainOptions(FORMATIONS[f])) }); sfx("flip"); }} />;
  if (run.stage === "captain") return <PickCaptain run={run} onPick={(o) => { patch({ team: { [o.slot]: o.cardId }, captainSlot: o.slot, stage: "draft" }); sfx("walkout"); }} />;
  if (run.stage === "draft") return <Draft run={run} />;
  if (run.stage === "cup") return <Cup run={run} />;
  if (run.stage === "sign") return <Sign run={run} />;
  return <Over run={run} goPacks={goPacks} />;
}

/** Your best pulled card (86+) joins the captain choices if it fits the formation. */
function withOwnCaptain(f: string, opts: { card: Card; slot: string }[]) {
  const out = opts.map((o) => ({ cardId: o.card.id, slot: o.slot }));
  const owned = useGame.getState().club.map((o) => cardOf(o.cardId)).filter((c) => c.overall >= 86).sort((a, b) => b.overall - a.overall);
  for (const c of owned) {
    if (out.some((o) => cardOf(o.cardId).baseId === c.baseId)) return out;
    const slot = FORMATIONS[f].find((s) => fit(c, s.pos) === "natural");
    if (slot) { out[out.length - 1] = { cardId: c.id, slot: slot.id }; return out; }
  }
  return out;
}

function Ladder({ wins, live }: { wins?: number; live?: boolean }) {
  return (
    <div className="ladder">
      {LADDER.map((r, i) => (
        <div key={i} className={`rung ${wins !== undefined && i === wins ? "now" : ""} ${wins !== undefined && i < wins ? "done" : ""} ${i === 4 ? "top" : ""}`}>
          <span className="w">{i === 4 ? "🏆 4" : i}<small>{i === 1 ? "win" : "wins"}</small></span>
          <span className="rw"><Coin />{r.coins.toLocaleString()}</span>
          {r.pack && <span className="pk">+ {packName(r.pack)}</span>}
          {live && wins === i && <i className="here">You</i>}
        </div>))}
    </div>
  );
}

function Hub({ onStart }: { onStart: (t?: Run["ticket"]) => void }) {
  const stats = useGame((s) => s.stats), coins = useGame((s) => s.coins), tokens = useGame((s) => s.tokens), set = useGame((s) => s.set);
  const pay = (t: "coins" | "token") => { if (t === "coins") set({ coins: coins - ENTRY_FEE }); else set({ tokens: tokens - 1 }); onStart(t); };
  return (
    <div className="hub">
      <motion.section className="tile hero" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <div className="hero-bg" />
        <div className="hero-copy">
          <span className="eyebrow">Ultimate Draft</span>
          <h1>Draft Cup</h1>
          <p>Draft an XI, then play four knockout matches yourself. The more you win, the bigger the prize.</p>
          <div className="row">
            {tokens > 0 && <button className="btn go big" onClick={() => pay("token")} autoFocus>Enter · use a draft token ({tokens})</button>}
            <button className={`btn big ${tokens > 0 ? "" : "go"}`} disabled={coins < ENTRY_FEE} onClick={() => pay("coins")} autoFocus={tokens === 0}>Enter · <Coin />{ENTRY_FEE.toLocaleString()}</button>
            {coins < ENTRY_FEE && tokens === 0 && <button className="btn big" onClick={() => onStart(undefined)}>Free practice (no rewards)</button>}
          </div>
        </div>
        <Ladder />
      </motion.section>
      <motion.section className="tile" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.06 }}>
        <h3>How a run works</h3>
        <ol className="steps">
          <li><b>1</b><div><strong>Draft</strong><span>Pick a formation and a captain, then 1 of 5 cards for each position. One option is a face-down <em>mystery</em> card: it could be an Icon or a dud. You get {REROLLS} rerolls.</span></div></li>
          <li><b>2</b><div><strong>Play</strong><span>Real matches on a pitch: you move, pass, shoot and tackle. Pace, shooting, passing and defending come from the cards. Chemistry boosts everyone.</span></div></li>
          <li><b>3</b><div><strong>Climb</strong><span>Rivals get stronger and smarter each round. Win to sign an upgrade. Lose and the run ends.</span></div></li>
        </ol>
      </motion.section>
      <motion.section className="tile" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.12 }}>
        <h3>Your record</h3>
        <div className="kpis">
          <div className="kpi"><b>{stats.cups}</b><span>Cups won</span></div>
          <div className="kpi"><b>{stats.bestRound < 0 ? "–" : stats.bestRound >= 4 ? "Winner" : ROUNDS[stats.bestRound].replace("Round of 16", "R16")}</b><span>Best finish</span></div>
          <div className="kpi"><b>{stats.wins}/{stats.matches}</b><span>Games won</span></div>
          <div className="kpi"><b>{stats.goals}</b><span>Goals scored</span></div>
        </div>
        <p className="muted small">Cards you've pulled from packs can appear in your drafts and play <b>+{LOYALTY} OVR</b>. Win the cup to earn a draft token.</p>
      </motion.section>
    </div>
  );
}

function MiniPitch({ formation }: { formation: string }) {
  return <div className="minipitch">{FORMATIONS[formation].map((s) => <i key={s.id} style={{ left: s.x + "%", top: s.y + "%" }}><span>{s.pos}</span></i>)}</div>;
}
function StepHead({ step, title, sub }: { step: string; title: string; sub?: string }) {
  return <div className="headline"><span>{step}</span><h2>{title}</h2>{sub && <p>{sub}</p>}</div>;
}
function PickFormation({ run, onPick }: { run: Run; onPick: (f: string) => void }) {
  return (
    <section className="stagebox">
      <StepHead step="Draft · 1 of 3" title="Pick a formation" sub="This decides which positions you draft." />
      <div className="opts">{run.formations.map((f, i) => (
        <motion.button key={f} className="opt" onClick={() => onPick(f)} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.08 }}>
          <MiniPitch formation={f} /><b>{f}</b></motion.button>))}</div>
    </section>
  );
}
function PickCaptain({ run, onPick }: { run: Run; onPick: (o: { cardId: string; slot: string }) => void }) {
  return (
    <section className="stagebox">
      <StepHead step={`Draft · 2 of 3 · ${run.formation}`} title="Pick your captain" sub="Your superstar. Build the team around them." />
      <div className="captains">{run.captainOpts!.map((o, i) => { const c = cardOf(o.cardId); return (
        <motion.div key={o.cardId} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.1 + i * 0.12 }} className="capt">
          <CardView card={c} size="lg" onClick={() => onPick(o)} label={`Pick ${c.name} as captain`} />
          <button className="btn" onClick={() => openDetail(c)}>Stats</button>
        </motion.div>); })}</div>
    </section>
  );
}

function Draft({ run }: { run: Run }) {
  const patch = useGame((s) => s.patchRun), club = useGame((s) => s.club);
  const { slots, cards, chem, rating } = summary(run.formation!, run.team);
  const empty = slots.filter((s) => !run.team[s.id]);
  const [sel, setSel] = useState<string | undefined>(empty[0]?.id);
  const [flipping, setFlipping] = useState<string | null>(null);
  const slot = slots.find((s) => s.id === sel && !run.team[s.id]) ?? empty[0];
  const owned = useMemo(() => new Set(club.map((o) => o.cardId)), [club]);
  const taken = new Set(Object.values(run.team).map((id) => cardOf(id).baseId));
  const roll = (pos: string) => {
    const opts = draftOptions(pos, taken, Math.random, owned, 4);
    const myst = mysteryCard(pos, new Set([...taken, ...opts.map((c) => c.baseId)]));
    return { opts: opts.map((c) => c.id), myst: myst?.id };
  };
  useEffect(() => {
    if (!slot || run.draftOpts[slot.id]) return;
    const r = roll(slot.pos);
    patch({ draftOpts: { ...run.draftOpts, [slot.id]: r.opts }, mystery: { ...run.mystery, ...(r.myst ? { [slot.id]: r.myst } : {}) } });
  }, [slot?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const options = slot ? (run.draftOpts[slot.id] ?? []).map(cardOf).filter((c) => !taken.has(c.baseId)) : [];
  const myst = slot && run.mystery?.[slot.id] ? cardOf(run.mystery[slot.id]) : undefined;
  const pickCard = (c: Card) => {
    const team = { ...run.team, [slot!.id]: c.id }; patch({ team }); sfx(c.overall >= 88 ? "walkout" : "flip");
    setSel(slots.find((s) => !team[s.id])?.id);
  };
  const pickMystery = () => {
    if (!myst || flipping) return;
    setFlipping(myst.id); sfx("walkout");
    setTimeout(() => { setFlipping(null); toast(myst.overall >= 86 ? `Mystery: ${myst.name} ${myst.overall}!` : `Mystery: ${myst.name} ${myst.overall}… unlucky`); pickCard(myst); }, 1300);
  };
  const reroll = () => {
    if (!slot || !run.rerolls) return;
    const r = roll(slot.pos);
    patch({ draftOpts: { ...run.draftOpts, [slot.id]: r.opts }, mystery: { ...run.mystery, ...(r.myst ? { [slot.id]: r.myst } : {}) }, rerolls: run.rerolls - 1 }); sfx("flip");
  };
  const enterCup = () => {
    const r = makeRival(0); patch({ stage: "cup", rival: { name: r.name, formation: r.formation, team: Object.fromEntries(Object.entries(r.team).map(([k, v]) => [k, v.id])) } }); sfx("win");
  };
  const stars = Math.max(1, Math.min(5, Math.round(((rating - 78) / 10) * 3 + (chem.total / 33) * 2)));
  return (
    <div className="draft">
      <section>
        <div className="sidehead"><div><span className="eyebrow">Draft · 3 of 3 · {run.formation}</span><h2>Build your XI</h2></div>
          <div className="row"><span className="pill">{empty.length ? "Avg OVR" : "Rating"} <b>{empty.length ? Math.round(cards.reduce((a, c) => a + (c?.overall ?? 0), 0) / Math.max(1, 11 - empty.length)) : rating}</b></span><span className="pill">Chem <b>{chem.total}/33</b></span><span className="pill stars" aria-label={`${stars} star draft`}>{"★".repeat(stars)}<em>{"★".repeat(5 - stars)}</em></span></div></div>
        <Pitch slots={slots} cards={cards} chem={chem.per} selected={slot?.id} onSlot={(id) => { if (!run.team[id]) { setSel(id); sfx("tap"); } }} />
      </section>
      <section className="panel glass">
        {slot ? (<>
          <div className="sidehead"><h2>Pick your {slot.pos}</h2>
            <button className="btn" onClick={reroll} disabled={!run.rerolls || !!flipping}>↻ Reroll <span className="muted">({run.rerolls ?? 0} left)</span></button></div>
          <p className="muted small" style={{ marginTop: 0 }}>The green tag shows how much chemistry a player adds. The face-down card is a gamble.</p>
          <div className="draftopts">
            {options.map((c, i) => {
              const after = chemistry(slots, slots.map((s, j) => (s.id === slot.id ? c : cards[j]))).total - chem.total;
              return (
                <motion.div key={c.id} className="dopt" initial={{ y: 30, opacity: 0, rotateY: 80 }} animate={{ y: 0, opacity: 1, rotateY: 0 }} transition={{ delay: i * 0.07 }}>
                  <CardView card={c} size="md" onClick={() => !flipping && pickCard(c)} label={`Draft ${c.name}`} badge={owned.has(c.id) ? `YOURS +${LOYALTY}` : undefined} />
                  <span className={`tag ${after > 0 ? "new" : ""}`}>{after > 0 ? `+${after} chem` : "+0 chem"}</span>
                </motion.div>);
            })}
            {myst && (
              <motion.div className="dopt" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}>
                <AnimatePresence mode="wait">
                  {flipping ? (
                    <motion.div key="f" initial={{ rotateY: -90, scale: 1.15 }} animate={{ rotateY: 0, scale: 1.15 }} transition={{ duration: 0.45 }}><CardView card={myst} size="md" tilt={false} /></motion.div>
                  ) : (
                    <motion.button key="b" className="mystery" onClick={pickMystery} aria-label="Pick the mystery card" exit={{ rotateY: 90 }} transition={{ duration: 0.3 }}>
                      <span>?</span><b>Mystery</b><small>Icon… or a dud</small>
                    </motion.button>)}
                </AnimatePresence>
                <span className="tag gold">Gamble</span>
              </motion.div>)}
          </div>
        </>) : (
          <div className="stagebox" style={{ padding: 20 }}>
            <h2>Squad complete</h2>
            <p className="muted lead">Rating <b>{rating}</b> · Chemistry <b>{chem.total}/33</b> · {"★".repeat(stars)} draft</p>
            <p className="muted">Rivals: <b>82 → 84 → 86 → 88</b>, and their AI gets sharper each round.</p>
            <button className="btn go big" onClick={enterCup} autoFocus>Enter the cup</button>
          </div>
        )}
      </section>
    </div>
  );
}

function Pitch({ slots, cards, chem, selected, onSlot }: { slots: ReturnType<typeof summary>["slots"]; cards: (Card | undefined)[]; chem: number[]; selected?: string; onSlot?: (id: string) => void }) {
  return (
    <div className="pitch" aria-label="Your XI">
      <i className="circle" />
      {slots.map((s, i) => { const c = cards[i]; return (
        <div key={s.id} className={`pslot ${selected === s.id ? "sel" : ""}`} style={{ left: s.x + "%", top: s.y + "%" }}>
          {c ? <CardView card={c} tilt={false} onClick={() => openDetail(c)} /> : <button className="slotbtn" onClick={() => onSlot?.(s.id)} aria-label={`Draft ${s.pos}`}>{s.pos}</button>}
          {c && <span className="lbl">{s.pos}<span className="ch" aria-label={`${chem[i]} chemistry`}>{[0, 1, 2].map((k) => <i key={k} className={k < chem[i] ? "on" : ""} />)}</span></span>}
        </div>); })}
    </div>
  );
}

function Bracket({ run }: { run: Run }) {
  return <div className="bracket">{ROUNDS.map((r, i) => { const res = run.results[i]; return (
    <div key={r} className={`br ${i === run.round && !res ? "now" : ""} ${res ? (res.won ? "w" : "l") : ""}`}>
      <span>{r}</span><b>{res ? `${res.gf}–${res.ga}${res.pens ? ` (${res.pens[0]}–${res.pens[1]}p)` : ""}` : i === run.round ? "Next" : "–"}</b></div>); })}
    <div className={`br trophy ${run.champion ? "w" : ""}`}><span>🏆</span><b>{run.champion ? "Champions" : "Cup"}</b></div></div>;
}

function arcadeTeam(name: string, formation: string, team: Record<string, string>, boost?: Record<string, number>): ArcadeTeam {
  return { name, formation, team: teamCards(team), boost };
}

/** Pay out the ladder reward for a finished run. */
function finishRun(run: Run, champion: boolean) {
  const g = useGame.getState(); const wins = run.results.filter((r) => r.won).length;
  const st = g.stats;
  g.set({ stats: { ...st, bestRound: Math.max(st.bestRound, champion ? 4 : run.round), cups: st.cups + (champion ? 1 : 0) }, tokens: g.tokens + (champion ? 1 : 0) });
  if (run.ticket) {
    const r = LADDER[wins]; g.grant({ kind: "coins", n: r.coins }); if (r.pack) g.grant({ kind: "pack", pack: r.pack });
    g.patchRun({ coinsWon: r.coins });
  }
  g.patchRun({ stage: "over", champion });
}

function Cup({ run }: { run: Run }) {
  const patch = useGame((s) => s.patchRun), record = useGame((s) => s.recordMatch), club = useGame((s) => s.club);
  const [playing, setPlaying] = useState(false);
  const me = summary(run.formation!, run.team);
  const rv = run.rival!; const them = summary(rv.formation, rv.team);
  const boost = useMemo(() => { const owned = new Set(club.map((o) => o.cardId)); return Object.fromEntries(Object.entries(run.team).filter(([, id]) => owned.has(id)).map(([slot]) => [slot, LOYALTY])); }, [club, run.team]);
  const wins = run.results.filter((r) => r.won).length;
  const done = (m: MatchResult) => {
    record(m, 0); setPlaying(false);
    useGame.getState().progress({ goals: m.gf, cupWins: m.won ? 1 : 0, cups: m.won && run.round === 3 ? 1 : 0 }).forEach(toast);
    const r = useGame.getState().run!;
    if (!m.won) { finishRun(r, false); sfx("lose"); return; }
    sfx("win");
    if (run.round === 3) { finishRun(r, true); return; }
    const opts = signingOptions(FORMATIONS[run.formation!], teamCards(run.team));
    patch({ stage: "sign", signOpts: opts.map((o) => ({ slot: o.slot, cardId: o.card.id })) });
  };
  const sim = () => {
    const st = playOut(newLive([{ name: "You", formation: run.formation!, team: run.team, boost }, { name: rv.name, formation: rv.formation, team: rv.team }], [true, true], true));
    done({ rival: rv.name, gf: st.score[0], ga: st.score[1], pens: st.penScore, won: st.winner === 0 });
  };
  if (playing) return (
    <ArcadeMatch home={arcadeTeam("You", run.formation!, run.team, boost)} away={arcadeTeam(rv.name, rv.formation, rv.team)} skill={ROUND_SKILL[run.round]} knockout title={`${ROUNDS[run.round]} · vs ${rv.name}`}
      onDone={(r: ArcadeResult) => done({ rival: rv.name, gf: r.gf, ga: r.ga, pens: r.pens, won: r.won })} />
  );
  return (
    <div className="cupscreen">
      <Bracket run={run} />
      <section className="matchup tile">
        <div className="side"><span className="eyebrow">You</span><span className="big num">{me.rating}</span><span className="muted">Chem {me.chem.total}/33 · {run.formation}</span></div>
        <div className="vsmid">
          <span className="eyebrow">{ROUNDS[run.round]}</span><h2>VS</h2>
          <button className="btn go big" onClick={() => { setPlaying(true); sfx("flip"); }} autoFocus>▶ Play match</button>
          <button className="btn" onClick={sim} title="The match is simulated: you don't control anything">Quick sim</button>
        </div>
        <div className="side r"><span className="eyebrow">{rv.name}</span><span className="big num">{them.rating}</span><span className="muted">{rv.formation} · AI {["Amateur", "Pro", "World Class", "Legendary"][run.round]}</span></div>
      </section>
      <div className="grid2">
        <section className="tile"><h3>Your XI</h3><div className="cardgrid">{me.cards.map((c) => c && <CardView key={c.id} card={c} size="sm" onClick={() => openDetail(c)} />)}</div></section>
        <section className="tile">
          <h3>On the line</h3>
          <Ladder wins={wins} live />
          <div className="row" style={{ marginTop: 12 }}><button className="btn danger" onClick={() => { if (confirm("Abandon this run? You get the reward for your wins so far.")) finishRun(run, false); }}>Abandon run</button></div>
        </section>
      </div>
      <section className="tile"><h3>{rv.name}</h3><div className="cardgrid">{them.cards.map((c) => c && <CardView key={c.id} card={c} size="sm" onClick={() => openDetail(c)} />)}</div></section>
    </div>
  );
}

function Sign({ run }: { run: Run }) {
  const patch = useGame((s) => s.patchRun);
  const me = summary(run.formation!, run.team);
  const advance = (team: Record<string, string>) => {
    const round = run.round + 1; const r = makeRival(round, Math.random, run.results.map((x) => x.rival));
    patch({ team, round, stage: "cup", signOpts: undefined, rival: { name: r.name, formation: r.formation, team: Object.fromEntries(Object.entries(r.team).map(([k, v]) => [k, v.id])) } });
  };
  return (
    <section className="stagebox">
      <Bracket run={run} />
      <div className="headline good"><span>You won!</span><h2>Sign a player</h2><p>Pick one upgrade for the {ROUNDS[run.round + 1]}.</p></div>
      <div className="opts">{(run.signOpts ?? []).map((o, i) => { const inC = cardOf(o.cardId), outC = cardOf(run.team[o.slot]); const pos = FORMATIONS[run.formation!].find((s) => s.id === o.slot)!.pos;
        const newChem = chemistry(me.slots, me.slots.map((s, j) => (s.id === o.slot ? inC : me.cards[j]))).total;
        return (
          <motion.button key={o.cardId} className="opt" onClick={() => { advance({ ...run.team, [o.slot]: o.cardId }); sfx("walkout"); }} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.1 }}>
            <div className="optcards"><CardView card={outC} size="sm" tilt={false} className="dim" /><span className="arrow">→</span><CardView card={inC} size="sm" tilt={false} /></div>
            <b>{pos}: {inC.short}</b><span className="muted">{outC.overall} → {inC.overall} · chem {me.chem.total} → {newChem}</span>
          </motion.button>); })}</div>
      <div className="center"><button className="btn" onClick={() => advance(run.team)}>Keep my team</button></div>
    </section>
  );
}

function Over({ run, goPacks }: { run: Run; goPacks: () => void }) {
  const setRun = useGame((s) => s.setRun);
  const wins = run.results.filter((r) => r.won).length; const r = LADDER[wins];
  return (
    <section className="stagebox">
      <Bracket run={run} />
      <motion.div className={`splash ${run.champion ? "good goal" : "bad"}`} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <h1>{run.champion ? "Champions! 🏆" : run.results.length ? `Out in the ${ROUNDS[run.results.length - 1]}` : "Run abandoned"}</h1>
        <p>{wins} {wins === 1 ? "win" : "wins"}{run.ticket ? ` · ${r.coins.toLocaleString()} coins${r.pack ? ` + ${packName(r.pack)}` : ""}` : " · practice run, no rewards"}{run.champion ? " · +1 draft token" : ""}</p>
      </motion.div>
      <Ladder wins={wins} />
      <div className="row center">
        <button className="btn go big" onClick={() => setRun(null)} autoFocus>Back to Draft Cup</button>
        {r.pack && run.ticket && <button className="btn big" onClick={() => { setRun(null); goPacks(); }}>Open your pack</button>}
      </div>
    </section>
  );
}

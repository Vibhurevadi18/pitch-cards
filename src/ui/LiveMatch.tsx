/* The live match screen. Works for vs-AI, two players on one device, and online:
   `me` lists the sides this device may decide for. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { getCard } from "../engine/catalog";
import { TACTICS, type LiveState, type Tactic } from "../engine/live";
import { CardView } from "./CardView";
import { sfx } from "./kit";

export type LiveUiAction = { type: "choose"; side: 0 | 1; opt: string } | { type: "tactic"; side: 0 | 1; t: Tactic };
const card = (id: string) => getCard(id)!;
const SIDE_CLASS = ["p0", "p1"];

/** A countdown that starts when `key` changes (so it works on any device's clock). */
function useCountdown(key: string | number | undefined, ms: number) {
  const [start, setStart] = useState(() => Date.now()); const [, bump] = useState(0);
  useEffect(() => { setStart(Date.now()); }, [key]);
  useEffect(() => { if (key == null) return; const t = setInterval(() => bump((x) => x + 1), 100); return () => clearInterval(t); }, [key]);
  return Math.max(0, 1 - (Date.now() - start) / ms);
}

export function LiveMatch({ live, me, onAct, title, footer }: { live: LiveState; me: (0 | 1)[]; onAct: (a: LiveUiAction) => void; title?: string; footer?: ReactNode }) {
  const names = live.teams.map((t) => t.name);
  // sounds on transitions (works on the guest's device too)
  const prev = useRef({ ev: live.events.length, phase: live.phase, pen: live.penShown });
  useEffect(() => {
    const p = prev.current;
    if (live.events.length > p.ev) { const e = live.events[live.events.length - 1]; sfx(e.kind === "goal" ? "goal" : e.key ? "flip" : "tap"); }
    if (live.phase !== p.phase) { if (live.phase === "moment") sfx("walkout"); if (live.phase === "half") sfx("win"); if (live.phase === "done") sfx("win"); }
    if (live.penShown > p.pen && live.pens) sfx(live.pens[live.penShown - 1].scored ? "goal" : "lose");
    prev.current = { ev: live.events.length, phase: live.phase, pen: live.penShown };
  }, [live]);

  const m = live.moment;
  const momentLeft = useCountdown(live.phase === "moment" ? `${m?.min}-${m?.decider}` : undefined, 12000);
  const halfLeft = useCountdown(live.phase === "half" ? "half" : undefined, 15000);
  const shownPens = live.pens?.slice(0, live.penShown) ?? [];
  const ps = [0, 1].map((s) => shownPens.filter((p) => p.side === s && p.scored).length);

  return (
    <div className="match live">
      {title && <div className="center eyebrow">{title}</div>}
      <div className="board">
        <div className="tm p0"><b>{names[0]}</b><span className="muted">{live.tactics[0] ? TACTICS[live.tactics[0]].label : "Choosing…"}</span></div>
        <div className="score num">{live.score[0]}<span className="muted">–</span>{live.score[1]}</div>
        <div className="tm r p1"><b>{names[1]}</b><span className="muted">{live.tactics[1] ? TACTICS[live.tactics[1]].label : "Choosing…"}</span></div>
        <div className="mclock" style={{ gridColumn: "1 / -1" }}><i style={{ width: `${(Math.min(live.minute, 90) / 90) * 100}%` }} /><span className="num">{live.phase === "half" ? "HT" : live.minute >= 90 ? "FT" : `${live.minute}'`}</span></div>
      </div>

      <AnimatePresence mode="wait">
        {live.phase === "moment" && m && (
          <motion.section key={`m${m.min}`} className={`panel moment ${SIDE_CLASS[m.decider]}`} initial={{ y: 30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -20 }}>
            <div className="mhead">
              <span className="eyebrow">{m.min}' · Key moment</span>
              <h2>{m.kind === "attack" ? `${names[m.attack]} break forward!` : `${names[m.attack]} are through on goal!`}</h2>
              <p className="muted">{me.includes(m.decider) ? <><b className="who">{names[m.decider]}</b>, your call.</> : <>Waiting for <b className="who">{names[m.decider]}</b> to decide…</>}</p>
              <div className="clock"><i style={{ width: `${momentLeft * 100}%` }} className={momentLeft < 0.3 ? "hot" : ""} /></div>
            </div>
            <div className="mopts">
              {m.opts.map((o, i) => (
                <motion.button key={o.id} className="mopt" disabled={!me.includes(m.decider)} onClick={() => onAct({ type: "choose", side: m.decider, opt: o.id })}
                  initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 + i * 0.08 }}>
                  <CardView card={card(o.who)} size="sm" tilt={false} />
                  <div><b>{o.label}</b><span>{o.sub}</span></div>
                  <strong className={m.kind === "attack" ? "good" : "bad"}>{Math.round(o.p * 100)}%<small>{m.kind === "attack" ? "goal chance" : "goal risk"}</small></strong>
                </motion.button>))}
            </div>
          </motion.section>
        )}
        {live.phase === "half" && (
          <motion.section key="half" className="panel moment half" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mhead"><span className="eyebrow">Half time · {live.score[0]}–{live.score[1]}</span><h2>Team talk</h2><p className="muted">Pick a tactic for the second half.</p>
              <div className="clock"><i style={{ width: `${halfLeft * 100}%` }} /></div></div>
            <div className="halfs">
              {([0, 1] as const).map((s) => (
                <div key={s} className={`halfside ${SIDE_CLASS[s]}`}>
                  <b className="who">{names[s]}</b>
                  {live.tactics[s] ? <span className="tag new">✓ {TACTICS[live.tactics[s]!].label}</span>
                    : me.includes(s) ? (Object.keys(TACTICS) as Tactic[]).map((t) => <button key={t} className="btn" onClick={() => onAct({ type: "tactic", side: s, t })}><b>{TACTICS[t].label}</b><small className="muted">{TACTICS[t].text}</small></button>)
                    : <span className="muted">Thinking…</span>}
                </div>))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {live.pens && live.minute >= 90 && (
        <div className="panel pens"><h3>Penalties</h3>
          {([0, 1] as const).map((s) => <div key={s} className={`penrow ${SIDE_CLASS[s]}`}><b>{names[s]}</b>{shownPens.filter((p) => p.side === s).map((p, i) => <motion.i key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} className={p.scored ? "in" : "out"} title={card(p.who).short}>{p.scored ? "●" : "✕"}</motion.i>)}<span className="num">{ps[s]}</span></div>)}
        </div>)}

      {live.phase === "done" && footer}

      <div className="feed">
        <AnimatePresence initial={false}>
          {[...live.events].reverse().map((e, i) => (
            <motion.div key={live.events.length - i} className={`fe ${e.kind} ${e.key ? "key" : ""} ${SIDE_CLASS[e.side]}`} initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
              <span className="num">{e.min}'</span>
              {e.kind === "goal" ? <b>⚽ {e.text}</b> : <span>{e.text}</span>}
              <em>{names[e.side]}</em>
            </motion.div>))}
        </AnimatePresence>
        {!live.events.length && <div className="empty">Kick-off…</div>}
      </div>

      <AnimatePresence>
        {live.flash && (
          <motion.div key={live.flash.until} className={`goalflash ${SIDE_CLASS[live.flash.side]} ${live.flash.goal ? "" : "stop"}`} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <h1>{live.flash.text}</h1><CardView card={card(live.flash.who)} size="md" tilt={false} /><b>{names[live.flash.side]}</b>
          </motion.div>)}
      </AnimatePresence>
    </div>
  );
}

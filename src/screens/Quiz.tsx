/* Crest Quiz: a player's career as a row of club crests with years. Guess who.
   Hints unlock on wrong guesses (nation, then club names). Each player pays coins once. */
import { useMemo, useState } from "react";
import { useGame } from "../store";
import { CAREERS, isRight, type Career } from "../data/careers";
import { CATALOG } from "../engine/catalog";
import { Crest, Flag } from "../ui/CardView";
import { Coin, sfx, toast } from "../ui/kit";
import { Flap } from "../ui/Flap";

export const QUIZ_PAY = [4000, 2500, 1500];   // by guess number; a match win pays 3,000
const NAMES = [...new Set([...CAREERS.map((c) => c.name), ...CATALOG.all.map((c) => c.name)])].sort();

function pick(done: string[], not?: string): Career {
  const fresh = CAREERS.filter((c) => !done.includes(c.name) && c.name !== not);
  const pool = fresh.length ? fresh : CAREERS.filter((c) => c.name !== not);
  return pool[Math.floor(Math.random() * pool.length)];
}

export default function Quiz() {
  const done = useGame((s) => s.quizDone), set = useGame((s) => s.set), grant = useGame((s) => s.grant);
  const [p, setP] = useState(() => pick(done));
  const [wrong, setWrong] = useState<string[]>([]), [guess, setGuess] = useState(""), [over, setOver] = useState<"won" | "lost" | null>(null);
  const paid = useMemo(() => done.includes(p.name), [done, p]);
  const left = QUIZ_PAY.length - wrong.length;

  const submit = (e: React.FormEvent) => {
    e.preventDefault(); if (!guess.trim() || over) return;
    if (isRight(guess, p)) {
      setOver("won"); sfx("coin");
      if (!paid) { toast(grant({ kind: "coins", n: QUIZ_PAY[wrong.length] })); set({ quizDone: [...done, p.name] }); }
      else toast("Correct! (already solved, no coins)");
    } else {
      const w = [...wrong, guess.trim()]; setWrong(w); sfx("tap");
      if (w.length >= QUIZ_PAY.length) setOver("lost");
    }
    setGuess("");
  };
  const next = () => { setP(pick(useGame.getState().quizDone, p.name)); setWrong([]); setOver(null); setGuess(""); };
  const showNames = wrong.length >= 2 || !!over;

  const mask = p.name.toUpperCase().replace(/[^\s]/g, "■");   // one blank tile per letter: the length is the first clue

  return (
    <section className="panel quiz">
      <header className="qhead">
        <div>
          <h2>Who's this?</h2>
          <p className="muted">Every club, in order. Each wrong guess unlocks a hint and lowers the fee.</p>
        </div>
        <div className="qfee">
          <span className="muted small">{paid ? "Solved before, no fee" : "Fee"}</span>
          {!paid && <b><Coin />{(QUIZ_PAY[wrong.length] ?? 0).toLocaleString()}</b>}
          <span className="muted small">{done.length} of {CAREERS.length} solved</span>
        </div>
      </header>

      <div className="qboard">
        <div className="qname"><Flap text={over ? p.name.toUpperCase() : mask} label={over ? p.name : "Hidden player name"} /></div>
        <div className="qrow qhd" aria-hidden="true"><span /><span>Club</span><span>Years</span><span>Status</span></div>
        <ol className="qrows" aria-label="Career path">
          {p.spells.map((s, i) => {
            const now = s.years.endsWith("-");
            return (
              <li key={`${p.name}${i}`} className="qrow" style={{ "--d": i } as React.CSSProperties}>
                <Crest club={s.club} className="pathcrest" />
                <span className="bclub">{showNames ? <Flap text={s.club.toUpperCase()} label={s.club} /> : <span className="muted">Hidden</span>}</span>
                <Flap text={now ? `${s.years.slice(0, 4)}  NOW` : s.years.padEnd(9, " ")} label={now ? `${s.years.slice(0, 4)} to now` : s.years} />
                <span className={now ? "bstat now" : "bstat"}>{now ? "Current" : i === p.spells.length - 1 ? "Final club" : "Departed"}</span>
              </li>);
          })}
        </ol>
      </div>

      <div className="hints">
        {wrong.length >= 1 || over ? <span className="pill"><Flag nation={p.nation} className="flag" /> {p.nation}</span> : <span className="pill muted">Hint 1 · nation</span>}
        {showNames ? null : <span className="pill muted">Hint 2 · club names</span>}
        {wrong.map((w, i) => <span key={i} className="pill wrong">✗ {w}</span>)}
      </div>

      {over ? (
        <div className="qend">
          <b className={over}>{over === "won" ? "Signed." : "Not this time."} {p.name}</b>
          <button className="btn go big" onClick={next} autoFocus>Next player</button>
        </div>
      ) : (
        <form className="qform" onSubmit={submit}>
          <input list="quiz-names" value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Name or surname" aria-label="Your guess" autoComplete="off" autoFocus />
          <datalist id="quiz-names">{NAMES.map((n) => <option key={n} value={n} />)}</datalist>
          <button className="btn go big" disabled={!guess.trim()}>Guess <small>{left} left</small></button>
          <button type="button" className="btn ghost" onClick={() => setOver("lost")}>Give up</button>
        </form>
      )}
    </section>
  );
}

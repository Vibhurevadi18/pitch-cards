/* Crest Quiz: a player's career as a board of club crests and years. Guess who.
   The nation is free; more hints cost coins. Wrong guesses lower the fee. Each player pays the fee once. */
import { useEffect, useId, useMemo, useState } from "react";
import { useGame } from "../store";
import { CAREERS, hiddenLetters, isRight, maskName, suggest, type Career } from "../data/careers";
import { CATALOG } from "../engine/catalog";
import { Crest, Flag } from "../ui/CardView";
import { Coin, sfx, toast } from "../ui/kit";
import { Flap } from "../ui/Flap";
import Showdown from "./Showdown";

export const QUIZ_PAY = [4000, 2500, 1500];   // by guess number; a match win pays 3,000
export const HINT_COST = { initials: 400, letter: 250, clubs: 800 };
const NAMES = [...new Set([...CAREERS.map((c) => c.name), ...CATALOG.all.map((c) => c.name)])].sort();

function pick(done: string[], not?: string): Career {
  const fresh = CAREERS.filter((c) => !done.includes(c.name) && c.name !== not);
  const pool = fresh.length ? fresh : CAREERS.filter((c) => c.name !== not);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** The Quiz tab: two games. An invite link (#duel=CODE) opens straight in the friend's Showdown room. */
export default function Quiz() {
  const [code] = useState(() => location.hash.match(/^#duel=([A-Z0-9]{4})$/i)?.[1].toUpperCase());
  const [game, setGame] = useState<"who" | "six">(code ? "six" : "who");
  useEffect(() => { if (location.hash.startsWith("#duel=")) history.replaceState(null, "", location.pathname); }, []);
  return <>
    <div className="quizswitch" role="group" aria-label="Choose a quiz">
      <button className={`btn ${game === "who" ? "go" : ""}`} aria-pressed={game === "who"} onClick={() => setGame("who")}>Who's this?</button>
      <button className={`btn ${game === "six" ? "go" : ""}`} aria-pressed={game === "six"} onClick={() => setGame("six")}>Six-a-side Showdown</button>
    </div>
    {game === "who" ? <WhoQuiz /> : <Showdown code={code} />}
  </>;
}

function WhoQuiz() {
  const done = useGame((s) => s.quizDone), set = useGame((s) => s.set), grant = useGame((s) => s.grant), coins = useGame((s) => s.coins);
  const [hint, setHint] = useState({ initials: false, clubs: false, letters: [] as number[] });
  const [p, setP] = useState(() => pick(done));
  const [wrong, setWrong] = useState<string[]>([]), [guess, setGuess] = useState(""), [over, setOver] = useState<"won" | "lost" | null>(null);
  const [active, setActive] = useState(-1), [closed, setClosed] = useState(false);
  // not on arrival: a focused input swallows the Q/E tab shortcuts, trapping keyboard users on this tab
  const [round, setRound] = useState(0);
  const paid = useMemo(() => done.includes(p.name), [done, p]);
  const left = QUIZ_PAY.length - wrong.length;
  const list = useMemo(() => suggest(guess, NAMES), [guess]);
  const open = !closed && list.length > 0 && !list.some((n) => n === guess);
  const lid = useId();

  const check = (g: string) => {
    if (!g.trim() || over) return;
    if (isRight(g, p)) {
      setOver("won"); sfx("coin");
      if (!paid) { toast(grant({ kind: "coins", n: QUIZ_PAY[wrong.length] })); set({ quizDone: [...done, p.name] }); }
      else toast("Correct! Already solved, so no fee this time");
    } else {
      const w = [...wrong, g.trim()]; setWrong(w); sfx("tap");
      if (w.length >= QUIZ_PAY.length) setOver("lost");
    }
    setGuess(""); setActive(-1);
  };
  const choose = (n: string) => { setGuess(n); setActive(-1); setClosed(true); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % list.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? list.length - 1 : a - 1)); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(list[active]); }
    else if (e.key === "Escape") setClosed(true);
  };
  const next = () => { setRound((r) => r + 1); setP(pick(useGame.getState().quizDone, p.name)); setWrong([]); setOver(null); setGuess(""); setHint({ initials: false, clubs: false, letters: [] }); };
  const initials = hint.initials, showNames = hint.clubs || !!over;
  const hidden = hiddenLetters(p.name, initials, hint.letters);
  const buy = (k: keyof typeof HINT_COST) => {
    const cost = HINT_COST[k], have = useGame.getState().coins;
    if (have < cost) { toast("Not enough coins for that hint"); return; }
    set({ coins: have - cost }); sfx("flip");
    setHint((h) => k === "letter" ? { ...h, letters: [...h.letters, hidden[Math.floor(Math.random() * hidden.length)]] } : { ...h, [k]: true });
  };

  return (
    <section className="panel quiz">
      <header className="qhead">
        <div>
          <h2>Who's this?</h2>
          <p className="muted">Every club, in order. Buy hints if you're stuck. Each wrong guess lowers the fee.</p>
        </div>
        <div className="qfee">
          <span className="muted small">{paid ? "Solved before, no fee" : "Fee"}</span>
          {!paid && <b><Coin />{(QUIZ_PAY[wrong.length] ?? 0).toLocaleString()}</b>}
          <span className="muted small">{done.length} of {CAREERS.length} solved</span>
        </div>
      </header>

      <div className="qboard">
        <div className="qname">
          <Flap text={over ? p.name.toUpperCase() : maskName(p.name, initials, hint.letters)} label={over ? p.name : "Hidden player name"} />
          <span className="qnation"><Flag nation={p.nation} className="flag" />{p.nation}</span>
        </div>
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

      {!over && (
        <div className="hintshop" aria-label="Hints">
          <span className="muted small">Hints</span>
          <button className="btn hint" disabled={hint.initials || coins < HINT_COST.initials} onClick={() => buy("initials")}>Initials <span><Coin />{HINT_COST.initials}</span></button>
          <button className="btn hint" disabled={hidden.length <= 1 || coins < HINT_COST.letter} onClick={() => buy("letter")}>A letter <span><Coin />{HINT_COST.letter}</span></button>
          <button className="btn hint" disabled={hint.clubs || coins < HINT_COST.clubs} onClick={() => buy("clubs")}>Club names <span><Coin />{HINT_COST.clubs}</span></button>
        </div>)}
      {wrong.length > 0 && <div className="hints">{wrong.map((w, i) => <span key={i} className="pill wrong">✗ {w}</span>)}</div>}

      {over ? (
        <div className="qend">
          <b className={over}>{over === "won" ? "Signed." : "Not this time."} {p.name}</b>
          <button className="btn go big" onClick={next} autoFocus>Next player</button>
        </div>
      ) : (
        <form className="qform" onSubmit={(e) => { e.preventDefault(); check(guess); }}>
          <div className="qcombo">
            <input value={guess} onChange={(e) => { setGuess(e.target.value); setActive(-1); setClosed(false); }} onKeyDown={onKey} onBlur={() => setClosed(true)} onFocus={() => setClosed(false)}
              placeholder="Type a name or surname" aria-label="Your guess" autoComplete="off" autoFocus={round > 0}
              role="combobox" aria-expanded={open} aria-controls={lid} aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `${lid}-${active}` : undefined} />
            {open && (
              <ul className="qlist" id={lid} role="listbox">
                {list.map((n, i) => (
                  <li key={n} id={`${lid}-${i}`} role="option" aria-selected={i === active} className={i === active ? "on" : ""}
                    onMouseDown={(e) => { e.preventDefault(); choose(n); }} onMouseEnter={() => setActive(i)}>{n}</li>))}
              </ul>)}
          </div>
          <button className="btn go big" disabled={!guess.trim()}>Guess <small>{left} left</small></button>
          <button type="button" className="btn ghost" onClick={() => setOver("lost")}>Give up</button>
        </form>
      )}
    </section>
  );
}

/* Crest Quiz: a player's career as a board of club crests and years. Guess who.
   The nation is free; more hints cost coins. Wrong guesses lower the fee. Each player pays the fee once. */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useGame } from "../store";
import { CAREERS, hiddenLetters, isRight, type Career } from "../data/careers";
import { CareerBoard, GuessBox } from "../ui/CareerBoard";
import { Coin, sfx, toast } from "../ui/kit";
import { DUEL_PRIZE } from "../engine/showdown";
import Showdown from "./Showdown";
import WhoDuel, { type Duel } from "./WhoDuel";
import "./snow.css";

const SnowGoals = lazy(() => import("./SnowGoals"));

export const QUIZ_PAY = [6000, 4000, 2500]; // by guess number; an auction win pays 8,000
export const HINT_COST = { initials: 400, letter: 250, clubs: 800 };

function pick(done: string[], not?: string): Career {
  const fresh = CAREERS.filter((c) => !done.includes(c.name) && c.name !== not);
  const pool = fresh.length ? fresh : CAREERS.filter((c) => c.name !== not);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** The Quiz tab: three games. An invite link opens straight in the friend's room: #duel=CODE for Showdown, #who=CODE for Who's this? */
export default function Quiz() {
  const [invite] = useState(() => location.hash.match(/^#(duel|who)=([A-Z0-9]{4})$/i)),
    kind = invite?.[1].toLowerCase(),
    code = invite?.[2].toUpperCase();
  const [game, setGame] = useState<"who" | "six">(kind === "duel" ? "six" : "who");
  const [snow, setSnow] = useState(false);
  const [duel, setDuel] = useState<Duel | null>(kind === "who" && code ? { role: "guest", code } : null);
  useEffect(() => {
    if (/^#(duel|who)=/i.test(location.hash)) history.replaceState(history.state, "", location.pathname);
  }, []);
  return (
    <>
      {snow && (
        <Suspense fallback={null}>
          <SnowGoals onLeave={() => setSnow(false)} />
        </Suspense>
      )}
      <button className="snowcta" onClick={() => setSnow(true)}>
        <i className="snow-lights" aria-hidden="true" />
        <b>Snow Goals</b>
        <span>Name a player and watch them shoot. Rarer names score better goals.</span>
        <em>Play</em>
      </button>
      <div className="quizswitch" role="group" aria-label="Choose a quiz">
        <button
          className={`btn ${game === "who" ? "go" : ""}`}
          aria-pressed={game === "who"}
          onClick={() => setGame("who")}
        >
          Who's this?
        </button>
        <button
          className={`btn ${game === "six" ? "go" : ""}`}
          aria-pressed={game === "six"}
          onClick={() => setGame("six")}
        >
          Six-a-side Showdown
        </button>
      </div>
      {game === "six" ? (
        <Showdown code={kind === "duel" ? code : undefined} />
      ) : duel ? (
        <WhoDuel {...duel} onLeave={() => setDuel(null)} />
      ) : (
        <>
          <Challenge onGo={setDuel} />
          <WhoQuiz />
        </>
      )}
    </>
  );
}

function Challenge({ onGo }: { onGo: (d: Duel) => void }) {
  const [code, setCode] = useState(""),
    join = () => code.length === 4 && onGo({ role: "guest", code });
  return (
    <section className="panel whovs">
      <div>
        <h3>1v1 a friend</h3>
        <p className="muted small">Same player, same clues. First to name him wins the round. Best of 5.</p>
      </div>
      <button className="btn go" onClick={() => onGo({ role: "host", code: "" })}>
        Challenge a friend{" "}
        <small>
          <Coin /> {DUEL_PRIZE.online.toLocaleString()}
        </small>
      </button>
      <div className="herojoin">
        <span>Got a code?</span>
        <input
          className="codein"
          placeholder="CODE"
          aria-label="Who's this room code"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && join()}
        />
        <button className="btn" disabled={code.length !== 4} onClick={join}>
          Join
        </button>
      </div>
    </section>
  );
}

function WhoQuiz() {
  const done = useGame((s) => s.quizDone),
    set = useGame((s) => s.set),
    grant = useGame((s) => s.grant),
    coins = useGame((s) => s.coins);
  const [hint, setHint] = useState({ initials: false, clubs: false, letters: [] as number[] });
  const [p, setP] = useState(() => pick(done));
  const [wrong, setWrong] = useState<string[]>([]),
    [over, setOver] = useState<"won" | "lost" | null>(null);
  // not on arrival: a focused input swallows the Q/E tab shortcuts, trapping keyboard users on this tab
  const [round, setRound] = useState(0);
  const top = useRef<HTMLElement>(null);
  const [paid, setPaid] = useState(() => done.includes(p.name)); // before this round: solving it now is not "solved before"
  const left = QUIZ_PAY.length - wrong.length;

  const check = (g: string) => {
    if (!g.trim() || over) return;
    if (isRight(g, p)) {
      setOver("won");
      sfx("coin");
      if (!paid) {
        toast(grant({ kind: "coins", n: QUIZ_PAY[wrong.length] }));
        set({ quizDone: [...done, p.name] });
      } else toast("Correct! Already solved, so no fee this time");
    } else {
      const w = [...wrong, g.trim()];
      setWrong(w);
      sfx("tap");
      if (w.length >= QUIZ_PAY.length) setOver("lost");
    }
  };
  const next = () => {
    setRound((r) => r + 1);
    const solved = useGame.getState().quizDone,
      n = pick(solved, p.name);
    setP(n);
    setPaid(solved.includes(n.name));
    setWrong([]);
    setOver(null);
    setHint({ initials: false, clubs: false, letters: [] });
    top.current?.scrollIntoView?.();
  };
  const hidden = hiddenLetters(p.name, hint.initials, hint.letters);
  const buy = (k: keyof typeof HINT_COST) => {
    const cost = HINT_COST[k],
      have = useGame.getState().coins;
    if (have < cost) {
      toast("Not enough coins for that hint");
      return;
    }
    set({ coins: have - cost });
    sfx("flip");
    setHint((h) =>
      k === "letter"
        ? { ...h, letters: [...h.letters, hidden[Math.floor(Math.random() * hidden.length)]] }
        : { ...h, [k]: true },
    );
  };

  return (
    <section className="panel quiz" ref={top}>
      <header className="qhead">
        <div>
          <h2>Who's this?</h2>
          <p className="muted">Every club, in order. Buy hints if you're stuck. Each wrong guess lowers the fee.</p>
        </div>
        <div className="qfee">
          <span className="muted small">{paid ? "Solved before, no fee" : "Fee"}</span>
          {!paid && (
            <b>
              <Coin />
              {(QUIZ_PAY[wrong.length] ?? 0).toLocaleString()}
            </b>
          )}
          <span className="muted small">
            {done.length} of {CAREERS.length} solved
          </span>
        </div>
      </header>

      <CareerBoard p={p} over={!!over} initials={hint.initials} letters={hint.letters} clubs={hint.clubs} />

      {!over && (
        <div className="hintshop" role="group" aria-label="Hints">
          <span className="muted small">Hints</span>
          <button
            className="btn hint"
            disabled={hint.initials || coins < HINT_COST.initials}
            onClick={() => buy("initials")}
          >
            Initials{" "}
            <span>
              <Coin />
              {HINT_COST.initials}
            </span>
          </button>
          <button
            className="btn hint"
            disabled={hidden.length <= 1 || coins < HINT_COST.letter}
            onClick={() => buy("letter")}
          >
            A letter{" "}
            <span>
              <Coin />
              {HINT_COST.letter}
            </span>
          </button>
          <button className="btn hint" disabled={hint.clubs || coins < HINT_COST.clubs} onClick={() => buy("clubs")}>
            Club names{" "}
            <span>
              <Coin />
              {HINT_COST.clubs}
            </span>
          </button>
        </div>
      )}
      {wrong.length > 0 && (
        <div className="hints">
          {wrong.map((w, i) => (
            <span key={i} className="pill wrong">
              ✗ {w}
            </span>
          ))}
        </div>
      )}

      {over ? (
        <div className="qend">
          <b className={over}>
            {over === "won" ? "Signed." : "Not this time."} {p.name}
          </b>
          <button className="btn go big" onClick={next} autoFocus>
            Next player
          </button>
        </div>
      ) : (
        <GuessBox
          onGuess={check}
          left={left}
          focus={round > 0 && matchMedia("(pointer: fine)").matches /* a phone keyboard would cover the clues */}
        >
          <button type="button" className="btn ghost" onClick={() => setOver("lost")}>
            Give up
          </button>
        </GuessBox>
      )}
    </section>
  );
}

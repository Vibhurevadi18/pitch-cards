/* The two pieces both Who's this? games share: the career board and the guess box. */
import { useId, useMemo, useState } from "react";
import { CAREERS, maskName, suggest, type Career } from "../data/careers";
import { CATALOG } from "../engine/catalog";
import { Crest, Flag } from "./CardView";
import { Flap } from "./Flap";

const NAMES = [...new Set([...CAREERS.map((c) => c.name), ...CATALOG.all.map((c) => c.name)])].sort();

export function CareerBoard({
  p,
  over,
  initials,
  letters,
  clubs,
}: {
  p: Career;
  over: boolean;
  initials: boolean;
  letters?: number[];
  clubs: boolean;
}) {
  const showNames = clubs || over;
  return (
    <div className="qboard">
      <div className="qname">
        <Flap
          text={over ? p.name.toUpperCase() : maskName(p.name, initials, letters)}
          label={over ? p.name : "Hidden player name"}
        />
        <span className="qnation">
          <Flag nation={p.nation} className="flag" />
          {p.nation}
        </span>
      </div>
      <div className="qrow qhd" aria-hidden="true">
        <span />
        <span>Club</span>
        <span>Years</span>
        <span>Status</span>
      </div>
      <ol className="qrows" aria-label="Career path">
        {p.spells.map((s, i) => {
          const now = s.years.endsWith("-");
          return (
            <li key={`${p.name}${i}`} className="qrow" style={{ "--d": i } as React.CSSProperties}>
              <Crest club={s.club} className="pathcrest" />
              <span className="bclub">
                {showNames ? (
                  <Flap text={s.club.toUpperCase()} label={s.club} />
                ) : (
                  <span className="muted">Hidden</span>
                )}
              </span>
              <Flap
                text={now ? `${s.years}NOW` : s.years.padEnd(9, " ")}
                label={now ? `${s.years.slice(0, 4)} to now` : s.years}
              />
              <span className={now ? "bstat now" : "bstat"}>
                {now ? "Current" : i === p.spells.length - 1 ? "Last club" : "Departed"}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function GuessBox({
  onGuess,
  left,
  focus,
  children,
  names = NAMES,
  hint = "Type a name or surname",
}: {
  onGuess: (g: string) => void;
  /** tries left, where they are counted */
  left?: number;
  focus: boolean;
  children?: React.ReactNode;
  names?: string[];
  hint?: string;
}) {
  const [guess, setGuess] = useState(""),
    [active, setActive] = useState(-1),
    [closed, setClosed] = useState(false);
  const list = useMemo(() => suggest(guess, names), [guess, names]);
  const open = !closed && list.length > 0 && !list.some((n) => n === guess);
  const lid = useId();
  const choose = (n: string) => {
    setGuess(n);
    setActive(-1);
    setClosed(true);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % list.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? list.length - 1 : a - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      choose(list[active]);
    } else if (e.key === "Escape") setClosed(true);
  };
  return (
    <form
      className="qform"
      onSubmit={(e) => {
        e.preventDefault();
        if (guess.trim()) onGuess(guess);
        setGuess("");
        setActive(-1);
      }}
    >
      <div className="qcombo">
        <input
          value={guess}
          onChange={(e) => {
            setGuess(e.target.value);
            setActive(-1);
            setClosed(false);
          }}
          onKeyDown={onKey}
          onBlur={() => setClosed(true)}
          onFocus={() => setClosed(false)}
          placeholder={hint}
          aria-label="Your guess"
          autoComplete="off"
          autoFocus={focus}
          role="combobox"
          aria-expanded={open}
          aria-controls={lid}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${lid}-${active}` : undefined}
        />
        {open && (
          <ul className="qlist" id={lid} role="listbox">
            {list.map((n, i) => (
              <li
                key={n}
                id={`${lid}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? "on" : ""}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(n);
                }}
                onMouseEnter={() => setActive(i)}
              >
                {n}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button className="btn go big" disabled={!guess.trim()}>
        Guess {left !== undefined && <small>{left} left</small>}
      </button>
      {children}
    </form>
  );
}

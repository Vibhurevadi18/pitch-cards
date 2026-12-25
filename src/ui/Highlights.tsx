/* Match highlights after the auction: line-ups → a TV broadcast of the key moments (score bug, momentum,
   commentary, GOAL takeovers, a penalty you call) → onDone shows the result. The timeline comes from the
   simulated result, so watching or skipping always ends on the same score. Runs per device, no network. */
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { getCard, type Card } from "../engine/catalog";
import { FORMATIONS } from "../engine/squad";
import { squadOf, type Bidder, type MatchResult } from "../engine/auction";
import { CATS, battles, show } from "../engine/showdown";
import type { Dir } from "../engine/clash";
import { highlights, manOfTheMatch, momentum, penStory, playerRatings, type HEvent } from "../engine/highlights";
import { Replay } from "../engine/replay";
import { MatchView } from "./MatchView";
import { CardView } from "./CardView";
import { focusStill, sfx, useScrollTo } from "./kit";

const card = (id: string) => getCard(id)!;
const abbr = (n: string) =>
  n
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase() || "???";
/** Line-ups kick off by themselves after this long. */
const INTRO_MS = 7000;
// ms per quiet minute and pauses after each kind of moment (fast mode; normal doubles them).
// Measured: about 35–55s including the 7s line-ups.
const TICK = 95,
  HOLD: Record<HEvent["kind"], number> = {
    goal: 2600,
    pen: 2300,
    save: 1000,
    miss: 900,
    stop: 900,
    card: 700,
    info: 450,
  };
const PEN_MS = 5000;
/** Real seconds each moment is acted out on the pitch before it is called (fast mode). */
const ACT: Partial<Record<HEvent["kind"], number>> = { goal: 3200, save: 2600, miss: 2400, stop: 2400 };
const DIRS: Dir[] = ["L", "C", "R"];
const DIR_TEXT: Record<Dir, string> = { L: "left", C: "down the middle", R: "right" };
const DIR_ICON: Record<Dir, string> = { L: "←", C: "●", R: "→" };
type Flash = { side: 0 | 1; who: string; text: string; goal: boolean };

export function Highlights({
  bs,
  formation,
  result,
  me,
  onDone,
}: {
  bs: [Bidder, Bidder];
  formation: string;
  result: MatchResult;
  me: (0 | 1)[];
  onDone: () => void;
}) {
  const tl = useMemo(() => highlights(bs, formation, result), [bs, formation, result]);
  const names = bs.map((b) => b.name);
  // made once: online, every heartbeat sends a new `bs` object and must not restart the match
  const [replay] = useState(
    () =>
      new Replay(
        bs.map((b) =>
          FORMATIONS[formation].filter((s) => b.team[s.id]).map((slot) => ({ slot, card: card(b.team[slot.id]) })),
        ),
      ),
  );
  const [acting, setActing] = useState(false); // the next moment is being played out on the pitch
  const [phase, setPhase] = useState<"intro" | "play" | "pen">("intro");
  const [minute, setMinute] = useState(0);
  const [shown, setShown] = useState(0); // events revealed so far
  const [hold, setHold] = useState(0); // ms to pause before the clock moves on
  const [ht, setHt] = useState(false);
  const [fast, setFast] = useState(true);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [penText, setPenText] = useState<Record<number, string>>({});
  const k = fast ? 1 : 2;
  const top = useScrollTo<HTMLDivElement>(phase === "intro");
  const events = tl.slice(0, shown);
  const score = [0, 1].map((s) => events.filter((e) => e.kind === "goal" && e.side === s).length);

  useEffect(() => {
    if (phase !== "intro") return;
    const t = setTimeout(() => {
      setPhase("play");
      sfx("whistle");
    }, INTRO_MS);
    return () => clearTimeout(t);
  }, [phase]);

  /** Show event i (a penalty's text depends on the pick). */
  const reveal = (i: number, story?: string) => {
    const e = tl[i];
    if (story) setPenText((p) => ({ ...p, [i]: story }));
    setShown(i + 1);
    setActing(false);
    if (e.kind === "goal") replay.restart((1 - e.side) as 0 | 1, 2.2 * k);
    if (e.kind === "goal") {
      setFlash({ side: e.side, who: e.who, text: "GOAL!", goal: true });
      sfx("goal");
      sfx("crowd");
    } else if (e.kind === "pen" && e.pen === "saved") {
      setFlash({ side: (1 - e.side) as 0 | 1, who: e.by!, text: "PENALTY SAVED!", goal: false });
      sfx("crowd");
    } else if (e.kind === "save" || e.kind === "stop") sfx("flip");
    setHold(HOLD[e.kind] * k);
  };

  useEffect(() => {
    if (phase !== "play") return;
    if (hold) {
      const t = setTimeout(() => {
        setHold(0);
        setFlash(null);
      }, hold);
      return () => clearTimeout(t);
    }
    const e = tl[shown];
    if (e && e.min <= minute) {
      if (acting) {
        const t = setTimeout(() => reveal(shown), ACT[e.kind]! * k);
        return () => clearTimeout(t);
      }
      if (e.kind === "pen") {
        replay.penalty(e);
        setPhase("pen");
        sfx("walkout");
        return;
      }
      // a penalty goal was already acted out as the penalty
      if (ACT[e.kind] && !(tl[shown - 1]?.kind === "pen" && e.kind === "goal")) {
        replay.attack(e, (ACT[e.kind]! / 1000) * 0.97);
        setActing(true);
        return;
      }
      reveal(shown);
      return;
    }
    if (minute >= 90) {
      sfx("whistle");
      const t = setTimeout(onDone, 1400 * k);
      return () => clearTimeout(t);
    }
    if (minute === 45 && !ht) {
      setHt(true);
      sfx("whistle");
      setHold(1300 * k);
      return;
    }
    const t = setTimeout(() => setMinute((m) => m + 1), TICK * k);
    return () => clearTimeout(t);
    // deps matter: the auction screen re-renders every 50ms and must not restart these timers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, hold, shown, minute, ht, k, acting]);

  const pen = phase === "pen" ? tl[shown] : undefined;
  // who calls the penalty: the taker's side if it is on this device, otherwise the keeper's
  const takerPicks = pen ? me.includes(pen.side) || !me.includes((1 - pen.side) as 0 | 1) : true;
  const takePen = (d: Dir) => {
    if (!pen) return;
    const { shot, dive } = penStory(pen.pen!, d, takerPicks, shown);
    const t = card(pen.who).short,
      g = card(pen.by!).short;
    setPhase("play");
    replay.penaltyShot(pen.side, pen.pen === "goal");
    if (pen.pen === "saved") replay.restart((1 - pen.side) as 0 | 1, 2);
    reveal(
      shown,
      pen.pen === "saved"
        ? `${g} guesses ${DIR_TEXT[dive]} and SAVES ${t}'s penalty!`
        : `${t} goes ${DIR_TEXT[shot]}, ${g} dives ${DIR_TEXT[dive]}…`,
    );
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase !== "pen") return;
    const t = setTimeout(() => takePen(DIRS[shown % 3]), PEN_MS);
    return () => clearTimeout(t);
  }, [phase, shown]);

  const clock = phase === "intro" ? "KO" : minute === 45 && hold && ht ? "HT" : minute >= 90 ? "FT" : `${minute}'`;
  const mom = momentum(events, minute);

  return (
    <MotionConfig reducedMotion="user">
      <div className="match lm" ref={top}>
        <div className="scorebug lm-bug">
          <div className="sb-main">
            <span className="sb-team p0" title={names[0]}>
              {abbr(names[0])}
            </span>
            <span
              className="sb-score num"
              role="status"
              aria-label={`${names[0]} ${score[0]}, ${names[1]} ${score[1]}`}
            >
              {score[0]}
              <i>-</i>
              {score[1]}
            </span>
            <span className="sb-team p1" title={names[1]}>
              {abbr(names[1])}
            </span>
            <span className={`sb-clock num ${phase === "play" && !hold ? "lm-tick" : ""}`}>{clock}</span>
          </div>
          <div className="sb-bar">
            <i style={{ width: `${(minute / 90) * 100}%` }} />
          </div>
          <div
            className="lm-mom"
            role="img"
            aria-label={`Momentum: ${Math.abs(mom) < 0.15 ? "even" : names[mom > 0 ? 0 : 1]}`}
          >
            <span className="p0">{names[0]}</span>
            <div className="lm-mombar">
              <i style={{ width: `${50 + mom * 50}%` }} />
            </div>
            <span className="p1">{names[1]}</span>
          </div>
        </div>

        <div className="row center lm-ctl">
          {phase !== "intro" && (
            <button className="btn" aria-pressed={fast} onClick={() => setFast(!fast)}>
              {fast ? "▶▶ Highlights" : "▶ Slower"}
            </button>
          )}
          <button className="btn" onClick={onDone}>
            Skip to result
          </button>
        </div>

        <AnimatePresence mode="wait">
          {phase === "intro" && (
            <Lineups
              key="intro"
              bs={bs}
              formation={formation}
              onKick={() => {
                setPhase("play");
                sfx("whistle");
              }}
            />
          )}
          {pen && (
            <motion.section
              key={`pen${shown}`}
              className={`panel moment lm-pen p${takerPicks ? pen.side : 1 - pen.side}`}
              initial={{ y: 30, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <div className="mhead">
                <span className="eyebrow">
                  {pen.min}' · Penalty to {names[pen.side]}
                </span>
                <h2>{takerPicks ? `${card(pen.who).short} steps up…` : `${card(pen.by!).short} on the line…`}</h2>
                <p className="muted">{takerPicks ? "Pick your corner." : "Pick your dive."}</p>
                <div className="clock">
                  <i className="lm-penclock" style={{ animationDuration: `${PEN_MS}ms` }} />
                </div>
              </div>
              <div className="mopts">
                {DIRS.map((d, i) => (
                  <motion.button
                    key={d}
                    className="mopt"
                    onClick={() => takePen(d)}
                    autoFocus={i === 0}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.1 + i * 0.08 }}
                  >
                    <CardView card={card(takerPicks ? pen.who : pen.by!)} size="sm" tilt={false} />
                    <div>
                      <b>
                        {takerPicks
                          ? { L: "Bottom left", C: "Down the middle", R: "Bottom right" }[d]
                          : { L: "Dive left", C: "Stand tall", R: "Dive right" }[d]}
                      </b>
                      <span>
                        {takerPicks
                          ? { L: "Placed into the corner", C: "Bold. Saved if he stays", R: "Power across the keeper" }[
                              d
                            ]
                          : {
                              L: "Guess his favourite side",
                              C: "Gamble he goes down the middle",
                              R: "Go the other way",
                            }[d]}
                      </span>
                    </div>
                    <strong className="lm-dir" aria-hidden="true">
                      {DIR_ICON[d]}
                    </strong>
                  </motion.button>
                ))}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {phase !== "intro" && <MatchView replay={replay} minute={minute} clock={clock} slow={k} />}

        {phase !== "intro" && (
          <div className="feed" role="log" aria-label="Commentary">
            <AnimatePresence initial={false}>
              {events
                .map((e, i) => ({ e, i }))
                .reverse()
                .map(({ e, i }) => (
                  <motion.div
                    key={i}
                    className={`fe ${e.kind === "card" ? "booking" : e.kind} ${e.kind !== "info" ? "key" : ""} p${e.side}`}
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <span className="num">{e.min}'</span>
                    {e.kind === "goal" ? (
                      <b>{e.text}</b>
                    ) : e.kind === "card" ? (
                      <span>
                        <i className="lm-yc" role="img" aria-label="Yellow card" /> {e.text}
                      </span>
                    ) : (
                      <span>{penText[i] ?? e.text}</span>
                    )}
                    <em>{names[e.side]}</em>
                  </motion.div>
                ))}
            </AnimatePresence>
            {!events.length && <div className="empty">Kick-off…</div>}
          </div>
        )}

        <AnimatePresence>
          {flash && (
            <motion.div
              key={`${shown}`}
              className={`goalflash lm-flash p${flash.side} ${flash.goal ? "goal" : "stop"}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <i className="lm-rays" aria-hidden="true" />
              <motion.h1
                initial={{ scale: flash.goal ? 2.6 : 1.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 14 }}
              >
                {flash.text}
              </motion.h1>
              <motion.div
                initial={{ y: 50, rotateY: 80, opacity: 0 }}
                animate={{ y: 0, rotateY: 0, opacity: 1 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 180, damping: 16 }}
              >
                <CardView card={card(flash.who)} size="lg" tilt={false} />
              </motion.div>
              <b>{card(flash.who).name}</b>
              {flash.goal && (
                <span className="lm-flashscore num">
                  {abbr(names[0])} {score[0]} – {score[1]} {abbr(names[1])} · {minute}'
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

/* pre-match: both XIs on one pitch, star men face off */
function Lineups({ bs, formation, onKick }: { bs: [Bidder, Bidder]; formation: string; onKick: () => void }) {
  const sides = bs.map((b) =>
    FORMATIONS[formation].filter((s) => b.team[s.id]).map((s) => ({ s, c: card(b.team[s.id]) })),
  );
  const avg = sides.map((xs) => Math.round(xs.reduce((a, x) => a + x.c.overall, 0) / Math.max(1, xs.length)));
  const star = sides.map((xs) => [...xs].sort((a, b) => b.c.overall - a.c.overall)[0]?.c);
  return (
    <motion.section
      className="panel lm-intro"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
    >
      <span className="eyebrow">Tonight's line-ups</span>
      <div className="lm-vs">
        <b className="p0">{bs[0].name}</b>
        <span className="num">
          {avg[0]} <small>OVR</small> v {avg[1]} <small>OVR</small>
        </span>
        <b className="p1">{bs[1].name}</b>
      </div>
      <div
        className="lm-pitch"
        role="img"
        aria-label={`${bs[0].name}: ${sides[0].map((x) => x.c.short).join(", ")}. ${bs[1].name}: ${sides[1].map((x) => x.c.short).join(", ")}.`}
      >
        <i className="lm-circle" />
        {sides.map((xs, side) =>
          xs.map(({ s, c }, i) => {
            const x = 7 + (92 - s.y) * 0.47,
              y = 6 + s.x * 0.88; // GK by its own goal, strikers near halfway
            return (
              <motion.div
                key={`${side}${s.id}`}
                className={`lm-tok p${side}`}
                style={{ left: `${side ? 100 - x : x}%`, top: `${side ? 100 - y : y}%` }}
                initial={{ opacity: 0, scale: 0.3 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.15 + i * 0.05 + side * 0.025 }}
              >
                <b className="num">{c.overall}</b>
                <span>{c.short}</span>
              </motion.div>
            );
          }),
        )}
      </div>
      <div className="lm-face">
        {star[0] && (
          <div className="p0">
            <span className="eyebrow">Star man</span>
            <CardView card={star[0]} size="md" />
          </div>
        )}
        <b className="lm-vsx">VS</b>
        {star[1] && (
          <div className="p1">
            <span className="eyebrow">Star man</span>
            <CardView card={star[1]} size="md" />
          </div>
        )}
      </div>
      <div className="row center">
        <button className="btn go big" onClick={onKick} ref={focusStill}>
          Kick off
        </button>
      </div>
      <div className="lm-introbar" aria-hidden="true">
        <i style={{ animationDuration: `${INTRO_MS}ms` }} />
      </div>
    </motion.section>
  );
}

/* full time: man of the match, stats, every player's rating (shown on the result screen, watched or skipped) */
const rateCls = (r: number) => (r >= 8 ? "hi" : r >= 7 ? "ok" : r < 6 ? "lo" : "");
export function FullTime({ bs, formation, result }: { bs: [Bidder, Bidder]; formation: string; result: MatchResult }) {
  const names = bs.map((b) => b.name);
  const tl = useMemo(() => highlights(bs, formation, result), [bs, formation, result]);
  const rs = useMemo(() => playerRatings(bs, formation, result, tl), [bs, formation, result, tl]);
  const motm = manOfTheMatch(rs);
  const stat = (side: 0 | 1, kinds: string[]) => tl.filter((e) => e.side === side && kinds.includes(e.kind)).length;
  const both = (kinds: string[]): [number, number] => [stat(0, kinds), stat(1, kinds)];
  const rows: [string, number, number][] = [
    ["Shots", ...(result.shots ?? both(["goal", "save", "miss", "stop"]))],
    ["On target", ...(result.onTarget ?? both(["goal", "save"]))],
    ...(result.shots ? [] : [["Yellow cards", ...both(["card"])] as [string, number, number]]),
  ];
  return (
    <section className="panel lm-ft">
      <div className={`lm-motm p${motm.side}`}>
        <span className="eyebrow">Man of the match</span>
        <CardView card={card(motm.id)} size="md" />
        <b className={`num lm-rt ${rateCls(motm.r)}`}>{motm.r.toFixed(1)}</b>
        <span className="muted">
          {names[motm.side]}
          {motm.goals ? ` · ${motm.goals} goal${motm.goals > 1 ? "s" : ""}` : ""}
        </span>
      </div>
      <div className="lm-ftside">
        <table className="lm-stats">
          <caption className="eyebrow">Match stats</caption>
          <thead>
            <tr>
              <th className="p0" scope="col">
                {abbr(names[0])}
              </th>
              <th scope="col">
                <span className="muted">Stat</span>
              </th>
              <th className="p1" scope="col">
                {abbr(names[1])}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([l, a, b]) => (
              <tr key={l}>
                <td className="num">{a}</td>
                <th scope="row">{l}</th>
                <td className="num">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="lm-stats">
          <caption className="eyebrow">Team battles</caption>
          <tbody>
            {battles(...(bs.map((b) => squadOf(b, formation).cards.filter((c) => !!c)) as [Card[], Card[]])).map(
              (x) => (
                <tr key={x.id}>
                  <td className={`num ${x.a > x.b ? "won" : ""}`}>{show(x.id, x.a)}</td>
                  <th scope="row">{CATS[x.id].title}</th>
                  <td className={`num ${x.b > x.a ? "won" : ""}`}>{show(x.id, x.b)}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
        <div className="lm-rates">
          {([0, 1] as const).map((side) => (
            <div key={side} className={`p${side}`}>
              <b className="who">{names[side]}</b>
              <ol>
                {rs
                  .filter((r) => r.side === side)
                  .map((r) => (
                    <li key={r.id} className={r.id === motm.id ? "motm" : ""}>
                      <span className="pos">{r.slot}</span>
                      <span className="nm">
                        {card(r.id).short}
                        {r.goals ? ` · ${r.goals} ${r.goals > 1 ? "goals" : "goal"}` : ""}
                      </span>
                      <b className={`num lm-rt ${rateCls(r.r)}`}>{r.r.toFixed(1)}</b>
                    </li>
                  ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

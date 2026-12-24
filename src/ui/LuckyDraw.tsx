/* Lucky draw: five reels deal your team, the rival's five flip, and it is straight into the 5v5. Rules: engine/lucky.ts. */
import { rivalFor } from "../engine/rivals";
import { Ladder } from "./Rivals";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MatchResult } from "../engine/auction";
import { getCard, type Card } from "../engine/catalog";
import { POOL } from "../engine/draft";
import {
  drawLucky,
  FORMATION,
  isRare,
  LINE_NAME,
  LINES,
  luckyBidder,
  luckyPay,
  respin,
  strengthOf,
  type Draw,
} from "../engine/lucky";
import { POS_GROUP } from "../engine/ratings";
import { mulberry32 } from "../engine/rng";
import { useGame } from "../store";
import { CardView, cutUrl } from "./CardView";
import { Coin, focusStill, sfx } from "./kit";
import { Confetti, glowOf } from "./PackOpening";
import { PlayMatch } from "./PlayMatch";
import "./lucky.css";

const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const best = (f: readonly Card[]) => [...f].sort((a, b) => b.overall - a.overall)[0];

/* ── the script of a draw: what happens when, in ms ── */
type Beat = { at: number; do: "land" | "burst" | "foe" | "vs" | "go"; i: number };
function script(cards: readonly Card[], slots: number[], full: boolean): Beat[] {
  const out: Beat[] = [];
  let t = full ? 250 : 350,
    rares = 0;
  slots.forEach((i, n) => {
    t += n === 3 ? 850 : 650; // the striker keeps you waiting
    out.push({ at: t, do: "land", i });
    if (!isRare(cards[i])) return;
    // a second or third big one in the same draw comes quicker, so a dream draw does not drag
    const k = rares++ ? 0.65 : 1;
    out.push({ at: (t += 460 * k), do: "burst", i });
    t += 440 * k;
  });
  if (full) {
    t += 250;
    for (let i = 0; i < LINES.length; i++) out.push({ at: (t += 140), do: "foe", i });
  }
  out.push({ at: (t += 380), do: "vs", i: 0 });
  out.push({ at: t + 450, do: "go", i: 0 });
  return out;
}
/** Reel speed (cards per ms), braking time, and the number of different cards on a reel. */
const SPEED = 1 / 75,
  BRAKE = 420,
  LOOP = 5;
/** Cards still to pass before a reel that lands at `end` stops. */
const left = (t: number, end: number) => {
  const d = end - t;
  if (d <= 0) return 0;
  const brake = (SPEED * BRAKE) / 2;
  return d > BRAKE ? brake + (d - BRAKE) * SPEED : brake * (d / BRAKE) ** 2;
};

type Slot = "spin" | "tease" | "in" | "rare";
const Back = ({ glow }: { glow?: string }) => (
  <div className="lk-back" style={{ "--glow": glow } as React.CSSProperties} aria-hidden="true">
    <b>TW</b>
  </div>
);

type Stage = { at: "draw" } | { at: "match" } | { at: "end"; result?: MatchResult; walked?: boolean; pay: number };

export function LuckyDraw({ name, onLeave }: { name: string; onLeave: () => void }) {
  const recent = useRef<string[]>([]);
  const deal = () => {
    const draw = drawLucky(mulberry32(seed()), useGame.getState().luckyStreak, recent.current);
    recent.current = [...draw.sides.flat().map((c) => c.baseId), ...recent.current].slice(0, 30);
    return { draw, rival: rivalFor(useGame.getState().luckyStreak).name, key: seed() };
  };
  const [game, setGame] = useState(deal),
    [stage, setStage] = useState<Stage>({ at: "draw" });
  const settled = useRef(false),
    kicked = useRef(false);
  const streak = useGame((g) => g.luckyStreak);
  // fetch the pitch while the reels spin
  useEffect(() => void import("./kick3d").catch(() => {}), []);
  const again = () => {
    settled.current = kicked.current = false;
    setGame(deal());
    setStage({ at: "draw" });
  };
  const settle = (result?: MatchResult) => {
    if (settled.current) return;
    settled.current = true;
    const g = useGame.getState();
    if (!result) {
      // no coins either way; walking off a match you had started is a loss, or a losing score could never end a streak
      if (kicked.current) g.set({ luckyStreak: 0 });
      return setStage({ at: "end", walked: kicked.current, pay: 0 });
    }
    const won = result.winner === 0,
      run = won ? g.luckyStreak + 1 : 0,
      pay = luckyPay(won, run);
    g.set({ luckyStreak: run, luckyBest: Math.max(g.luckyBest, run) });
    g.grant({ kind: "coins", n: pay });
    setStage({ at: "end", result, pay });
  };
  const { draw, rival } = game;
  if (stage.at === "match")
    return (
      <div
        onClickCapture={(e) => {
          if ((e.target as HTMLElement).closest(".pm3-go")) kicked.current = true;
        }}
      >
        <PlayMatch
          key={game.key}
          bs={[luckyBidder(name, draw.sides[0]), luckyBidder(rival, draw.sides[1])]}
          formation={FORMATION}
          streak={streak}
          onDone={settle}
          onSkip={() => settle()}
        />
      </div>
    );
  if (stage.at === "end")
    return <End draw={draw} names={[name, rival]} stage={stage} onAgain={again} onLeave={onLeave} />;
  return (
    <Reels
      key={game.key}
      draw={draw}
      names={[name, rival]}
      onSpin={(i) => {
        const next = respin(draw, i, mulberry32(seed()));
        setGame({ ...game, draw: next });
        return next;
      }}
      onGo={() => setStage({ at: "match" })}
      onLeave={onLeave}
    />
  );
}

function Reels({
  draw,
  names,
  onSpin,
  onGo,
  onLeave,
}: {
  draw: Draw;
  names: [string, string];
  onSpin: (slot: number) => Draw;
  onGo: () => void;
  onLeave: () => void;
}) {
  const [slots, setSlots] = useState<Slot[]>(() => LINES.map(() => "spin")),
    [foes, setFoes] = useState(0),
    [vs, setVs] = useState(false),
    [ready, setReady] = useState(false),
    [said, setSaid] = useState("");
  const [mine, them] = draw.sides,
    streak = useGame((g) => g.luckyStreak);
  // big names fly past on the reels, never the ones you or the rival get
  const passing = useMemo(() => {
    const out = new Set(draw.sides.flat().map((c) => c.baseId));
    return LINES.map((g) => {
      const xs = POOL.filter((c) => POS_GROUP[c.positions[0]] === g && c.overall >= 86 && cutUrl(c)),
        got: Card[] = [];
      for (let n = 0; n < 200 && got.length < LOOP - 1; n++) {
        const c = xs[Math.floor(Math.random() * xs.length)];
        if (!out.has(c.baseId)) {
          out.add(c.baseId);
          got.push(c);
        }
      }
      return got;
    });
    // chosen once per draw: a re-spin reuses the reel
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const root = useRef<HTMLElement>(null),
    strips = useRef<(HTMLDivElement | null)[]>([]),
    go = useRef<HTMLButtonElement>(null),
    run = useRef({ raf: 0, t: 0, beats: [] as Beat[] });

  const play = (cards: readonly Card[], list: Beat[]) => {
    const r = run.current,
      ends = new Map(list.filter((b) => b.do === "land").map((b) => [b.i, b.at]));
    cancelAnimationFrame(r.raf);
    r.t = 0;
    r.beats = [...list];
    let last = 0,
      tick = 0;
    const hit = (b: Beat, loud: boolean) => {
      const c = cards[b.i],
        noise: typeof sfx = (k) => loud && sfx(k);
      if (b.do === "land") {
        const rare = isRare(c);
        setSlots((s) => s.map((x, i) => (i === b.i ? (rare ? "tease" : "in") : x)));
        noise("boom");
        if (!rare) setSaid(`${LINE_NAME[b.i]}: ${c.name}, ${c.overall}`);
        shake(rare ? 3 : 5);
      } else if (b.do === "burst") {
        setSlots((s) => s.map((x, i) => (i === b.i ? "rare" : x)));
        setSaid(`${LINE_NAME[b.i]}: ${c.name}, ${c.overall}!`);
        noise("walkout");
        noise("crowd");
        if (loud) navigator.vibrate?.([20, 30, 60]);
        shake(11);
      } else if (b.do === "foe") {
        setFoes(b.i + 1);
        noise("flip");
      } else if (b.do === "vs") {
        setVs(true);
        noise("goal");
      } else setReady(true);
    };
    if (calm()) {
      list.forEach((b) => hit(b, false));
      sfx("win");
      return;
    }
    const frame = (now: number) => {
      r.t += last ? Math.min(60, now - last) : 0;
      last = now;
      while (r.beats.length && r.beats[0].at <= r.t) hit(r.beats.shift()!, true);
      let spinning = 0;
      for (const [i, end] of ends) {
        const el = strips.current[i];
        if (!el || r.t >= end) continue;
        spinning++;
        el.style.transform = `translateY(${(-(1 + (left(r.t, end) % LOOP)) / (LOOP + 3)) * 100}%)`;
      }
      // the clatter turns into a heartbeat as the reels run out
      if (spinning && r.t > tick) {
        sfx(spinning > 2 ? "tap" : "beat");
        tick = r.t + (spinning > 2 ? 150 : spinning === 2 ? 260 : 190);
      } else if (!spinning && r.beats[0]?.do === "burst" && r.t > tick) {
        sfx("beat");
        tick = r.t + 170;
      }
      if (r.beats.length) r.raf = requestAnimationFrame(frame);
    };
    r.raf = requestAnimationFrame(frame);
  };
  const shake = (px: number) =>
    root.current?.querySelector(".lk-floor")?.animate?.(
      [0, 1, -0.8, 0.5, -0.25, 0].map((k) => ({ transform: `translate(${k * px * 0.4}px, ${k * px}px)` })),
      { duration: 260, easing: "ease-out" },
    );
  /** A tap jumps to the next big beat, but never past the moment the teams stand face to face. */
  const hurry = () => {
    const r = run.current,
      next = r.beats.find((b) => b.do === "burst" || b.do === "vs" || (b.do === "land" && !isRare(mine[b.i])));
    if (next && next.at > r.t) r.t = next.at;
  };
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    play(mine, script(mine, [0, 1, 2, 3], true));
    return () => cancelAnimationFrame(run.current.raf);
    // one opening run per draw: re-spins start their own
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (ready) focusStill(go.current);
  }, [ready]);
  const again = (i: number) => {
    const next = onSpin(i).sides[0];
    setReady(false);
    setVs(false);
    setSlots((s) => s.map((x, j) => (j === i ? "spin" : x)));
    root.current?.focus({ preventScroll: true });
    play(next, script(next, [i], false));
  };
  const teased = slots.indexOf("tease"),
    free = draw.respun === undefined;
  return (
    <section
      ref={root}
      tabIndex={-1}
      className={`lk ${teased >= 0 ? "lk-hush" : ""} ${vs ? "lk-set" : ""}`}
      aria-label="Lucky draw"
      onPointerDown={(e) => !ready && !(e.target as HTMLElement).closest("button") && hurry()}
      onKeyDown={(e) => {
        if (ready || e.repeat || (e.key !== " " && e.key !== "Enter")) return;
        if ((e.target as HTMLElement).closest("button")) return;
        e.preventDefault();
        hurry();
      }}
    >
      <i className="lk-beams" aria-hidden="true" />
      <header>
        <button className="lk-quiet" onClick={onLeave}>
          Back
        </button>
        <h2>Lucky draw</h2>
        <span className="lk-run">{streak > 0 && `${streak} in a row`}</span>
      </header>
      <p className="lk-sr" role="status">
        {ready ? `${names[1]} has ${them.map((c) => c.short).join(", ")}. Ready to kick off.` : said}
      </p>
      <div className="lk-floor">
        <div className="lk-reels">
          {mine.map((c, i) => {
            const s = slots[i],
              glow = isRare(c) ? glowOf(c) : "#ffffff",
              reel = passing[i],
              prize = isRare(c) ? <Back glow={glow} /> : <CardView card={c} tilt={false} />;
            return (
              <div key={i} className={`lk-slot is-${s}`} style={{ "--glow": glow } as React.CSSProperties}>
                <div className="lk-win">
                  {s === "spin" ? (
                    <div className="lk-strip" aria-hidden="true" ref={(el) => void (strips.current[i] = el)}>
                      {[reel[3], prize, ...reel, prize, reel[0]].map((x, k) => (
                        <div key={k}>{"id" in x ? <CardView card={x} tilt={false} /> : x}</div>
                      ))}
                    </div>
                  ) : (
                    <>
                      {s === "rare" && (
                        <>
                          <i className="lk-rays" aria-hidden="true" />
                          <i className="lk-ring" aria-hidden="true" />
                        </>
                      )}
                      <div className="lk-prize" key={c.id}>
                        <div className="lk-front">
                          <CardView card={c} />
                        </div>
                        {isRare(c) && <Back glow={glow} />}
                      </div>
                    </>
                  )}
                </div>
                <div className="lk-label">
                  {ready && free ? (
                    <button className="lk-quiet" onClick={() => again(i)} aria-label={`Re-spin ${c.name}`}>
                      ↻ Re-spin
                    </button>
                  ) : (
                    LINE_NAME[i]
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="lk-versus" aria-hidden={!vs}>
          <span>{names[0]}</span>
          <b>{Math.round(strengthOf(mine))}</b>
          <i>VS</i>
          <b>{Math.round(strengthOf(them))}</b>
          <span>{names[1]}</span>
        </div>
        <div className="lk-foes">
          {them.map((c, i) => (
            <div key={c.id} className={i < foes ? "lk-up" : ""}>
              <div className="lk-front" aria-hidden={i >= foes}>
                <CardView card={c} size="xs" tilt={false} />
              </div>
              <Back />
            </div>
          ))}
        </div>
      </div>
      <footer>
        {ready ? (
          <>
            <button className="lk-go" ref={go} onClick={onGo}>
              Kick off
            </button>
            <p>{free ? "Not happy? Re-spin one card for free." : "That was your re-spin. Good luck."}</p>
          </>
        ) : (
          <p>Tap to hurry it along</p>
        )}
      </footer>
    </section>
  );
}

function End({
  draw,
  names,
  stage,
  onAgain,
  onLeave,
}: {
  draw: Draw;
  names: [string, string];
  stage: Extract<Stage, { at: "end" }>;
  onAgain: () => void;
  onLeave: () => void;
}) {
  const { result: r, walked, pay } = stage,
    won = r?.winner === 0,
    mine = draw.sides[0],
    streak = useGame((g) => g.luckyStreak),
    top = useGame((g) => g.luckyBest),
    go = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    focusStill(go.current);
    if (r) sfx(won ? "win" : "lose");
  }, []);
  const goals = (id: string) => r?.goals.filter((g) => g.cardId === id).length ?? 0;
  return (
    <section
      className={`lk lk-end ${won ? "lk-won" : ""}`}
      aria-label="Full time"
      style={{ "--glow": won ? glowOf(best(mine)) : "#8fa0bd" } as React.CSSProperties}
    >
      <i className="lk-beams" aria-hidden="true" />
      {won && !calm() && <Confetti color="#ffd36b" n={60} />}
      <div className="lk-sheet">
        <h2>{r ? (won ? "You win" : "You lose") : walked ? "You walked off" : "Match skipped"}</h2>
        {r && (
          <>
            <div className="lk-score" role="img" aria-label={`${names[0]} ${r.score[0]}, ${names[1]} ${r.score[1]}`}>
              <span>{names[0]}</span>
              <b>{r.score[0]}</b>
              <b>{r.score[1]}</b>
              <span>{names[1]}</span>
            </div>
            {r.pens && (
              <p>
                {r.pens[0]}–{r.pens[1]} on penalties
              </p>
            )}
            <ul className="lk-goals">
              {([0, 1] as const).map((s) => (
                <li key={s}>
                  {r.goals
                    .filter((g) => g.side === s)
                    .map((g, i) => (
                      <span key={i}>
                        {getCard(g.cardId)?.short} {g.min}'
                      </span>
                    ))}
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="lk-five">
          {mine.map((c) => (
            <CardView key={c.id} card={c} size="sm" badge={goals(c.id) ? `⚽ ${goals(c.id)}` : undefined} />
          ))}
        </div>
        <div className="lk-run lk-big">
          {won ? (
            <>
              <b>{streak}</b> win{streak === 1 ? "" : "s"} in a row
              {streak > 1 && (streak === top ? ", your best ever" : `, best ${top}`)}
            </>
          ) : r || walked ? (
            `${walked ? "Walking off counts as a loss. " : ""}${top ? `Best run: ${top}` : "Win the next one to start a run"}`
          ) : (
            streak > 0 && `Your run of ${streak} is safe`
          )}
        </div>
        <p className="lk-pay">
          {pay ? (
            <>
              <Coin /> +{pay.toLocaleString()} coins
              {won && luckyPay(true, streak + 1) > pay && (
                <small>Win the next one for +{luckyPay(true, streak + 1).toLocaleString()}</small>
              )}
            </>
          ) : (
            "No coins without a full match"
          )}
        </p>
        <Ladder streak={streak} />
        <div className="lk-ctas">
          <button className="lk-go" ref={go} onClick={onAgain}>
            Draw again
          </button>
          <button className="lk-quiet" onClick={onLeave}>
            Back
          </button>
        </div>
      </div>
    </section>
  );
}

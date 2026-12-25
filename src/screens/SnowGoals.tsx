/* Snow Goals: seven questions a day. Name somebody, and he walks out into the snow and shoots (engine/snow.ts). */
import { useEffect, useMemo, useRef, useState } from "react";
import RAW from "../data/players.json";
import { NATIONS } from "../data/clubs";
import { CATALOG, type Card } from "../engine/catalog";
import { GOLD, SIZE } from "../engine/kick";
import { RIVALS } from "../engine/rivals";
import { uid } from "../engine/rng";
import {
  PRESENT,
  ROUND,
  SECONDS,
  check,
  finish,
  questions,
  rarest,
  read,
  shooter,
  type Answer,
  type Question,
} from "../engine/snow";
import { Shot } from "../engine/shot";
import { useGame } from "../store";
import { GuessBox } from "../ui/CareerBoard";
import { CardView } from "../ui/CardView";
import type { Kick3D } from "../ui/kick3d";
import { makeMatchSound } from "../ui/matchSound";
import { Coin, sfx } from "../ui/kit";
import { SITE } from "./Auction";
import "../ui/match.css";
import "./snow.css";

const STARS = read(RAW),
  NAMES = STARS.map((s) => s.name),
  BY = new Map(STARS.map((s) => [s.name, s])),
  FROST = RIVALS.find((r) => r.venue === "snow")!,
  KEEPER = CATALOG.base.find((c) => c.positions[0] === "GK" && c.overall === 84)!,
  STEP = 1 / 60,
  FINISH = { tap: "Tap-in", curler: "Curler", volley: "Volley", bicycle: "Bicycle kick" } as const,
  RUNGS = Object.keys(FINISH) as (keyof typeof FINISH)[],
  rung = (points: number) => (finish(points) ?? "tap") as keyof typeof FINISH,
  today = () => new Date().toISOString().slice(0, 10);
/** Common answer to rare one, low step to high. `at` lights the one you got. */
const Steps = ({ at }: { at?: keyof typeof FINISH }) => (
  <ol className={`snow-steps ${at ? "lit" : ""}`}>
    {RUNGS.map((r) => (
      <li key={r} className={`${r} ${r === at ? "on" : ""}`}>
        <i />
        {FINISH[r]}
      </li>
    ))}
  </ol>
);
type Turn = { q: Question; a?: Answer; goal: boolean; points: number };
/** The word that lands with the ball. */
type Boom = { word: string; points?: number; kind: string };
type Stage = "intro" | "ask" | "walk" | "shoot" | "after" | "end";

export default function SnowGoals({ onLeave }: { onLeave: () => void }) {
  const paid = useGame((s) => s.snowDay),
    [daily, setDaily] = useState(() => paid !== today()),
    [seed, setSeed] = useState(today),
    qs = useMemo(() => questions(RAW, STARS, seed), [seed]);
  const [stage, setStage] = useState<Stage>("intro"),
    [turns, setTurns] = useState<Turn[]>([]),
    [answer, setAnswer] = useState<Answer>(),
    [left, setLeft] = useState(SECONDS),
    [wrong, setWrong] = useState(""),
    [ready, setReady] = useState<"loading" | "3d" | "flat">("loading"),
    [gift, setGift] = useState<{ card?: Card; coins: number }>(),
    [copied, setCopied] = useState(false),
    [boom, setBoom] = useState<Boom>(),
    [struck, setStruck] = useState(false);
  const q = qs[turns.length] as Question | undefined,
    last = turns.at(-1),
    goals = turns.filter((t) => t.goal).length,
    total = turns.reduce((n, t) => n + t.points, 0);
  const view = useRef<HTMLDivElement>(null),
    meter = useRef<HTMLDivElement>(null),
    world = useRef<Kick3D>(null),
    shot = useRef<Shot>(new Shot(shooter("Sunil Chhetri"), KEEPER, undefined, [0, 0])),
    hold = useRef(false),
    playing = useRef(false),
    finished = useRef<(goal: boolean) => void>(() => {}),
    worth = useRef(0);

  useEffect(() => {
    let dead = false,
      over = 0;
    const sound = makeMatchSound(),
      calm = matchMedia("(prefers-reduced-motion: reduce)").matches,
      fill = CATALOG.base.slice(0, SIZE - 1);
    const frame = (dt: number) => {
      const s = shot.current;
      s.k.beats = [];
      if (playing.current) {
        over += dt;
        const beats: typeof s.k.beats = [];
        while (over >= STEP) {
          over -= STEP;
          s.step(STEP, hold.current);
          beats.push(...s.k.beats);
        }
        s.k.beats = beats;
        if (beats.includes("goal")) {
          const { y, z } = s.k.ball,
            r = rung(worth.current);
          setBoom({
            word: y > 1.35 && Math.abs(z) > 1.5 ? "Top bins!" : `${FINISH[r]}!`,
            points: worth.current,
            kind: r,
          });
        } else if (beats.includes("save")) setBoom({ word: "Saved!", kind: "no" });
        else if (beats.includes("post")) setBoom({ word: "Off the post!", kind: "no" });
        meter.current?.style.setProperty("--charge", s.charge.toFixed(3));
        meter.current?.style.setProperty("--aim", s.aim.toFixed(3));
        meter.current?.classList.toggle("gold", s.gold);
        meter.current?.toggleAttribute("hidden", s.flying);
        setStruck(s.flying);
        if (s.done) {
          playing.current = false;
          queueMicrotask(() => finished.current(s.goal));
        }
      }
      sound.tick(dt, s.k, { hype: playing.current ? 0.7 : 0.1 });
      return s.k;
    };
    import("../ui/kick3d")
      .then((x) =>
        x.makeKick(
          view.current!,
          [
            [...fill, shooter("Sunil Chhetri")],
            [KEEPER, ...fill],
          ],
          ["You", FROST.name],
          FROST.kit,
          calm,
        ),
      )
      .then((w) => {
        if (dead) return w.stop();
        world.current = w;
        w.run(frame);
        setReady("3d");
      })
      // no 3D on this device: the questions still work, and a right answer is a goal
      .catch(() => dead || setReady("flat"));
    return () => {
      dead = true;
      world.current?.stop();
      sound.stop();
    };
  }, []);

  const settle = (t: Turn) => {
    setTurns((ts) => [...ts, t]);
    setStage("after");
  };
  const miss = () => {
    sfx("tap");
    if (q) settle({ q, goal: false, points: 0 });
  };
  const late = useRef(miss);
  late.current = miss;
  // the clock
  useEffect(() => {
    if (stage !== "ask") return;
    const end = Date.now() + SECONDS * 1000,
      t = setInterval(() => {
        const s = Math.max(0, (end - Date.now()) / 1000);
        setLeft(s);
        if (!s) late.current();
      }, 100);
    return () => clearInterval(t);
  }, [stage]);

  const guess = async (g: string) => {
    if (!q || stage !== "ask") return;
    const a = check(q, g);
    if (!a) {
      sfx("tap");
      setWrong(g.trim());
      return;
    }
    sfx("coin");
    setAnswer(a);
    if (!world.current) return settle({ q, a, goal: true, points: a.points });
    setStage("walk");
    const name = q.about?.name ?? a.name,
      nation = BY.get(name)?.lands.find((l) => NATIONS[l]) ?? "",
      man = shooter(name, nation),
      shirt = NATIONS[nation]?.colors.find((c) => c !== "#ffffff" && c !== "#000000"),
      next = new Shot(man, KEEPER, finish(a.points), [goals, turns.length - goals]);
    await world.current.swap(4, man, shirt).catch(() => {});
    hold.current = false;
    worth.current = a.points;
    setStruck(false);
    shot.current = next;
    finished.current = (goal) => settle({ q, a, goal, points: goal ? a.points : Math.round(a.points / 2) }); // a right answer is worth half on its own
    playing.current = true;
    setStage("shoot");
  };
  const next = () => {
    setWrong("");
    setAnswer(undefined);
    setBoom(undefined);
    setLeft(SECONDS);
    // the last man walks back, so the goal and the keeper wait behind the question
    shot.current = new Shot(shot.current.man, KEEPER, undefined, [goals, turns.length - goals]);
    if (turns.length < ROUND) return setStage("ask");
    setStage("end");
    if (!daily || useGame.getState().snowDay === today()) return;
    // the present: the least obvious man you named whose card you do not have yet
    const { club, coins } = useGame.getState(),
      have = new Set(club.map((o) => o.cardId)),
      card =
        goals >= PRESENT
          ? [...turns]
              .sort((x, y) => (y.a?.points ?? 0) - (x.a?.points ?? 0))
              .map((t) => CATALOG.base.find((c) => c.name === (t.q.about?.name ?? t.a?.name)))
              .find((c) => c && !have.has(c.id))
          : undefined,
      pay = total * 10 + (goals >= PRESENT && !card ? 5000 : 0);
    useGame.getState().set({
      snowDay: today(),
      coins: coins + pay,
      ...(card ? { club: [...club, { uid: uid(), cardId: card.id, isNew: true }] } : {}),
    });
    setGift({ card, coins: pay });
  };
  const again = () => {
    setDaily(false);
    setSeed(uid());
    setTurns([]);
    setGift(undefined);
    setCopied(false);
    setWrong("");
    setAnswer(undefined);
    setLeft(SECONDS);
    setStage("ask");
  };
  const share = async () => {
    const text = `Snow Goals ${daily ? seed : "practice"}: ${goals}/${ROUND} goals, ${total} points\n${turns.map((t) => (t.goal ? "⚽" : t.a ? "🧤" : "❄️")).join("")}\n${SITE}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      // closed the share sheet
    }
  };

  // one button: Space, K, a click or a thumb anywhere
  useEffect(() => {
    if (stage !== "shoot") return;
    const key = (e: KeyboardEvent) => {
        if (e.code !== "Space" && e.code !== "KeyK") return;
        e.preventDefault();
        hold.current = e.type === "keydown";
      },
      up = () => {
        hold.current = false;
      };
    addEventListener("keydown", key);
    addEventListener("keyup", key);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    addEventListener("blur", up);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("keyup", key);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      removeEventListener("blur", up);
    };
  }, [stage]);

  const got = answer && rung(answer.points),
    fine = matchMedia("(pointer: fine)").matches;
  return (
    <section className={`pm3 snow at-${stage}`} aria-label="Snow Goals" onContextMenu={(e) => e.preventDefault()}>
      <div
        className="pm3-view"
        ref={view}
        role="img"
        aria-label="The snow stadium"
        onPointerDown={() => {
          hold.current = stage === "shoot";
        }}
      />
      <header className="snow-top">
        <ol aria-label={`${goals} goals from ${turns.length} shots`}>
          {qs.map((x, i) => (
            <li key={x.text} className={turns[i] ? (turns[i].goal ? "in" : "out") : i === turns.length ? "now" : ""} />
          ))}
        </ol>
        <b>{total} pts</b>
        <button className="pm3-skip" onClick={onLeave}>
          Leave
        </button>
      </header>

      <i className="snow-lights" aria-hidden="true" />

      {stage === "intro" && (
        <div className="snow-box">
          <h2 className="snow-logo">
            <span>Snow</span> <span>Goals</span>
          </h2>
          <p>Name a player and watch them shoot. The rarer the name, the better the goal!</p>
          <Steps />
          <p>
            {daily
              ? `Same ${ROUND} questions for everyone today. Score ${PRESENT} for a present.`
              : "You have opened today's present. Play as many practice rounds as you like."}
          </p>
          <button
            key={ready}
            className="pm3-go"
            autoFocus
            disabled={ready === "loading"}
            onClick={daily ? () => setStage("ask") : again}
          >
            {ready === "loading" ? "Clearing the snow…" : "Play"}
          </button>
        </div>
      )}
      {stage === "ask" && q && (
        <div className="snow-box typing">
          <small>
            Question {turns.length + 1} of {ROUND}
          </small>
          <h2>{q.text}</h2>
          <p>{q.hint}</p>
          <GuessBox
            key={q.text}
            onGuess={guess}
            focus
            names={q.kind === "club" ? RAW.clubs : NAMES}
            hint={q.kind === "club" ? "Type a club" : "Type a name or surname"}
          >
            <button type="button" className="btn ghost" onClick={miss}>
              Skip
            </button>
          </GuessBox>
          <div className={`snow-clock ${left < 6 ? "late" : ""}`} aria-hidden="true">
            <i style={{ scale: `${left / SECONDS} 1` }} />
          </div>
          <p className="snow-no" role="status">
            {wrong && `Not ${wrong}. Try another`}
          </p>
        </div>
      )}
      {boom && (stage === "shoot" || stage === "after") && (
        <div className={`snow-boom ${boom.kind} ${stage}`} aria-hidden="true">
          <b>
            {[...boom.word].map((c, i) => (
              <i key={i} style={{ animationDelay: `${i * 28}ms` }}>
                {c === " " ? "\u00a0" : c}
              </i>
            ))}
          </b>
          {boom.points && <span>+{boom.points}</span>}
        </div>
      )}
      {(stage === "walk" || stage === "shoot") && !struck && answer && (
        <div className={`snow-call ${got}`} role="status">
          <b>{answer.name}</b>
          <span>
            {FINISH[got!]}! +{answer.points}
          </span>
        </div>
      )}
      {stage === "shoot" && !struck && (
        <>
          <div className="pm3-meter" ref={meter} aria-hidden="true">
            <i className="goal" />
            <div>
              <u />
              <em style={{ left: `${GOLD[0] * 100}%`, right: `${100 - GOLD[1] * 100}%` }} />
            </div>
          </div>
          <button
            className="snow-shoot"
            onPointerDown={(e) => {
              e.preventDefault();
              hold.current = true;
            }}
          >
            Hold to shoot
            <small>{fine ? "or hold Space. " : ""}Let go in the gold, ball in the corner</small>
          </button>
        </>
      )}
      {stage === "after" && last && (
        <div className={`snow-box ${last.goal ? "scored" : "missed"} ${last.a ? rung(last.a.points) : ""}`}>
          <small>{last.a ? `+${last.points} points` : "No shot"}</small>
          {(!boom || !last.a) && <h2>{last.goal ? "GOAL!" : last.a ? "No goal" : "Time to defrost"}</h2>}
          {last.a && <Steps at={rung(last.a.points)} />}
          {last.a && !last.goal && <p>Right answer though, so you keep half the points.</p>}
          <p>
            {last.a?.name === rarest(last.q) ? (
              "Nobody could have gone rarer than that."
            ) : (
              <>
                Rarest answer: <b>{rarest(last.q)}</b>
              </>
            )}
          </p>
          <button className="pm3-go" autoFocus onClick={next}>
            {turns.length < ROUND ? "Next question" : "Full time"}
          </button>
        </div>
      )}
      {stage === "end" && (
        <div className="snow-box">
          <small>{total} points</small>
          <h2>
            {goals} of {ROUND} scored
          </h2>
          {gift?.card && (
            <div className="snow-gift">
              <CardView card={gift.card} size="md" tilt={false} />
              <p>
                Your present: <b>{gift.card.name}</b> joins your club
              </p>
            </div>
          )}
          {gift && (
            <p>
              <Coin /> {gift.coins.toLocaleString()} coins earned
            </p>
          )}
          {daily && goals < PRESENT && <p>Score {PRESENT} tomorrow and there is a present in it.</p>}
          <div className="snow-row">
            <button className="pm3-go" autoFocus onClick={again}>
              Practice round
            </button>
            <button className="btn" onClick={share}>
              {copied ? "Copied" : "Share"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

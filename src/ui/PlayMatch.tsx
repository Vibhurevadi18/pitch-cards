/* You play the match: drag to aim and let go to shoot, tap where the ball is going to save.
   match3d.ts draws it; the rules live in engine/play.ts. */
import { useEffect, useRef, useState } from "react";
import { squadOf, type Bidder, type MatchResult } from "../engine/auction";
import {
  chances,
  flight,
  glove,
  golden,
  outcome,
  reach,
  reads,
  ring,
  rivalShot,
  strike,
  toResult,
  type Chance,
  type Outcome,
  type Played,
  type Pt,
} from "../engine/play";
import { CardView } from "./CardView";
import { sfx } from "./kit";
import type { Match3D } from "./match3d";

const AIM_MAX = 2.6, // seconds you can hold before a defender gets there
  WAIT_MAX = 7, // seconds before you must start aiming
  AFTER = 1.5; // seconds the outcome stays up
const CALL: Record<"shoot" | "save", Record<Outcome, string>> = {
  shoot: { goal: "GOAL!", saved: "SAVED!", post: "OFF THE POST!", wide: "WIDE!" },
  save: { goal: "THEY SCORE", saved: "WHAT A SAVE!", post: "OFF THE POST!", wide: "THEY MISS!" },
};

type Live = {
  t: number;
  phase: "ready" | "aim" | "fly" | "after";
  since: number; // when the phase began
  start: number; // rival shots: when the ball is struck
  aim: Pt;
  keeper: Pt;
  shot: Pt;
  dive?: Pt;
  dur: number;
  res?: Outcome;
  tackled?: boolean;
};

export function PlayMatch({
  bs,
  formation,
  streak,
  onDone,
  onSkip,
}: {
  bs: [Bidder, Bidder];
  formation: string;
  streak: number;
  onDone: (r: MatchResult) => void;
  onSkip: () => void;
}) {
  const [list, setList] = useState(() => chances(bs, formation, Math.random));
  const [i, setI] = useState(-1); // -1: how to play
  const [played, setPlayed] = useState<Played>({ goals: [], shots: [0, 0], onTarget: [0, 0] });
  const [call, setCall] = useState("");
  const [m3, setM3] = useState<Match3D>();
  const view = useRef<HTMLDivElement>(null),
    skip = useRef(onSkip);
  skip.current = onSkip;
  // one 3D ground for the whole match; without 3D (or offline) the simulated result stands
  useEffect(() => {
    let m: Match3D | undefined,
      dead = false;
    import("./match3d")
      .then((x) => x.makeMatch(view.current!, matchMedia("(prefers-reduced-motion: reduce)").matches))
      .then((x) => (dead ? x.stop() : setM3((m = x))))
      .catch(() => dead || skip.current());
    return () => {
      dead = true;
      m?.stop();
    };
  }, []);
  const c: Chance | undefined = list[i],
    score = [0, 1].map((s) => played.goals.filter((g) => g.side === s).length),
    mine = c?.side === 0;

  const finish = (res: Outcome) => {
    const goals =
      res === "goal" ? [...played.goals, { side: c!.side, min: c!.min, cardId: c!.shooter.id }] : played.goals;
    const up = (xs: [number, number], on: boolean) =>
      xs.map((n, s) => n + (on && s === c!.side ? 1 : 0)) as [number, number];
    const p: Played = {
      goals,
      shots: up(played.shots, true),
      onTarget: up(played.onTarget, res === "goal" || res === "saved"),
    };
    setPlayed(p);
    setCall("");
    if (i + 1 < list.length) return setI(i + 1);
    const s = [0, 1].map((x) => goals.filter((g) => g.side === x).length);
    if (s[0] === s[1]) {
      setList([...list, ...golden(bs, formation, (list.length - 10) / 2, Math.random)]);
      return setI(i + 1);
    }
    sfx("whistle");
    onDone(toResult(p, bs.map((b) => squadOf(b, formation).strength) as [number, number]));
  };

  return (
    <section className="pm2" aria-label="Your match">
      <header>
        <b className="p0">{bs[0].name}</b>
        <strong className="num" role="status" aria-label={`${bs[0].name} ${score[0]}, ${bs[1].name} ${score[1]}`}>
          {score[0]} - {score[1]}
        </strong>
        <b className="p1">{bs[1].name}</b>
        <span className="num">{c ? (c.min > 90 ? "GOLDEN GOAL" : `${c.min}'`) : "KO"}</span>
        <button className="btn" onClick={onSkip}>
          Skip match
        </button>
      </header>
      <div
        className="pm2-view"
        ref={view}
        role="img"
        aria-label={c ? (mine ? "Take the shot" : "Save the shot") : "The stadium before kick-off"}
      />
      {c && m3 ? (
        <>
          <Scene key={i} c={c} m3={m3} el={view.current!} streak={streak} onCall={setCall} onEnd={finish} />
          <footer>
            <CardView card={mine ? c.shooter : c.keeper} size="xs" tilt={false} />
            <p>
              <b>{mine ? `${c.shooter.short} is through!` : `${c.shooter.short} shoots at ${c.keeper.short}`}</b>
              <span>{mine ? "Drag to aim, let go to shoot" : "Tap where the ball is going"}</span>
            </p>
          </footer>
          <h2 className={`pm2-call ${call ? "on" : ""}`} aria-live="assertive">
            {call}
          </h2>
          {(call === CALL.shoot.goal || call === CALL.save.saved) && (
            <div className="pm2-hero">
              <CardView card={mine ? c.shooter : c.keeper} size="md" tilt={false} />
            </div>
          )}
        </>
      ) : (
        <div className="pm2-how">
          <h2>Your turn to play</h2>
          <p>
            <b>Shoot:</b> drag to aim and let go. The ring tightens while you hold, but the keeper starts to read you.
          </p>
          <p>
            <b>Save:</b> tap where their shot is heading, before it gets there.
          </p>
          <p className="muted">
            The players you signed decide it: better finishers aim tighter, better keepers reach further.
            {streak > 0 && ` Win streak ${streak}: rivals shoot harder now.`}
          </p>
          <button
            className="btn go big"
            autoFocus
            disabled={!m3}
            onClick={() => {
              sfx("whistle");
              setI(0);
            }}
          >
            {m3 ? "Kick off" : "Players coming out…"}
          </button>
        </div>
      )}
    </section>
  );
}

function Scene({
  c,
  m3,
  el: cv,
  streak,
  onCall,
  onEnd,
}: {
  c: Chance;
  m3: Match3D;
  el: HTMLElement;
  streak: number;
  onCall: (s: string) => void;
  onEnd: (r: Outcome) => void;
}) {
  const cb = useRef({ onCall, onEnd });
  cb.current = { onCall, onEnd };
  useEffect(() => {
    const mine = c.side === 0,
      sway = 1.7 + Math.random() * 0.7 + Math.min(streak, 8) * 0.1,
      off = Math.random() * 6;
    const s: Live = {
      t: 0,
      phase: "ready",
      since: 0,
      start: 0.9 + Math.random() * 0.9,
      aim: { x: 0, y: 0.45 },
      keeper: { x: 0, y: 0.32 },
      shot: mine ? { x: 0, y: 0.4 } : rivalShot(c.shooter, Math.random),
      dur: mine ? 0.42 : flight(c.shooter, streak),
    };
    let raf = 0,
      last = 0,
      ended = false;
    const at = (e: PointerEvent) => m3.point(e.clientX, e.clientY);
    /** Fingers hide the target, so touch aims a little above the fingertip. */
    const aimAt = (e: PointerEvent) => {
      const p = at(e);
      return e.pointerType === "touch" ? { x: p.x, y: Math.min(1.25, p.y + 0.22) } : p;
    };
    const set = (phase: Live["phase"]) => {
      s.phase = phase;
      s.since = s.t;
    };
    const shoot = () => {
      if (s.phase !== "aim") return;
      s.shot = strike(s.aim, ring(c.shooter, s.t - s.since), Math.random);
      s.res = outcome(s.shot, s.keeper, reach(c.keeper));
      s.dive = s.shot;
      sfx("boom");
      set("fly");
    };
    const dive = (p: Pt) => {
      if (s.dive || s.phase === "after" || s.t < s.start - 0.35) return; // too early to count as a guess
      s.dive = p;
      sfx("flip");
    };
    const settle = (res: Outcome, text = CALL[mine ? "shoot" : "save"][res]) => {
      s.res = res;
      set("after");
      cb.current.onCall(text);
      const good = mine ? res === "goal" : res !== "goal";
      sfx(good ? (res === "goal" ? "goal" : "win") : "lose");
      if (good) navigator.vibrate?.(res === "goal" ? [30, 40, 80] : 40);
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      if (!mine) return dive(at(e));
      if (s.phase !== "ready") return;
      cv.setPointerCapture(e.pointerId);
      s.aim = aimAt(e);
      set("aim");
    };
    const move = (e: PointerEvent) => {
      if (mine && s.phase === "aim") s.aim = aimAt(e);
    };
    const key = (e: KeyboardEvent) => {
      const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
      if (d) e.preventDefault();
      if (!mine) {
        if (d) dive({ x: Math.sign(d[0]) * 0.6, y: d[1] > 0 ? 0.7 : 0.3 });
        return;
      }
      if (d && s.phase === "ready") set("aim");
      if (d && s.phase === "aim")
        s.aim = {
          x: Math.max(-1.2, Math.min(1.2, s.aim.x + d[0])),
          y: Math.max(0.05, Math.min(1.2, s.aim.y + d[1])),
        };
      if ((e.key === " " || e.key === "Enter") && s.phase === "aim") {
        e.preventDefault();
        shoot();
      }
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", shoot);
    cv.addEventListener("pointercancel", shoot);
    addEventListener("keydown", key);

    const step = (dt: number) => {
      s.t += dt;
      const el = s.t - s.since;
      if (mine) {
        if (s.phase === "ready" || s.phase === "aim") {
          const base = Math.sin(s.t * sway + off) * 0.42,
            lean = s.phase === "aim" ? Math.min(1, el * reads(c.keeper)) : 0;
          s.keeper.x = base + (Math.max(-0.7, Math.min(0.7, s.aim.x)) - base) * lean;
        }
        if (s.phase === "ready" && el > WAIT_MAX) {
          s.tackled = true;
          settle("wide", "TOO SLOW!");
        }
        if (s.phase === "aim" && el > AIM_MAX) {
          s.tackled = true;
          settle("wide", "TACKLED!");
        }
        if (s.phase === "fly" && el >= s.dur) settle(s.res!);
      } else {
        if (s.phase === "ready" && s.t >= s.start) {
          sfx("boom");
          set("fly");
        }
        if (s.phase === "fly" && el >= s.dur)
          settle(s.dive ? outcome(s.shot, s.dive, glove(c.keeper)) : outcome(s.shot, { x: 9, y: 9 }, 0));
      }
      if (s.phase === "after" && s.t - s.since > AFTER && !ended) {
        ended = true;
        cb.current.onEnd(s.res!);
      }
    };

    const draw = () => {
      const el = s.t - s.since;
      m3.show({
        mine,
        phase: s.phase,
        el,
        run: s.phase === "ready" ? Math.min(1, s.t / s.start) : 1,
        fly: s.phase === "fly" ? el / s.dur : s.phase === "after" ? 1 : 0,
        aim: s.aim,
        ring: ring(c.shooter, el),
        hot: el > AIM_MAX * 0.65,
        keeper: s.keeper.x,
        // your keeper leaves when you tap; theirs goes with the shot
        dive: s.dive,
        reach: mine ? reach(c.keeper) : glove(c.keeper) + Math.hypot(s.dive?.x ?? 0, s.dive?.y ?? 0),
        shot: s.shot,
        res: s.res,
        tackled: s.tackled,
        keeperName: c.keeper.short,
        shooterName: c.shooter.short,
      });
    };
    const loop = (now: number) => {
      // a hidden tab pauses the match instead of skipping your chance
      step(last ? Math.min(0.05, (now - last) / 1000) : 0);
      last = now;
      draw();
      if (!ended) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", shoot);
      cv.removeEventListener("pointercancel", shoot);
      removeEventListener("keydown", key);
    };
    // one scene per chance: it is remounted by key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

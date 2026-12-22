/* The match after an auction vs the AI: live 4-a-side with your best signings. Rules: engine/kick.ts. Picture: kick3d.ts. */
import { useEffect, useRef, useState } from "react";
import { squadOf, type Bidder, type MatchResult } from "../engine/auction";
import type { Card } from "../engine/catalog";
import { fours, FULL, Kick, rival, type Beat } from "../engine/kick";
import { CardView } from "./CardView";
import { sfx } from "./kit";
import type { Kick3D } from "./kick3d";

const STEP = 1 / 60;
const NOISE: Partial<Record<Beat, Parameters<typeof sfx>[0]>> = {
  kick: "boom",
  pass: "flip",
  goal: "goal",
  save: "win",
  post: "boom",
  tackle: "beat",
  whistle: "whistle",
};
type Hud = {
  score: [number, number];
  time: number;
  who: Card;
  has: boolean;
  charge: number;
  call: string;
  hero?: Card;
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
  const [teams] = useState(() => bs.map((b) => fours(b, formation)) as [Card[], Card[]]);
  const view = useRef<HTMLDivElement>(null),
    knob = useRef<HTMLElement>(null),
    base = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false),
    [on, setOn] = useState(false),
    [hud, setHud] = useState<Hud>();
  const cb = useRef({ onDone, onSkip });
  cb.current = { onDone, onSkip };
  const live = useRef(false);
  live.current = on;
  /** what the thumbs and keys are doing right now */
  const pad = useRef({ x: 0, y: 0, sprint: false, pass: false, shoot: false });

  useEffect(() => {
    let world: Kick3D | undefined,
      dead = false;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches,
      match = new Kick(teams, Math.random, [0.55, rival(streak)]);
    const strength = bs.map((b) => squadOf(b, formation).strength) as [number, number];
    let left = 0,
      call = "",
      until = 0,
      hero: Card | undefined,
      clock = 0,
      shown = "",
      ended = 0;
    const say = (text: string, secs: number, c?: Card) => {
      call = text;
      until = clock + secs;
      hero = c;
    };
    const frame = (dt: number) => {
      clock += dt;
      const p = pad.current,
        beats: Beat[] = [];
      if (live.current) {
        // a breath of slow motion as the ball hits the net
        left += dt * (match.phase === "goal" && match.t < 0.35 && !calm ? 0.35 : 1);
        while (left >= STEP) {
          left -= STEP;
          const d = world!.turn(p.x, p.y);
          match.step(STEP, [{ ...d, sprint: p.sprint, pass: p.pass, shoot: p.shoot }, null]);
          p.pass = false;
          beats.push(...match.beats);
        }
      }
      match.beats = beats;
      for (const b of new Set(beats)) {
        const n = NOISE[b];
        if (n) sfx(n);
        if (b === "goal") {
          const m = match.men[match.scorer];
          say(m.side ? "THEY SCORE" : "GOAL!", 2.3, m.side ? undefined : m.card);
          if (!m.side) navigator.vibrate?.([30, 40, 80]);
        } else if (b === "save") say("SAVED!", 0.9);
        else if (b === "post") say("OFF THE POST!", 0.9);
      }
      if (match.time >= FULL && match.phase === "ready" && !call) say("NEXT GOAL WINS", 1.6);
      if (clock > until) {
        call = "";
        hero = undefined;
      }
      if (match.phase === "over") {
        if (!ended) say("FULL TIME", 9);
        ended += dt;
        if (ended > 2.4 && !dead) {
          dead = true;
          queueMicrotask(() => cb.current.onDone(match.result(strength)));
        }
      }
      const a = match.men[match.active[0]],
        h: Hud = {
          score: [...match.score],
          time: match.time,
          who: a.card,
          has: match.owner === match.active[0],
          charge: Math.round(match.charge[0] * 20) / 20,
          call,
          hero,
        },
        key = `${h.score}${Math.floor(h.time)}${a.card.id}${h.has}${h.charge}${call}`;
      if (key !== shown) {
        shown = key;
        setHud(h);
      }
      return match;
    };
    import("./kick3d")
      .then((x) => x.makeKick(view.current!, teams, calm))
      .then((w) => {
        if (dead) return w.stop();
        world = w;
        w.run(frame);
        setReady(true);
      })
      // no 3D on this device, or offline: the simulated result stands
      .catch(() => dead || cb.current.onSkip());
    return () => {
      dead = true;
      world?.stop();
    };
    // one match per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keyboard
  useEffect(() => {
    const keys = new Set<string>(),
      p = pad.current,
      sync = () => {
        const d = (...k: string[]) => (k.some((x) => keys.has(x)) ? 1 : 0),
          x = d("ArrowRight", "KeyD") - d("ArrowLeft", "KeyA"),
          y = d("ArrowDown", "KeyS") - d("ArrowUp", "KeyW"),
          l = Math.hypot(x, y) || 1;
        p.x = x / l;
        p.y = y / l;
        p.sprint = !!d("ShiftLeft", "ShiftRight");
        p.shoot = !!d("KeyK", "Space", "KeyX");
      },
      down = (e: KeyboardEvent) => {
        if (!live.current || e.metaKey || e.ctrlKey) return;
        if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
        if (!e.repeat && (e.code === "KeyJ" || e.code === "KeyZ")) p.pass = true;
        keys.add(e.code);
        sync();
      },
      up = (e: KeyboardEvent) => {
        keys.delete(e.code);
        sync();
      },
      off = () => {
        keys.clear();
        sync();
      };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", off);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", off);
    };
  }, []);

  // thumb stick: wherever the left thumb lands; pushed to the edge it sprints
  const thumb = useRef({ id: -1, x: 0, y: 0 });
  const stick = (e: React.PointerEvent, kind: "down" | "move" | "up") => {
    const t = thumb.current,
      p = pad.current;
    if (kind === "down") {
      if (t.id >= 0 || !on) return;
      Object.assign(t, { id: e.pointerId, x: e.clientX, y: e.clientY });
      e.currentTarget.setPointerCapture(e.pointerId);
      base.current!.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;opacity:1`;
    }
    if (e.pointerId !== t.id) return;
    let x = (e.clientX - t.x) / 56,
      y = (e.clientY - t.y) / 56;
    const l = Math.hypot(x, y);
    if (kind === "up") {
      t.id = -1;
      x = y = 0;
      base.current!.style.cssText = "";
    } else if (l > 1) {
      x /= l;
      y /= l;
    }
    p.x = l < 0.15 ? 0 : x;
    p.y = l < 0.15 ? 0 : y;
    p.sprint = kind !== "up" && l > 0.92;
    knob.current!.style.translate = `${x * 38}px ${y * 38}px`;
  };
  const hold = (v: boolean) => (e: React.PointerEvent) => {
    e.preventDefault();
    pad.current.shoot = v;
    if (v) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const s = hud?.score ?? [0, 0],
    t = Math.min(FULL, Math.floor(hud?.time ?? 0));

  return (
    <section className="pm3" aria-label="Your match">
      <div className="pm3-view" ref={view} role="img" aria-label="Live match" />
      <div
        className="pm3-pad"
        onPointerDown={(e) => stick(e, "down")}
        onPointerMove={(e) => stick(e, "move")}
        onPointerUp={(e) => stick(e, "up")}
        onPointerCancel={(e) => stick(e, "up")}
      />
      <i className="pm3-stick" ref={base} aria-hidden="true">
        <b ref={knob} />
      </i>
      <header>
        <div className="pm3-score" role="status" aria-label={`${bs[0].name} ${s[0]}, ${bs[1].name} ${s[1]}`}>
          <span>{bs[0].name}</span>
          <b className="us">{s[0]}</b>
          <b className="them">{s[1]}</b>
          <span>{bs[1].name}</span>
        </div>
        <span className="pm3-clock num">{(hud?.time ?? 0) >= FULL ? "Golden goal" : `${t}'`}</span>
        <button className="pm3-paper" onClick={onSkip}>
          Skip
        </button>
      </header>
      {on && hud && (
        <>
          <div className="pm3-who" hidden={!!hud.hero}>
            <CardView card={hud.who} size="xs" tilt={false} />
            <b>{hud.who.short}</b>
          </div>
          <div className="pm3-btns">
            <button
              className="pass"
              onPointerDown={(e) => {
                e.preventDefault();
                pad.current.pass = true;
              }}
            >
              {hud.has ? "Pass" : "Switch"}
              <kbd>J</kbd>
            </button>
            <button
              className="shoot"
              style={{ "--c": hud.charge } as React.CSSProperties}
              onPointerDown={hold(true)}
              onPointerUp={hold(false)}
              onPointerCancel={hold(false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              {hud.has ? "Shoot" : "Slide"}
              <kbd>K</kbd>
            </button>
          </div>
          <h2 className={`pm3-call ${hud.call ? "on" : ""}`} aria-live="assertive">
            {hud.call}
          </h2>
          {hud.hero && (
            <div className="pm2-hero pm3-hero">
              <CardView card={hud.hero} size="md" tilt={false} />
            </div>
          )}
        </>
      )}
      {!on && (
        <div className="pm3-how">
          <h2>4 v 4</h2>
          <p>Your best signings, 90 seconds. Most goals wins.</p>
          <div className="pm3-team">
            {teams[0].map((c) => (
              <CardView key={c.id} card={c} size="xs" tilt={false} />
            ))}
          </div>
          <ul className="touch">
            <li>
              <b>Left thumb</b> to move. Push all the way to sprint
            </li>
            <li>
              <b>Pass</b> to a team-mate, or switch player
            </li>
            <li>
              <b>Hold Shoot</b> for power, let go to hit it. No ball? It slides
            </li>
          </ul>
          <ul className="keys">
            <li>
              <kbd>Arrows</kbd> or <kbd>WASD</kbd> move, <kbd>Shift</kbd> sprint
            </li>
            <li>
              <kbd>J</kbd> pass, or switch player
            </li>
            <li>
              Hold <kbd>K</kbd> or <kbd>Space</kbd> to shoot. No ball? It slides
            </li>
          </ul>
          <button
            className="pm3-go"
            autoFocus
            disabled={!ready}
            onClick={() => {
              setOn(true);
            }}
          >
            {ready ? "Kick off" : "Lacing boots…"}
          </button>
        </div>
      )}
    </section>
  );
}

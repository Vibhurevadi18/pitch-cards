/* Match replay: 22 players and a ball moving on a 105×68 m pitch, stepped in real seconds. It is a picture of the
   highlights timeline, never the source of it: the timeline says who shoots and what happens, this makes them get there.
   Side 0 attacks to the right (x = 105), side 1 to the left. */
import type { Card } from "./catalog";
import type { Slot } from "./squad";
import type { HEvent } from "./highlights";
import { CATS } from "./showdown";

export const PITCH = { w: 105, h: 68 };
export const TRAIL_S = 1.5;
export interface Runner {
  id: string;
  short: string;
  side: 0 | 1;
  gk: boolean;
  home: { x: number; y: number };
  x: number;
  y: number;
  vx: number;
  vy: number;
  kmh: number;
  top: number;
  trail: [number, number][];
}
type Outcome = "goal" | "save" | "miss" | "stop";
interface Attack {
  side: 0 | 1;
  shooter: Runner;
  helper: Runner;
  by?: Runner;
  out: Outcome;
  t: number;
  dur: number;
  stage: 0 | 1 | 2 | 3;
  spot: { x: number; y: number };
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export class Replay {
  men: Runner[];
  ball = { x: 52.5, y: 34, trail: [] as [number, number][] };
  owner: Runner | null = null;
  time = 0;
  side: 0 | 1 = 0;
  fastest: { short: string; kmh: number } = { short: "", kmh: 0 };
  private flight: { to: Runner | null; x: number; y: number; v: number } | null = null; // a pass or shot in the air
  private attackNow: Attack | null = null;
  private holdFor = 0.6;
  private resetIn = 0;
  private sampleIn = 0;
  constructor(
    teams: { slot: Slot; card: Card }[][],
    private rand: () => number = Math.random,
  ) {
    this.men = teams.flatMap((xi, side) =>
      xi.map(({ slot, card }) => {
        const hx = slot.pos === "GK" ? 4 : 12 + (92 - slot.y) * 0.72,
          hy = slot.x * 0.68;
        const home = side ? { x: PITCH.w - hx, y: PITCH.h - hy } : { x: hx, y: hy };
        return {
          id: card.id,
          short: card.short,
          side: side as 0 | 1,
          gk: slot.pos === "GK",
          home,
          x: home.x,
          y: home.y,
          vx: 0,
          vy: 0,
          kmh: 0,
          top: CATS.speed.of(card) / 3.6,
          trail: [],
        };
      }),
    );
    this.kickOff(0);
  }
  /** x measured towards the goal `side` attacks: 0 = own line, 105 = the line they score on. */
  private up(side: 0 | 1, x: number) {
    return side ? PITCH.w - x : x;
  }
  private of(side: 0 | 1) {
    return this.men.filter((m) => m.side === side);
  }
  private find(id: string | undefined, side: 0 | 1) {
    return this.men.find((m) => m.id === id && m.side === side);
  }
  private nearest(p: { x: number; y: number }, from: Runner[]) {
    return from.reduce<Runner | null>((b, m) => (!b || dist(m, p) < dist(b, p) ? m : b), null);
  }

  kickOff(side: 0 | 1) {
    for (const m of this.men) {
      m.x = this.up(m.side, Math.min(50, this.up(m.side, m.home.x)));
      m.y = m.home.y;
      m.vx = m.vy = m.kmh = 0;
      m.trail = [];
    }
    this.ball = { x: 52.5, y: 34, trail: [] };
    this.flight = null;
    this.attackNow = null;
    this.resetIn = 0;
    this.side = side;
    const o = this.nearest(
      this.ball,
      this.of(side).filter((m) => !m.gk),
    );
    if (o) {
      o.x = this.up(side, 51.5);
      o.y = 34;
    }
    this.owner = o;
    this.holdFor = 0.5;
  }
  /** Act out a timeline moment over `dur` seconds: build-up, pass, run, shot. */
  attack(e: HEvent, dur: number) {
    const shooter = this.find(e.who, e.side);
    if (!shooter) return;
    const mates = this.of(e.side).filter((m) => m !== shooter && !m.gk),
      helper = this.nearest({ x: this.up(e.side, 72), y: shooter.y > 34 ? 18 : 50 }, mates) ?? shooter;
    const want = { x: this.up(e.side, 91), y: clamp(shooter.y, 24, 44) },
      d = dist(shooter, want),
      f = d ? Math.min(1, (shooter.top * dur * 0.6) / d) : 0;
    this.attackNow = {
      side: e.side,
      shooter,
      helper,
      by: this.find(e.by, (1 - e.side) as 0 | 1),
      out: e.kind as Outcome,
      t: 0,
      dur,
      stage: 0,
      spot: { x: shooter.x + (want.x - shooter.x) * f, y: shooter.y + (want.y - shooter.y) * f },
    };
    this.side = e.side;
    this.resetIn = 0;
    if (this.owner?.side !== e.side) this.pass(this.nearest(this.ball, mates));
  }
  penalty(e: HEvent) {
    const s = this.find(e.who, e.side),
      k = this.find(e.by, (1 - e.side) as 0 | 1);
    if (!s) return;
    this.attackNow = null;
    this.flight = null;
    this.owner = s;
    this.side = e.side;
    this.holdFor = 99;
    this.men.forEach((m, i) => {
      if (m !== s && m !== k) {
        m.x = this.up(e.side, 80 - (i % 4) * 2.5);
        m.y = 8 + ((i * 13) % 52);
      }
      m.vx = m.vy = m.kmh = 0;
      m.trail = [];
    });
    s.x = this.up(e.side, 93);
    s.y = 34;
    if (k) {
      k.x = this.up(e.side, 104);
      k.y = 34;
    }
    this.ball = { x: this.up(e.side, 94), y: 34, trail: [] };
  }
  shoot(side: 0 | 1, out: Outcome, by?: Runner) {
    const far = this.rand() < 0.5 ? -1 : 1,
      gx = this.up(side, 106),
      gk = this.of((1 - side) as 0 | 1).find((m) => m.gk);
    const to = out === "save" ? (gk ?? null) : out === "stop" ? (by ?? null) : null;
    this.flight = to
      ? { to, x: to.x, y: to.y, v: 24 }
      : { to: null, x: gx, y: 34 + far * (out === "goal" ? 2.8 : 5.5 + this.rand() * 3), v: 27 };
    this.flight.v = Math.max(this.flight.v, dist(this.ball, this.flight) / 0.4); // lands before the moment is called
    this.owner = null;
  }
  penaltyShot(side: 0 | 1, scored: boolean) {
    this.shoot(side, scored ? "goal" : "save");
  }
  restart(side: 0 | 1, after = 0.9) {
    this.resetIn = after;
    this.side = side;
  }
  private pass(to: Runner | null) {
    if (!to || to === this.owner) return;
    this.flight = { to, x: to.x, y: to.y, v: Math.max(15, dist(this.ball, to) * 1.5) };
    this.owner = null;
  }

  step(dt: number) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (this.resetIn) {
      this.resetIn -= dt;
      if (this.resetIn <= 0) {
        this.kickOff(this.side);
        return;
      }
    }
    const a = this.attackNow,
      b = this.ball;
    if (a) {
      a.t += dt;
      const p = a.t / a.dur;
      if (a.stage === 0 && p > 0.2 && this.owner) {
        if (this.owner !== a.helper) this.pass(a.helper);
        a.stage = 1;
      }
      if (a.stage === 1 && (p > 0.6 || (p > 0.5 && !this.flight))) {
        if (this.owner !== a.shooter) this.pass(a.shooter);
        a.stage = 2;
      }
      if (a.stage === 2 && (p > 0.85 || (p > 0.76 && !this.flight))) {
        this.shoot(a.side, a.out, a.by);
        a.stage = 3;
      }
      if (p > 1 && a.stage === 3 && !this.flight) {
        this.attackNow = null;
        this.holdFor = 0.5;
      }
    } else if (this.owner && (this.holdFor -= dt) <= 0) this.idlePass();
    // the ball
    if (this.flight) {
      const f = this.flight;
      if (f.to) {
        f.x = f.to.x;
        f.y = f.to.y;
      }
      const d = dist(b, f),
        s = f.v * dt;
      if (d <= s + 0.6) {
        b.x = f.x;
        b.y = f.y;
        this.owner = f.to;
        this.flight = null;
        this.holdFor = 0.5 + this.rand() * 0.8;
      } else {
        b.x += ((f.x - b.x) / d) * s;
        b.y += ((f.y - b.y) / d) * s;
      }
    } else if (this.owner) {
      const o = this.owner,
        v = Math.hypot(o.vx, o.vy) || 1;
      b.x += (o.x + (o.vx / v) * 0.7 - b.x) * Math.min(1, dt * 14);
      b.y += (o.y + (o.vy / v) * 0.7 - b.y) * Math.min(1, dt * 14);
    }
    if (!(this.owner && this.holdFor > 50)) for (const m of this.men) this.move(m, dt); // everyone waits for a penalty
    if ((this.sampleIn -= dt) <= 0) {
      this.sampleIn = 0.05;
      const n = Math.round(TRAIL_S / 0.05);
      for (const m of [...this.men, b]) {
        m.trail.push([m.x, m.y]);
        if (m.trail.length > n) m.trail.shift();
      }
    }
  }
  /** Quiet play: keep it, drifting towards the side with the next chance. A turnover when that side changes. */
  private idlePass() {
    const o = this.owner!;
    this.holdFor = 0.6;
    if (o.side !== this.side) {
      this.pass(
        this.nearest(
          o,
          this.of(this.side).filter((m) => !m.gk),
        ),
      );
      return;
    }
    const bx = this.up(o.side, o.x),
      goal = bx > 74 ? -6 : 9; // don't run out of pitch before the next chance
    const opts = this.of(o.side)
      .filter((m) => m !== o && !m.gk && dist(m, o) < 34 && dist(m, o) > 5)
      .map((m) => ({ m, s: -Math.abs(this.up(m.side, m.x) - bx - goal) + this.rand() * 18 }))
      .sort((x, y) => y.s - x.s);
    this.pass(opts[0]?.m ?? null);
  }
  private move(m: Runner, dt: number) {
    const b = this.ball,
      a = this.attackNow,
      has = this.side === m.side;
    let tx: number,
      ty: number,
      pace = 0.55;
    if (m.gk) {
      const out = clamp((this.up(m.side, b.x) - 4) * 0.08, 0, 7);
      tx = this.up(m.side, 2.5 + out);
      ty = 34 + clamp((b.y - 34) * 0.18, -3.5, 3.5);
    } else {
      const shift = (b.x - 52.5) * 0.55 + (has ? 6 : -4) * (m.side ? -1 : 1);
      tx = clamp(m.home.x + shift, 3, 102);
      ty = clamp(m.home.y + (b.y - 34) * 0.22, 3, 65);
      tx += Math.sin(this.time * 0.9 + m.home.y) * 1.6;
      ty += Math.cos(this.time * 0.7 + m.home.x) * 1.6; // nobody stands still
      if (m === this.owner) {
        tx = m.x + (m.side ? -8 : 8);
        pace = 0.7;
      }
    }
    if (a && a.stage < 3) {
      if (m === a.shooter) {
        tx = a.spot.x;
        ty = a.spot.y;
        pace = 1;
      } else if (m === a.helper) pace = 0.85;
      else if (m === a.by && !m.gk) {
        tx = a.spot.x + (a.side ? -2 : 2);
        ty = a.spot.y;
        pace = 1;
      }
    }
    if (
      !m.gk &&
      !has &&
      m !== a?.by &&
      m ===
        this.nearest(
          b,
          this.men.filter((x) => x.side === m.side && !x.gk),
        )
    ) {
      tx = b.x;
      ty = b.y;
      pace = 0.85;
    } // press the ball
    const dx = tx - m.x,
      dy = ty - m.y,
      d = Math.hypot(dx, dy),
      v = Math.min(m.top * pace, d * 1.6),
      ax = d ? (dx / d) * v - m.vx : -m.vx,
      ay = d ? (dy / d) * v - m.vy : -m.vy,
      al = Math.hypot(ax, ay),
      k = al ? Math.min(1, (9 * dt) / al) : 0;
    m.vx += ax * k;
    m.vy += ay * k;
    m.x = clamp(m.x + m.vx * dt, 0.5, 104.5);
    m.y = clamp(m.y + m.vy * dt, 0.5, 67.5);
    m.kmh += (Math.hypot(m.vx, m.vy) * 3.6 - m.kmh) * Math.min(1, dt * 5);
    if (m.kmh > this.fastest.kmh) this.fastest = { short: m.short, kmh: m.kmh };
  }
}

/* Live 4-a-side: 90 seconds, boards all round so the ball never goes out. Pure simulation, no drawing: the screen
   feeds it a stick and two buttons per side and reads the positions back. Metres; side 0 attacks +x. */
import type { Card } from "./catalog";
import { squadOf, type Bidder, type Goal, type MatchResult } from "./auction";
import { POS_GROUP } from "./ratings";

export const LX = 21,
  LZ = 12.5,
  GOAL = 2.7, // half the goal's width
  BAR = 2.35,
  BALL = 0.14,
  FULL = 90;
const G = 14; // a little heavier than life: lobs come down sooner
export interface Stick {
  x: number;
  z: number;
  sprint: boolean;
  /** true only on the frame it was pressed */
  pass: boolean;
  /** held down; lets go to shoot. Without the ball, pressing it slides */
  shoot: boolean;
}
export interface Man {
  side: 0 | 1;
  /** 0 keeper, 1 back, 2 middle, 3 front */
  role: number;
  card: Card;
  x: number;
  z: number;
  vx: number;
  vz: number;
  dir: number;
  /** seconds left of: being knocked off balance, a slide, a kick swing */
  stun: number;
  slide: number;
  kick: number;
  think: number;
  /** metres run, for the legs */
  run: number;
  /** a keeper's hands, across and up, and where they are going */
  hz: number;
  hy: number;
  dive?: { z: number; y: number };
  /** AI's current wish */
  wx: number;
  wz: number;
  fast: boolean;
}
export type Beat = "kick" | "pass" | "goal" | "save" | "post" | "tackle" | "whistle" | "touch";
type Phase = "ready" | "play" | "goal" | "over";
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const stat = (c: Card, k: string) => (c.attrs as Partial<Record<string, number>>)[k] ?? 45;
/** 0 for a 50, 1 for a 99 */
const n01 = (v: number) => clamp((v - 50) / 49, 0, 1);

/** Your best signing in each line: keeper, back, middle, front. */
export function fours(b: Bidder, formation: string): Card[] {
  const sq = squadOf(b, formation),
    xs = sq.slots
      .flatMap((s, i) => (sq.cards[i] ? [{ c: sq.cards[i]!, g: s.pos === "GK" ? "GK" : POS_GROUP[s.pos] }] : []))
      .sort((a, b) => b.c.overall - a.c.overall),
    out: Card[] = [];
  for (const g of ["GK", "DEF", "MID", "ATT"]) {
    const free = xs.filter((x) => !out.includes(x.c)),
      hit = free.find((x) => x.g === g) ?? free.find((x) => x.g !== "GK") ?? free[0];
    if (hit) out.push(hit.c);
  }
  return out;
}

/** The rival gets a little better with every win in a row. */
export const rival = (streak: number) => Math.min(0.7, 0.15 + streak * 0.06);

export class Kick {
  men: Man[] = [];
  ball = { x: 0, y: BALL, z: 0, vx: 0, vy: 0, vz: 0 };
  owner = -1;
  /** who a pass is meant for */
  to = -1;
  score: [number, number] = [0, 0];
  goals: Goal[] = [];
  shots: [number, number] = [0, 0];
  onTarget: [number, number] = [0, 0];
  time = 0;
  phase: Phase = "ready";
  /** seconds in this phase */
  t = 0;
  /** the man each side's stick moves */
  active: [number, number] = [3, 7];
  charge: [number, number] = [0, 0];
  beats: Beat[] = [];
  scorer = -1;
  private last = -1; // last to touch it
  private lastOf: [number, number] = [3, 7];
  private lock = 0; // the kicker cannot collect his own ball at once
  private safe = 0; // a moment on the ball before he can be robbed
  private shotAt = -9;
  private clock = 0;
  private held = [false, false];
  private rolled = new Set<number>();
  private swap = 0;
  private steered = [false, false];
  constructor(
    teams: [Card[], Card[]],
    private rand: () => number,
    /** 0 easy … 1 hard, for sides nobody is holding a stick for */
    private skill: [number, number] = [0.5, 0.5],
  ) {
    for (const side of [0, 1] as const)
      teams[side].slice(0, 4).forEach((card, role) =>
        this.men.push({
          side,
          role,
          card,
          x: 0,
          z: 0,
          vx: 0,
          vz: 0,
          dir: side ? Math.PI : 0,
          stun: 0,
          slide: 0,
          kick: 0,
          think: 0,
          run: 0,
          hz: 0,
          hy: 1,
          wx: 0,
          wz: 0,
          fast: false,
        }),
      );
    this.kickoff(rand() < 0.5 ? 0 : 1);
  }
  private sgn = (side: 0 | 1) => (side ? -1 : 1);
  /** How much a rival holds back against a person: near 1 at first, near 0 on a long winning run. */
  private soft = (side: 0 | 1) => (this.steered[side ? 0 : 1] && !this.steered[side] ? 1 - this.skill[side] : 0);
  private kickoff(side: 0 | 1) {
    const at = [
      [-LX + 0.9, 0],
      [-11, 2.5],
      [-6, -5],
      [-1.2, 0.6],
    ];
    for (const m of this.men) {
      const s = this.sgn(m.side),
        [x, z] = at[m.role];
      Object.assign(m, {
        x: s * (m.role === 3 && m.side !== side ? -4.5 : x),
        z: s * z,
        vx: 0,
        vz: 0,
        dir: m.side ? Math.PI : 0,
        stun: 0,
        slide: 0,
        kick: 0,
        think: 0.2,
        dive: undefined,
        hz: 0,
        hy: 1,
      });
    }
    this.ball = { x: 0, y: BALL, z: 0, vx: 0, vy: 0, vz: 0 };
    this.owner = side * 4 + 3;
    this.last = this.owner;
    this.to = -1;
    this.charge = [0, 0];
    this.phase = "ready";
    this.t = 0;
    this.active = [side ? 3 : this.owner, side ? this.owner : 7];
    this.safe = 0.8;
  }
  private pace(m: Man) {
    const p = n01((stat(m.card, "acceleration") + stat(m.card, "sprintSpeed")) / 2);
    return (4.6 + p * 1.5) * (m.fast ? 1.32 : 1) * (1 - this.soft(m.side) * 0.2) * (this.steered[m.side] ? 1.05 : 1);
  }
  private near(x: number, z: number, side: 0 | 1, keeper = false) {
    let best = -1,
      d = 1e9;
    this.men.forEach((m, i) => {
      if (m.side !== side || (!keeper && !m.role) || m.stun > 0.2) return;
      const e = Math.hypot(m.x - x, m.z - z);
      if (e < d) {
        d = e;
        best = i;
      }
    });
    return [best, d] as const;
  }

  step(dt: number, sticks: [Stick | null, Stick | null]) {
    this.beats = [];
    this.t += dt;
    this.clock += dt;
    if (this.phase === "ready") {
      if (this.t > 0.9) {
        this.phase = "play";
        this.t = 0;
        this.beats.push("whistle");
      }
      this.sticksHeld(sticks);
      return;
    }
    if (this.phase === "over") return;
    if (this.phase === "goal") {
      // the scorer runs off to celebrate, everyone else slows down
      const s = this.men[this.scorer];
      for (const m of this.men) {
        const go = m === s || (m.side === s.side && m.role);
        m.fast = false;
        this.move(
          m,
          go ? (s.x > 0 ? 0.25 : -0.25) * (m === s ? 1 : 0) + (m === s ? 0 : clamp(s.x - m.x, -1, 1) * 0.8) : 0,
          go ? (m === s ? (s.z > 0 ? 1 : -1) : clamp(s.z - m.z, -1, 1) * 0.8) : 0,
          dt,
        );
      }
      this.fly(dt);
      if (this.t > 2.6) {
        if (this.time >= FULL) this.end();
        else this.kickoff((1 - s.side) as 0 | 1);
      }
      this.sticksHeld(sticks);
      return;
    }
    this.time += dt;
    // full time once the ball is not on its way in; level: next goal wins, up to 30 seconds
    if (
      this.time >= FULL &&
      this.clock - this.shotAt > 1.2 &&
      (this.score[0] !== this.score[1] || this.time >= FULL + 30)
    )
      return this.end();
    this.lock -= dt;
    this.safe -= dt;
    this.swap -= dt;

    for (const side of [0, 1] as const) this.pickActive(side, sticks[side]);
    this.men.forEach((m, i) => {
      m.stun = Math.max(0, m.stun - dt);
      m.kick = Math.max(0, m.kick - dt);
      if (m.slide > 0) {
        m.slide -= dt;
        m.x += Math.cos(m.dir) * 8.5 * dt;
        m.z += Math.sin(m.dir) * 8.5 * dt;
        if (m.slide <= 0) m.stun = Math.max(m.stun, 0.55);
        this.fence(m);
        return;
      }
      const st = sticks[m.side];
      if (m.role === 0) this.keeper(m, i, dt, st);
      else if (st && this.active[m.side] === i) this.human(m, i, st, dt);
      else {
        this.brain(m, i, dt, !!st);
        this.move(m, m.wx, m.wz, dt);
      }
    });
    this.sticksHeld(sticks);
    // nobody stands inside anybody
    for (let a = 0; a < this.men.length; a++)
      for (let b = a + 1; b < this.men.length; b++) {
        const p = this.men[a],
          q = this.men[b],
          dx = q.x - p.x,
          dz = q.z - p.z,
          d = Math.hypot(dx, dz) || 0.01;
        if (d < 0.7) {
          const k = (0.7 - d) / d / 2;
          p.x -= dx * k;
          p.z -= dz * k;
          q.x += dx * k;
          q.z += dz * k;
          this.fence(p);
          this.fence(q);
        }
      }
    this.duels(dt);
    this.fly(dt);
  }
  private sticksHeld(sticks: [Stick | null, Stick | null]) {
    this.held = [!!sticks[0]?.shoot, !!sticks[1]?.shoot];
    this.steered = [!!sticks[0], !!sticks[1]];
  }
  private end() {
    this.phase = "over";
    this.t = 0;
    this.beats.push("whistle", "whistle");
  }

  /** With the ball you are its owner; without it, the man best placed, and Pass switches. */
  private pickActive(side: 0 | 1, st: Stick | null) {
    const own = this.men[this.owner];
    if (own?.side === side) {
      if (own.role) this.active[side] = this.owner;
      return;
    }
    if (this.to >= 0 && this.men[this.to].side === side) {
      if (this.men[this.to].role) this.active[side] = this.to;
      return;
    }
    const [best, d] = this.near(this.ball.x + this.ball.vx * 0.25, this.ball.z + this.ball.vz * 0.25, side),
      cur = this.men[this.active[side]],
      now = Math.hypot(cur.x - this.ball.x, cur.z - this.ball.z);
    if (best < 0 || best === this.active[side]) {
      if (st?.pass) this.active[side] = side * 4 + 1 + ((this.active[side] - side * 4) % 3);
      if (st?.pass) this.swap = 1.2;
      return;
    }
    if (st?.pass || (this.swap <= 0 && d < now - 2.2) || cur.stun > 0.4) this.active[side] = best;
  }

  private human(m: Man, i: number, st: Stick, dt: number) {
    const has = this.owner === i,
      s = m.side;
    m.fast = st.sprint;
    this.move(m, st.x, st.z, dt, has && this.charge[s] > 0 ? 0.7 : 1);
    if (!has) {
      this.charge[s] = 0;
      if (st.shoot && !this.held[s] && !m.stun) this.lunge(m);
      return;
    }
    if (st.pass) return this.pass(i, st.x, st.z);
    if (st.shoot) {
      if (!this.held[s] || this.charge[s]) this.charge[s] = Math.min(1, this.charge[s] + dt / 0.75);
    } else if (this.charge[s]) {
      this.shoot(i, this.charge[s], Math.abs(st.z) > 0.25 ? st.z : 0);
      this.charge[s] = 0;
    }
  }
  private lunge(m: Man) {
    // slide at the ball when it is roughly in front
    const a = Math.atan2(this.ball.z - m.z, this.ball.x - m.x);
    if (Math.hypot(this.ball.z - m.z, this.ball.x - m.x) < 5) m.dir = a;
    m.slide = 0.38;
  }

  private move(m: Man, wx: number, wz: number, dt: number, k = 1) {
    const len = Math.hypot(wx, wz),
      top = m.stun ? 0 : this.pace(m) * k * (this.men[this.owner] === m ? 0.9 : 1),
      f = len > 1 ? 1 / len : 1,
      a = 1 - Math.exp(-dt * (m.stun ? 5 : 9));
    m.vx += (wx * f * top - m.vx) * a;
    m.vz += (wz * f * top - m.vz) * a;
    m.x += m.vx * dt;
    m.z += m.vz * dt;
    const v = Math.hypot(m.vx, m.vz);
    m.run += v * dt;
    const face = v > 0.6 ? Math.atan2(m.vz, m.vx) : Math.atan2(this.ball.z - m.z, this.ball.x - m.x);
    const turn = Math.atan2(Math.sin(face - m.dir), Math.cos(face - m.dir));
    m.dir += turn * (1 - Math.exp(-dt * 13));
    this.fence(m);
  }
  private fence(m: Man) {
    m.x = clamp(m.x, -LX + 0.4, LX - 0.4);
    m.z = clamp(m.z, -LZ + 0.4, LZ - 0.4);
  }

  /** Everyone nobody is steering. */
  private brain(m: Man, i: number, dt: number, mate: boolean) {
    const s = this.sgn(m.side),
      b = this.ball,
      own = this.men[this.owner],
      sk = this.skill[m.side];
    if (this.owner === i) return this.carry(m, i, dt);
    if (this.to === i) {
      // meet the pass
      const k = clamp(Math.hypot(b.x - m.x, b.z - m.z) / 14, 0, 0.7);
      m.fast = true;
      return this.want(m, b.x + b.vx * k, b.z + b.vz * k);
    }
    const [chaser] = this.near(b.x + b.vx * 0.3, b.z + b.vz * 0.3, m.side);
    if (own?.side === m.side || (this.to >= 0 && this.men[this.to].side === m.side)) {
      const drift = Math.sin(this.clock * 0.7 + m.role * 2) * 2.5;
      m.fast = m.role === 3 && s * (m.x - b.x) < 4;
      if (m.role === 1) return this.want(m, clamp(b.x - s * 7, -LX + 4, LX - 4), -b.z * 0.35 + drift);
      if (m.role === 2) return this.want(m, clamp(b.x + s * 1.5, -LX + 5, LX - 5), (b.z > 0 ? -6 : 6) + drift);
      return this.want(m, s * Math.min(LX - 4.5, s * b.x + 8), (b.z > 0 ? -2.5 : 2.5) + drift * 1.4);
    }
    if (!own || i === chaser) {
      // go and get it
      if (i === chaser && !(mate && this.active[m.side] !== i && own)) {
        const lead = own ? 0.12 : 0.3,
          gap = own ? 0.35 * s * sk : 0; // the good ones stay goal-side
        m.fast = Math.hypot(b.x - m.x, b.z - m.z) > 4.5 - sk * 3.5;
        this.want(m, b.x + b.vx * lead - gap * 2, b.z + b.vz * lead);
        if (own?.role && sk > 0.45 && !m.stun && Math.hypot(b.x - m.x, b.z - m.z) < 1.9 && this.rand() < dt * 0.12)
          this.lunge(m);
        return;
      }
    }
    // stay between your man and your goal
    const foe = this.men[(m.side ? 0 : 4) + [0, 3, 2, 1][m.role]],
      gx = -s * LX,
      tight = m.role === 1 ? 0.3 : 0.2;
    m.fast = s * (m.x - b.x) > 1;
    this.want(m, foe.x + (gx - foe.x) * tight, foe.z * (1 - tight));
  }
  private want(m: Man, x: number, z: number) {
    const dx = x - m.x,
      dz = z - m.z,
      d = Math.hypot(dx, dz);
    const k = d < 0.3 ? 0 : Math.min(1, d / 1.5) / d;
    m.wx = dx * k;
    m.wz = dz * k;
  }
  /** An AI man with the ball: shoot, pass or run. */
  private carry(m: Man, i: number, dt: number) {
    const s = this.sgn(m.side),
      sk = this.skill[m.side],
      gx = s * LX,
      d = Math.hypot(gx - m.x, m.z);
    let ax = (gx - m.x) / d,
      az = -m.z / d,
      press = 9;
    for (const o of this.men) {
      if (o.side === m.side || !o.role) continue;
      const dx = m.x - o.x,
        dz = m.z - o.z,
        e = Math.hypot(dx, dz);
      press = Math.min(press, e);
      if (e < 3.5 && -s * dx > -1) {
        az += ((dz || 0.1) / e) * (3.5 - e) * 0.7;
        ax += (dx / e) * (3.5 - e) * 0.15;
      }
    }
    if (Math.abs(m.z) > LZ - 1.5) az -= Math.sign(m.z) * 0.8;
    const l = Math.hypot(ax, az) || 1;
    m.wx = ax / l;
    m.wz = az / l;
    m.fast = press > 2.4;
    m.think -= dt;
    if (m.think > 0 || m.stun) return;
    m.think = 0.34 - sk * 0.14;
    if (
      d < 11.5 &&
      s * (gx - m.x) > 1 &&
      this.rand() < (d < 7 ? 0.8 : press < 1.8 ? 0.35 : (0.12 + (11.5 - d) * 0.06) * (1.6 - sk))
    )
      return this.shoot(i, 0.35 + this.rand() * 0.4, 0);
    if (press < 1.3 + sk * 0.9 && this.rand() < 0.25 + sk * 0.3) this.pass(i, s * 0.5, 0);
  }

  pass(i: number, dx: number, dz: number) {
    const m = this.men[i],
      s = this.sgn(m.side),
      l = Math.hypot(dx, dz);
    if (l < 0.2) {
      dx = Math.cos(m.dir);
      dz = Math.sin(m.dir);
    }
    const n = Math.hypot(dx, dz) || 1;
    let best = -1,
      top = -1e9;
    this.men.forEach((o, j) => {
      if (j === i || o.side !== m.side || o.stun > 0.3) return;
      const x = o.x + o.vx * 0.4 - m.x,
        z = o.z + o.vz * 0.4 - m.z,
        d = Math.hypot(x, z) || 1,
        cos = (x * dx + z * dz) / d / n;
      let v = cos * (l > 0.2 ? 3 : 1.4) - Math.abs(d - 8) * 0.06 + (s * x) / 30 - (o.role ? 0 : 1.6);
      // somebody standing in the way
      for (const e of this.men) {
        if (e.side === m.side) continue;
        const t = clamp(((e.x - m.x) * x + (e.z - m.z) * z) / d / d, 0, 1);
        if (t > 0.08 && Math.hypot(e.x - m.x - x * t, e.z - m.z - z * t) < 1) v -= 0.8;
      }
      if (v > top) {
        top = v;
        best = j;
      }
    });
    if (best < 0) return;
    const o = this.men[best],
      q = n01(stat(m.card, m.role ? "shortPassing" : "gkKicking")),
      d0 = Math.hypot(o.x - m.x, o.z - m.z),
      v = clamp(7 + d0 * 0.85, 9.5, 20),
      t = d0 / v,
      err = (1 - q) * 0.09 * (this.rand() - 0.5) * 2,
      a = Math.atan2(o.z + o.vz * t - m.z, o.x + o.vx * t - m.x) + err;
    this.release(i, Math.cos(a) * v, d0 > 13 ? 4.2 : 0.4, Math.sin(a) * v);
    this.to = best;
    this.beats.push("pass");
  }
  shoot(i: number, power: number, aim: number) {
    const m = this.men[i],
      s = this.sgn(m.side),
      gx = s * LX,
      d = Math.max(1.5, Math.hypot(gx - m.x, m.z)),
      fin = n01(stat(m.card, d > 10 ? "longShots" : "finishing")),
      gk = this.men[m.side ? 0 : 4],
      [, press] = this.near(m.x, m.z, (1 - m.side) as 0 | 1);
    // no aim: the corner the keeper has left open
    const corner = aim
        ? clamp(aim * 1.3, -1, 1)
        : gk.z > 0.15
          ? -0.85
          : gk.z < -0.15
            ? 0.85
            : this.rand() < 0.5
              ? 0.85
              : -0.85,
      wild =
        0.3 +
        (1 - fin) * 0.75 +
        (press < 1.5 ? 0.35 : 0) +
        d * 0.028 +
        this.soft(m.side) * 0.9 +
        Math.max(0, power - 0.8) * 2,
      gauss = () => this.rand() + this.rand() + this.rand() - 1.5,
      tz = corner * (GOAL - 0.45) + gauss() * wild,
      ty = Math.max(0.15, 0.25 + power * 1.45 + gauss() * wild * 0.7),
      v = 15 + power * 5 + n01(stat(m.card, "shotPower")) * 5,
      t = d / v,
      a = Math.atan2(tz - m.z, gx - m.x);
    this.release(i, Math.cos(a) * v, (ty - BALL + 0.5 * G * t * t) / t, Math.sin(a) * v);
    this.shotAt = this.clock;
    this.shots[m.side]++;
    if (Math.abs(tz) < GOAL && ty < BAR) this.onTarget[m.side]++;
    this.beats.push("kick");
  }
  private release(i: number, vx: number, vy: number, vz: number) {
    const m = this.men[i];
    m.kick = 0.3;
    m.dir = Math.atan2(vz, vx);
    Object.assign(this.ball, { vx, vy, vz });
    this.owner = -1;
    this.to = -1;
    this.lock = 0.35;
    this.last = i;
    if (m.role) this.lastOf[m.side] = i;
    this.rolled.clear();
  }
  private take(i: number) {
    if (this.owner !== i) this.beats.push("touch");
    this.owner = i;
    this.to = -1;
    this.last = i;
    if (this.men[i].role) this.lastOf[this.men[i].side] = i;
    this.safe = 0.45;
    this.men[i].think = this.men[i].role ? 0.3 : 0.9;
  }

  private keeper(m: Man, i: number, dt: number, st: Stick | null) {
    const s = this.sgn(m.side),
      line = -s * (LX - 0.7),
      b = this.ball,
      own = this.men[this.owner];
    m.fast = false;
    if (this.owner === i) {
      m.dive = undefined;
      m.hy += (1.1 - m.hy) * 0.2;
      m.hz += (m.z - m.hz) * 0.2;
      m.think -= dt;
      this.move(m, 0, 0, dt);
      if (st?.pass || m.think <= 0) this.pass(i, st && Math.hypot(st.x, st.z) > 0.3 ? st.x : s, st?.z ?? 0);
      return;
    }
    const inbound = -s * b.vx > 7 && !own,
      eta = (m.x - b.x) / b.vx;
    if (inbound && eta > 0 && eta < 1.1) {
      const wait =
        0.17 +
        (1 - n01(stat(m.card, "gkReflexes"))) * 0.2 -
        (st ? 0.05 : this.skill[m.side] * 0.03) +
        this.soft(m.side) * 0.09;
      if (!m.dive && this.clock - this.shotAt > wait) {
        const y = b.y + b.vy * eta - 0.5 * G * eta * eta,
          z = b.z + b.vz * eta;
        if (Math.abs(z) < GOAL + 0.9) m.dive = { z, y: clamp(y, 0.2, BAR) };
      }
    } else if (!inbound || eta < -0.6) m.dive = undefined;
    if (m.dive) {
      const dz = m.dive.z - m.hz,
        dy = m.dive.y - m.hy,
        d = Math.hypot(dz, dy) || 1,
        v = (4.6 + n01(stat(m.card, "gkDiving")) * 2.6) * dt,
        k = Math.min(1, v / d);
      m.hz = clamp(m.hz + dz * k, m.z - 2.3, m.z + 2.3);
      m.hy += dy * k;
      m.z += clamp(m.hz - m.z, -1, 1) * dt * 2;
      m.vx = m.vz = 0;
      return;
    }
    // narrow the angle; come out for a loose ball nobody else is near
    const threat = own && own.side !== m.side ? clamp(1 - (Math.abs(line - own.x) - 4) / 8, 0, 1) : 0,
      dist = Math.hypot(b.x - m.x, b.z - m.z),
      [, foe] = this.near(b.x, b.z, (1 - m.side) as 0 | 1),
      loose = !own && Math.hypot(b.vx, b.vz) < 9 && dist < 5 && dist < foe && Math.abs(line - b.x) < 5;
    m.fast = loose;
    if (loose) this.want(m, b.x, b.z);
    else this.want(m, line + s * threat * 2.2, clamp(b.z * 0.3, -GOAL * 0.8, GOAL * 0.8));
    this.move(m, m.wx, m.wz, dt);
    m.hz = m.z;
    m.hy = 1;
  }

  private duels(dt: number) {
    const b = this.ball,
      own = this.men[this.owner];
    for (const [i, m] of this.men.entries()) {
      if (m.stun || i === this.owner) continue;
      const d = Math.hypot(b.x - m.x, b.z - m.z);
      if (own) {
        if (own.side === m.side || !own.role) continue;
        if (m.slide > 0 && d < 1.05) {
          own.stun = 0.75;
          m.slide = 0.12;
          this.owner = -1;
          this.last = i;
          this.lock = 0;
          Object.assign(b, { vx: Math.cos(m.dir) * 7, vz: Math.sin(m.dir) * 7, vy: 1.5 });
          this.beats.push("tackle");
          return;
        }
        if (m.slide > 0 || d > (this.steered[m.side] ? 1.1 : 0.85) || this.safe > 0) continue;
        const win = n01(stat(m.card, m.role ? "standingTackle" : "gkReflexes")),
          keep = n01((stat(own.card, "dribbling") + stat(own.card, "ballControl")) / 2);
        if (
          this.rand() <
          dt *
            (0.45 + win * 1.3) *
            (1.5 - keep) *
            (this.steered[m.side] ? 2.4 : (0.55 + this.skill[m.side] * 0.9) * (1 - this.soft(m.side) * 0.5))
        ) {
          own.stun = 0.4;
          this.take(i);
          this.beats.push("tackle");
          return;
        }
        continue;
      }
      if (i === this.last && this.lock > 0) continue;
      if (b.y > 1.3 || (!m.role && m.dive)) continue;
      const v = Math.hypot(b.vx, b.vz),
        mine = this.to === i;
      if (d > (mine ? 0.95 : 0.7)) continue;
      if (v > 13 && !mine) {
        // a shot or a hard pass through a crowd: sometimes it hits you
        if (this.rolled.has(i)) continue;
        this.rolled.add(i);
        if (m.side === this.men[this.last]?.side || this.rand() > 0.4) continue;
        b.vx *= -0.25;
        b.vz = b.vz * 0.3 + (this.rand() - 0.5) * 6;
        b.vy = 2.5;
        this.last = i;
        this.to = -1;
        this.beats.push("touch");
        return;
      }
      this.take(i);
      return;
    }
  }

  private fly(dt: number) {
    const b = this.ball,
      own = this.men[this.owner];
    if (own) {
      const reach = own.role ? 0.55 + (own.fast ? 0.2 : 0) : 0.3,
        k = 1 - Math.exp(-dt * 20),
        px = b.x,
        pz = b.z;
      b.x += (own.x + Math.cos(own.dir) * reach - b.x) * k;
      b.z += (own.z + Math.sin(own.dir) * reach - b.z) * k;
      b.x = clamp(b.x, -LX + BALL, LX - BALL);
      b.z = clamp(b.z, -LZ + BALL, LZ - BALL);
      b.y += ((own.role ? BALL : 1) - b.y) * k;
      b.vx = (b.x - px) / dt;
      b.vz = (b.z - pz) / dt;
      b.vy = 0;
      return;
    }
    const px = b.x;
    b.vy -= G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.y < BALL) {
      b.y = BALL;
      b.vy = b.vy < -1.2 ? -b.vy * 0.5 : 0;
    }
    if (b.y < BALL + 0.05) {
      const v = Math.hypot(b.vx, b.vz),
        k = v ? Math.max(0, v - (2.2 + v * 0.45) * dt) / v : 0;
      b.vx *= k;
      b.vz *= k;
    }
    if (this.phase === "goal") {
      // caught by the net
      const e = Math.sign(b.x) * (LX + 1.5);
      if (Math.abs(b.x) > Math.abs(e)) {
        b.x = e;
        b.vx *= -0.1;
        b.vz *= 0.3;
      }
      b.z = clamp(b.z, -GOAL + 0.2, GOAL - 0.2);
      return;
    }
    for (const g of [this.men[0], this.men[4]]) {
      if (!g || (px - g.x) * (b.x - g.x) > 0 || g.stun) continue;
      const hands = Math.hypot(b.z - g.hz, b.y - g.hy) < 0.5,
        body = Math.abs(b.z - g.z) < 0.4 && b.y < 1.75 && !g.dive;
      if ((!hands && !body) || (this.last === this.men.indexOf(g) && this.lock > 0)) continue;
      const v = Math.hypot(b.vx, b.vz);
      this.to = -1;
      if (this.clock - this.shotAt < 1.5) this.beats.push("save");
      if (v < 17 + n01(stat(g.card, "gkHandling")) * 6 && this.rand() < 0.65) {
        this.take(this.men.indexOf(g));
        g.dive = undefined;
      } else {
        b.x = g.x + this.sgn(g.side) * 0.2;
        b.vx *= -0.35;
        b.vz = (b.vz >= 0 ? 1 : -1) * (3 + this.rand() * 4);
        b.vy = 3;
        this.last = this.men.indexOf(g);
        g.stun = 0.5;
      }
      return;
    }
    if (Math.abs(b.z) > LZ - BALL) {
      b.z = Math.sign(b.z) * (LZ - BALL);
      b.vz *= -0.65;
    }
    if (Math.abs(b.x) > LX - BALL && Math.sign(b.vx) === Math.sign(b.x)) {
      const edge = Math.max(Math.abs(b.z) - GOAL, b.y - BAR);
      if (edge < -0.08) {
        if (Math.abs(b.x) > LX) this.goal(b.x > 0 ? 0 : 1);
        return;
      }
      if (edge < 0.14) this.beats.push("post");
      b.x = Math.sign(b.x) * (LX - BALL);
      b.vx *= -0.6;
      this.to = -1;
    }
  }
  private goal(side: 0 | 1) {
    this.scorer = this.men[this.last].side === side && this.men[this.last].role ? this.last : this.lastOf[side];
    this.score[side]++;
    this.goals.push({
      side,
      min: Math.max(1, Math.ceil((this.time / FULL) * 90)),
      cardId: this.men[this.scorer].card.id,
    });
    this.owner = -1;
    this.to = -1;
    this.phase = "goal";
    this.t = 0;
    this.beats.push("goal");
  }
  /** Level after extra time goes to penalties, leaning to the stronger XI. */
  result(strength: [number, number]): MatchResult {
    const base = { score: this.score, goals: this.goals, strength, shots: this.shots, onTarget: this.onTarget };
    if (this.score[0] !== this.score[1]) return { ...base, winner: this.score[0] > this.score[1] ? 0 : 1 };
    const winner = this.rand() < 1 / (1 + Math.exp(-(strength[0] - strength[1]) * 0.15)) ? 0 : 1;
    return { ...base, winner, pens: winner ? [3, 4] : [4, 3] };
  }
}

/* Live 5-a-side: 90 seconds, boards all round so the ball never goes out. Pure simulation, no drawing: the screen
   feeds it a stick and two buttons per side and reads the positions back. Metres; side 0 attacks +x. */
import type { Card } from "./catalog";
import { squadOf, type Bidder, type Goal, type MatchResult } from "./auction";
import { POS_GROUP } from "./ratings";

export const LX = 24,
  LZ = 14,
  GOAL = 2.7, // half the goal's width
  BAR = 2.35,
  BALL = 0.14,
  FULL = 90,
  /** men a side; a man's place in `men` is side * SIZE + role */
  SIZE = 5;
const HEAD = 1.95; // what a man reaches without leaving the ground
const G = 14; // a little heavier than life: lobs come down sooner
export interface Stick {
  x: number;
  z: number;
  sprint: boolean;
  /** true only on the frame it was pressed */
  pass: boolean;
  /** held down; lets go to shoot. Without the ball it slides, or lines up a first-time hit if the ball is in the air */
  shoot: boolean;
  /** pressed this frame: into space ahead of a runner */
  through?: boolean;
  /** pressed this frame: over everybody. Without the ball it pokes a foot in */
  lob?: boolean;
  /** pressed this frame: a quick dash that leaves a defender standing */
  burst?: boolean;
  /** held: with the ball the front men run, without it a team-mate presses too */
  press?: boolean;
  /** pressed this frame: off the ground, over a slide or up for a header */
  jump?: boolean;
  /** pressed this frame: spend a full star meter */
  star?: boolean;
}
/** Run over one to get it. rocket: next shot unstoppable; turbo: your side faster; freeze: rivals frozen;
    giant: your men bigger; magnet: loose balls come to you; wide: the rival goal grows. */
export const POWERS = ["rocket", "turbo", "freeze", "giant", "magnet", "wide"] as const;
export type Power = (typeof POWERS)[number];
/** seconds each lasts; a rocket waits for the next shot instead of running down */
export const LASTS: Record<Power, number> = { rocket: 1, turbo: 6, freeze: 2.5, giant: 7, magnet: 6, wide: 8 };
/** Hits on a ball in the air. diving: a header at full stretch; scorpion: heels over his own head. */
export type Air = "volley" | "header" | "bicycle" | "diving" | "scorpion";
/** Shots off the ground, picked by the situation. trivela: outside of the boot; curler: inside, bending in;
    knuckle: long and wobbling; panenka: a cheeky dink; rabona: behind the standing leg; backheel: facing away. */
export type Strike = "trivela" | "curler" | "knuckle" | "panenka" | "rabona" | "backheel";
export type Act = Air | Strike;
/** Ways past a man. */
export type Trick = "stepover" | "roulette" | "elastico" | "rainbow" | "nutmeg";
/** seconds the body is busy with each */
export const SWING: Record<Act, number> = {
  volley: 0.4,
  header: 0.4,
  bicycle: 0.7,
  diving: 0.6,
  scorpion: 0.7,
  trivela: 0.4,
  curler: 0.4,
  knuckle: 0.45,
  panenka: 0.4,
  rabona: 0.5,
  backheel: 0.35,
};
export const TRICKS: Record<Trick, number> = {
  stepover: 0.4,
  roulette: 0.55,
  elastico: 0.35,
  rainbow: 0.6,
  nutmeg: 0.35,
};
/** The stat behind each struck shot, its error and pace beside a plain one, and its bend towards the middle of the
    goal in m/s² (minus: away from it). */
const STRIKES: Record<Exclude<Strike, "panenka">, { stat: string; wild: number; v: number; bend: number }> = {
  curler: { stat: "curve", wild: 0.85, v: 0.92, bend: 11 },
  trivela: { stat: "curve", wild: 1.1, v: 0.95, bend: -10 },
  knuckle: { stat: "longShots", wild: 1, v: 1.05, bend: 0 },
  rabona: { stat: "curve", wild: 1.3, v: 0.85, bend: 6 },
  backheel: { stat: "finishing", wild: 1.2, v: 0.62, bend: 0 },
};
/** seconds the ball waits at his foot while the leg comes round; a plain shot goes at once */
const WINDUP = 0.08,
  DINK = 0.12;
const WOBBLE = 0.45; // the last seconds of a knuckle ball
/* The match's temper. Change these with the bots in kick.balance.test.ts running. */
const LEAD = 0.6, // a rival's skill for every goal he is behind
  FORM = 0.8, // and for good play by the person he faces
  TOP = 1.2, // the most it comes to
  SAME = 0.06, // and for each shot of a kind he has just seen
  WISE = 0.08, // seconds sooner the keeper goes for one of those
  WISE_MAX = 0.3,
  READS = 0.12, // seconds sooner a skilful keeper goes at all
  BLINK = 0.04, // nobody goes sooner than this
  QUICK = 0.3, // how much faster his hands are
  HELP = 0.7; // how much of a crooked run at the ball a man puts right himself
/** let go in here and the shot is a clean one */
export const GOLD = [0.6, 0.82] as const;
/** seconds a lit star burns */
export const FIRE = 8;
export interface Man {
  side: 0 | 1;
  /** 0 keeper, 1 back, 2 left middle, 3 right middle, 4 front */
  role: number;
  card: Card;
  x: number;
  z: number;
  vx: number;
  vz: number;
  dir: number;
  /** height of his boots off the grass, and how fast it is changing */
  y: number;
  vy: number;
  /** seconds left of a heavy landing */
  land: number;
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
  /** seconds left of a dash, and until the next */
  burst: number;
  cool: number;
  /** waiting to hit a ball in the air first time */
  armed: number;
  /** how he is hitting it, while `kick` runs */
  act?: Act;
  /** the trick he is doing, and seconds left of it */
  trick?: Trick;
  tricking: number;
  /** AI's current wish */
  wx: number;
  wz: number;
  fast: boolean;
}
export type Beat =
  | "kick"
  | "pass"
  | "goal"
  | "save"
  | "post"
  | "tackle"
  | "whistle"
  | "touch"
  | "burst"
  | "skill"
  | "gold"
  | "star"
  | "power"
  | "jump"
  | Act
  | Trick;
type Ball = "feet" | "through" | "lob";
type Phase = "ready" | "play" | "goal" | "over";
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const stat = (c: Card, k: string) => (c.attrs as Partial<Record<string, number>>)[k] ?? 45;
/** 0 for a 50, 1 for a 99 */
const n01 = (v: number) => clamp((v - 50) / 49, 0, 1);

/** Your best signing in each line: keeper, back, two in the middle, front. */
export function five(b: Bidder, formation: string): Card[] {
  const sq = squadOf(b, formation),
    xs = sq.slots
      .flatMap((s, i) => (sq.cards[i] ? [{ c: sq.cards[i]!, g: s.pos === "GK" ? "GK" : POS_GROUP[s.pos] }] : []))
      .sort((a, b) => b.c.overall - a.c.overall),
    take = (ok: (x: (typeof xs)[number]) => boolean) => {
      const i = xs.findIndex(ok);
      return i < 0 ? undefined : xs.splice(i, 1)[0].c;
    };
  // everybody in his own line first, so a gap never takes the only striker
  return ["GK", "DEF", "MID", "MID", "ATT"]
    .map((g) => take((x) => x.g === g))
    .map((c) => c ?? take((x) => x.g !== "GK") ?? take(() => true))
    .filter((c) => c !== undefined);
}

/** The rival gets a little better with every win in a row. */
export const rival = (streak: number) => Math.min(0.68, 0.15 + streak * 0.045);

/** metres: a rival this close and he takes it early, off his head. */
export const MARK = 1.5;
/** Which third of the goal: -1, 0 the middle, 1. */
export const third = (z: number) => (Math.abs(z) < GOAL * 0.28 ? 0 : Math.sign(z));
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The way a ball flies after `dt` more of its spin. */
const bent = (vx: number, vz: number, spin: number, dt: number) => {
  const v = Math.hypot(vx, vz),
    a = Math.atan2(vz, vx) - (spin * dt) / (v || 1);
  return [Math.cos(a) * v, Math.sin(a) * v, spin * Math.exp(-dt)] as const;
};
/** Where across x = gx a ball hit at angle `a` ends up. */
const lands = (b: { x: number; z: number }, gx: number, a: number, v: number, spin: number) => {
  let { x, z } = b,
    vx = Math.cos(a) * v,
    vz = Math.sin(a) * v;
  for (let n = 0; n < 240 && (gx - x) * vx > 0; n++) {
    [vx, vz, spin] = bent(vx, vz, spin, 1 / 60);
    x += vx / 60;
    z += vz / 60;
  }
  return z + ((gx - x) * vz) / vx;
};
type Spot = { x: number; y: number; z: number };
/** Where a man runs to meet a ball in the air: under it as it comes down to foot height, or thereabouts. */
export function under(
  b: Spot & { vx: number; vy: number; vz: number },
  m: { side: 0 | 1; x: number; z: number; dir: number; armed: number },
) {
  const t = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * G * (b.y - 1.15)))) / G,
    x = b.x + b.vx * t,
    z = b.z + b.vz * t,
    s = m.side ? -1 : 1,
    past = s * (m.x - x),
    off = Math.abs(m.z - z);
  // a step too far on, and facing goal: he does not turn back, he lets it fall to his heels
  if (m.armed && past > 0.45 && past < 0.9 && off < 0.4 && s * Math.cos(m.dir) > 0.8)
    return { x: m.x + s * 0.38, z: m.z };
  // coming from deep at a cross: he holds his run, then goes through the ball
  if (past < -0.4 && s * x > LX - 9 && off < 1.5) return { x: x + s * (t > 0.38 ? -2.6 : 1.5), z };
  return { x, z };
}
/** How a man hits a ball in the air at this moment; undefined if he cannot, or should let it drop. Nothing here is
    random and every edge is a plain distance, speed or angle, so the screen can run it a moment ahead.
    `marked`: a rival within MARK of him. `big`: a giant. */
export function hitOf(
  b: Spot & { vy: number },
  m: Spot & Pick<Man, "side" | "dir" | "vx" | "vz" | "vy">,
  marked: boolean,
  big = false,
): Air | undefined {
  const dx = b.x - m.x,
    dz = b.z - m.z,
    d = Math.hypot(dx, dz),
    cos = Math.cos(m.dir),
    sin = Math.sin(m.dir),
    front = dx * cos + dz * sin, // how far in front of him it is
    goalward = cos * (m.side ? -1 : 1),
    reach = big ? 1.5 : 1,
    up = m.y > 0.15;
  if (b.y < 0.4 || b.vy > 2) return;
  // flat out and it is dropping short of him: he throws himself at it
  if (!up && b.y > 0.6 && b.y <= 1.55 && goalward > 0.3 && m.vx * cos + m.vz * sin > 4.5)
    if (front > 0.85 && front < 1.75 * reach && d - front < 0.4) return "diving";
  if (b.y > HEAD + m.y + (big ? 0.4 : 0) || d > 1.15 * reach) return;
  // left alone he lets it drop, for a volley or an overhead
  if (b.y > 1.55 && !(up || marked)) return;
  // on his way up he waits for the top of the jump
  if (up && m.vy > 1.5 && b.y > 1.7) return;
  if (b.y > 1.55 || up) return "header";
  // facing goal with the ball falling behind him: it has to drop to his heels
  if (goalward > 0.5 && front < -0.25 && b.vy < 0) return b.y > 1.05 ? undefined : "scorpion";
  return b.y > 0.75 && goalward < -0.1 ? "bicycle" : "volley";
}

export class Kick {
  men: Man[] = [];
  /** spin: sideways bend, m/s² to the left of its flight; it fades */
  ball = { x: 0, y: BALL, z: 0, vx: 0, vy: 0, vz: 0, spin: 0 };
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
  active: [number, number] = [SIZE - 1, 2 * SIZE - 1];
  charge: [number, number] = [0, 0];
  /** where a held shot is pointing, across the goal: -1 … 1 */
  aim: [number, number] = [0, 0];
  /** good play fills it; full, it can be lit */
  star: [number, number] = [0, 0];
  fire: [number, number] = [0, 0];
  /** the last shot was a lit one */
  hot = false;
  /** how the last shot was hit */
  how?: Act | "gold" | "star";
  /** who a pass would find now, for the person's side, and whether he is free */
  mate = -1;
  free = false;
  /** lying on the pitch, waiting; `t` seconds since it landed */
  pickups: { kind: Power; x: number; z: number; t: number }[] = [];
  /** seconds left of each side's power-ups (see LASTS) */
  powers: [Partial<Record<Power, number>>, Partial<Record<Power, number>>] = [{}, {}];
  /** the last one taken, for the caption */
  got?: { side: 0 | 1; kind: Power };
  beats: Beat[] = [];
  scorer = -1;
  /** one man and a keeper (engine/snow.ts): no power-ups, and the keeper stays as good as he was */
  drill = false;
  /** penalties: the end they are taken at, seen from behind the taker */
  spot?: 1 | -1;
  /** penalties: the side each keeper has picked, -1 … 1 across the goal, 0 to stand still */
  guess: [number?, number?] = [];
  private last = -1; // last to touch it
  private lastOf: [number, number] = [SIZE - 1, 2 * SIZE - 1];
  private lock = 0; // the kicker cannot collect his own ball at once
  private safe = 0; // a moment on the ball before he can be robbed
  private shotAt = -9;
  private clock = 0;
  private held = [false, false];
  private rolled = new Set<number>();
  private swap = 0;
  private steered = [false, false];
  private press = [false, false];
  private into?: { x: number; z: number }; // the space a through ball is rolling towards
  private late = 0; // how slowly, or how early, the keeper reads this shot
  private chipped = false;
  private wound?: { i: number; left: number; hit: () => void }; // a struck shot on its way to being hit
  private wobble = 0; // seconds until a knuckle ball gets there
  private cut = [0, 0]; // how fast he was going across when he shaped to shoot
  private dinks = [0, 0]; // panenkas tried: a keeper learns
  private habit: [{ how?: string; n: number }, { how?: string; n: number }] = [{ n: 0 }, { n: 0 }]; // same shot, how many running
  private seen = new Map<Man, Trick>(); // the last trick tried on each man
  private fed = -1; // the side that has used its pass back to the keeper; a rival touch gives it back
  private next = 8; // seconds to the next pickup
  private keen = [false, false]; // whether each side's spare men fancy it
  constructor(
    teams: [Card[], Card[]],
    private rand: () => number,
    /** 0 easy … 1 hard, for sides nobody is holding a stick for */
    private skill: [number, number] = [0.5, 0.5],
  ) {
    for (const side of [0, 1] as const)
      teams[side].slice(0, SIZE).forEach((card, role) =>
        this.men.push({
          side,
          role,
          card,
          x: 0,
          z: 0,
          vx: 0,
          vz: 0,
          dir: side ? Math.PI : 0,
          y: 0,
          vy: 0,
          land: 0,
          stun: 0,
          slide: 0,
          kick: 0,
          think: 0,
          run: 0,
          hz: 0,
          hy: 1,
          burst: 0,
          cool: 0,
          armed: 0,
          tricking: 0,
          wx: 0,
          wz: 0,
          fast: false,
        }),
      );
    this.kickoff(rand() < 0.5 ? 0 : 1);
  }
  private sgn = (side: 0 | 1) => (side ? -1 : 1);
  private on = (side: number, kind: Power) => (this.powers[side as 0 | 1][kind] ?? 0) > 0;
  private frozen = (side: 0 | 1) => this.on(1 - side, "freeze");
  /** Half the width, right now, of the goal this side is attacking. */
  goalHalf = (side: 0 | 1) => GOAL * (this.on(side, "wide") ? 1.5 : 1);
  private form = [0, 0]; // good play so far this match, goals aside
  /** An unsteered rival's skill against a person: he digs in when behind or up against somebody who can play, and
      eases off when ahead. */
  private wit = (side: 0 | 1) =>
    !this.drill && this.steered[side ? 0 : 1] && !this.steered[side]
      ? clamp(
          this.skill[side] +
            (this.score[side ? 0 : 1] - this.score[side]) * LEAD +
            Math.max(0, this.form[side ? 0 : 1] - 0.7) * FORM,
          -0.6,
          TOP,
        )
      : this.skill[side];
  /** How much a rival holds back against a person: near 1 at first, near 0 on a long winning run. */
  private soft = (side: 0 | 1) => (this.steered[side ? 0 : 1] && !this.steered[side] ? 1 - this.wit(side) : 0);
  private kickoff(side: 0 | 1) {
    const at = [
      [-LX + 0.9, 0],
      [-14, 1],
      [-7, -7.5],
      [-7, 7.5],
      [-1.2, 0.6],
    ];
    for (const m of this.men) {
      const s = this.sgn(m.side),
        [x, z] = at[m.role];
      Object.assign(m, {
        x: s * (m.role === 4 && m.side !== side ? -4.5 : x),
        z: s * z,
        vx: 0,
        vz: 0,
        dir: m.side ? Math.PI : 0,
        y: 0,
        vy: 0,
        land: 0,
        stun: 0,
        slide: 0,
        kick: 0,
        think: 0.2,
        dive: undefined,
        hz: 0,
        hy: 1,
        burst: 0,
        cool: 0,
        armed: 0,
        act: undefined,
        trick: undefined,
        tricking: 0,
      });
    }
    for (const p of this.powers) delete p.freeze;
    this.hot = false;
    this.mate = -1;
    this.ball = { x: 0, y: BALL, z: 0, vx: 0, vy: 0, vz: 0, spin: 0 };
    this.wound = undefined;
    this.owner = side * SIZE + 4;
    this.last = this.owner;
    this.to = -1;
    this.charge = [0, 0];
    this.phase = "ready";
    this.t = 0;
    this.active = [side ? 4 : this.owner, side ? this.owner : SIZE + 4];
    this.safe = 0.8;
    this.fed = -1;
  }
  private pace(m: Man) {
    return (
      (5.2 + n01(stat(m.card, "sprintSpeed")) * 1.5) *
      (m.fast ? 1.5 : 1) *
      (m.land > 0 ? 0.55 : 1) *
      (1 - this.soft(m.side) * 0.26) *
      (this.steered[m.side] ? 1.05 : 1) *
      (this.fire[m.side] > 0 ? 1.12 : 1) *
      (this.on(m.side, "turbo") ? 1.25 : 1) *
      (this.frozen(m.side) ? 0.6 : 1)
    );
  }
  /** Good play fills the star; a rival nobody is steering earns it slower. */
  private earn(side: 0 | 1, v: number, form = v) {
    this.form[side] += form;
    if (this.fire[side] <= 0) this.star[side] = Math.min(1, this.star[side] + v * (this.steered[side] ? 1 : 0.5));
  }
  private light(side: 0 | 1) {
    if (this.star[side] < 1) return;
    this.star[side] = 0;
    this.fire[side] = FIRE;
    this.beats.push("star");
  }
  private inAir = () => this.owner < 0 && (this.ball.y > 1 || this.ball.vy > 3);
  private near(x: number, z: number, side: 0 | 1, skip = -1) {
    let best = -1,
      d = 1e9;
    this.men.forEach((m, i) => {
      if (m.side !== side || !m.role || i === skip || m.stun > 0.2) return;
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
    for (const m of this.men) this.hop(m, dt);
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
        const run = this.t < 1.1,
          dx = s.x + [0, -1.2, 1.2, 1.8, 0][m.role] - m.x,
          dz = s.z - [0, 0.9, 0.9, -0.4, 1.7][m.role] - m.z,
          d = Math.max(1, Math.hypot(dx, dz));
        m.fast = false;
        m.stun = Math.max(0, m.stun - dt);
        m.kick = Math.max(0, m.kick - dt);
        if (!m.kick) m.act = undefined;
        m.tricking = 0;
        m.trick = undefined;
        // he runs, then stops to dance; the others arrive and leave him room
        if (m === s) this.move(m, run ? (s.x > 0 ? 0.25 : -0.25) : 0, run ? (s.z > 0 ? 1 : -1) : 0, dt);
        else if (m.side === s.side && m.role) this.move(m, dx / d, dz / d, dt);
        else this.move(m, 0, 0, dt);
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
    // full time once the ball is not on its way in; level goes to penalties (engine/pens.ts)
    if (this.time >= FULL && this.clock - this.shotAt > 1.2) return this.end();
    this.lock -= dt;
    this.safe -= dt;
    this.swap -= dt;

    for (const side of [0, 1] as const) {
      this.pickActive(side, sticks[side]);
      this.press[side] = !!sticks[side]?.press;
      this.fire[side] = Math.max(0, this.fire[side] - dt);
      if (!sticks[side] && this.men[this.owner]?.side === side) this.light(side);
    }
    if (!this.drill) this.gifts(dt);
    this.men.forEach((m, i) => {
      m.stun = Math.max(0, m.stun - dt);
      if (m.role && this.frozen(m.side)) {
        m.stun = Math.max(m.stun, this.powers[1 - m.side].freeze!);
        m.slide = 0;
      }
      m.kick = Math.max(0, m.kick - dt);
      if (!m.kick) m.act = undefined;
      m.tricking = m.stun ? 0 : Math.max(0, m.tricking - dt);
      if (!m.tricking) m.trick = undefined;
      m.burst = Math.max(0, m.burst - dt);
      m.cool = Math.max(0, m.cool - dt);
      m.armed = Math.max(0, m.armed - dt);
      if (m.slide > 0) {
        m.slide -= dt;
        m.x += Math.cos(m.dir) * 8.5 * dt;
        m.z += Math.sin(m.dir) * 8.5 * dt;
        if (m.slide <= 0) m.stun = Math.max(m.stun, 0.8);
        this.fence(m);
        return;
      }
      if (this.wound?.i === i) {
        this.move(m, 0, 0, dt);
        if ((this.wound.left -= dt) > 0) return;
        if (this.owner === i) this.wound.hit();
        this.wound = undefined;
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
        // through his legs, or round him while he is beaten
        if ((p.tricking && q.stun) || (q.tricking && p.stun)) continue;
        if (d < 0.7) {
          // a giant holds his ground and the other man gives way
          const k = (0.7 - d) / d,
            give = 0.5 + (Number(this.on(q.side, "giant")) - Number(this.on(p.side, "giant"))) / 2;
          p.x -= dx * k * give;
          p.z -= dz * k * give;
          q.x += dx * k * (1 - give);
          q.z += dz * k * (1 - give);
          this.fence(p);
          this.fence(q);
        }
      }
    this.duels(dt);
    this.pull(dt);
    this.fly(dt);
  }
  /** Power-ups: drop them, run them down, and hand one over when it is touched. */
  private gifts(dt: number) {
    for (const p of this.powers) for (const k of POWERS) if (k !== "rocket" && p[k] && (p[k] -= dt) <= 0) delete p[k];
    for (const g of this.pickups) g.t += dt;
    this.pickups = this.pickups.filter((g) => {
      const m = this.men.find(
        (o) => o.role && Math.hypot(o.x - g.x, o.z - g.z) < (this.on(o.side, "giant") ? 1.3 : 0.9),
      );
      if (m) {
        this.powers[m.side][g.kind] = LASTS[g.kind];
        this.got = { side: m.side, kind: g.kind };
        this.beats.push("power");
      }
      return !m && g.t < 9;
    });
    this.next -= dt;
    if (this.next > 0 || this.pickups.length > 1) return;
    this.next = 10 + this.rand() * 4;
    // of a few spots, the one both sides are most equally far from, and not under anybody's feet
    let best = { x: 0, z: 0 },
      low = 1e9;
    for (let n = 0; n < 8; n++) {
      const x = (this.rand() * 2 - 1) * (LX - 5),
        z = (this.rand() * 2 - 1) * (LZ - 2),
        [a, b] = [this.near(x, z, 0)[1], this.near(x, z, 1)[1]],
        v = Math.abs(a - b) + (Math.min(a, b) < 3 ? 20 : 0);
      if (v < low) {
        low = v;
        best = { x, z };
      }
    }
    this.pickups.push({ kind: POWERS[Math.floor(this.rand() * POWERS.length)], ...best, t: 0 });
    this.keen = this.skill.map((sk) => this.rand() < 0.1 + sk * 0.6);
  }
  /** Loose balls, but never a shot, swing towards a side with the magnet. */
  private pull(dt: number) {
    const b = this.ball;
    if (this.owner >= 0 || this.clock - this.shotAt < 1.2) return;
    for (const side of [0, 1] as const) {
      if (!this.on(side, "magnet")) continue;
      const i = this.men[this.to]?.side === side ? this.to : this.near(b.x, b.z, side)[0],
        m = this.men[i];
      if (!m || (i === this.last && this.lock > 0)) continue;
      const dx = m.x - b.x,
        dz = m.z - b.z,
        d = Math.hypot(dx, dz) || 1,
        v = Math.max(6, Math.hypot(b.vx, b.vz)),
        k = 1 - Math.exp(-dt * 6);
      if (d > 5) continue;
      b.vx += ((dx / d) * v - b.vx) * k;
      b.vz += ((dz / d) * v - b.vz) * k;
    }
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
      if (st?.pass) this.active[side] = side * SIZE + 1 + ((this.active[side] - side * SIZE) % (SIZE - 1));
      if (st?.pass) this.swap = 1.2;
      return;
    }
    if (st?.pass || (this.swap <= 0 && d < now - 2.2) || cur.stun > 0.4) this.active[side] = best;
  }

  private human(m: Man, i: number, st: Stick, dt: number) {
    const has = this.owner === i,
      s = m.side,
      b = this.ball,
      still = Math.hypot(st.x, st.z) < 0.2;
    m.fast = st.sprint;
    if (st.star) this.light(s);
    if (st.jump && !(has && this.rainbow(m, i))) this.jump(m);
    if (st.burst) this.dash(m, i, st.x, st.z);
    if (m.trick === "roulette") this.move(m, m.wx, m.wz, dt);
    else if (!has && this.to === i && (still || m.armed || this.last === i)) {
      // hands off the stick, or his own flick: he goes to meet it himself
      this.meet(m);
      this.move(m, m.wx, m.wz, dt);
    } else {
      let { x, z } = st;
      const dx = b.x + b.vx * 0.15 - m.x,
        dz = b.z + b.vz * 0.15 - m.z,
        d = Math.hypot(dx, dz),
        off = turned(Math.atan2(dz, dx) - Math.atan2(z, x));
      // going for the ball and a little off line: he straightens it out himself
      if (!has && !still && d < 7 && Math.abs(off) < 0.9 && this.men[this.owner]?.side !== s) {
        const a = Math.atan2(z, x) + off * HELP,
          l = Math.hypot(x, z);
        x = Math.cos(a) * l;
        z = Math.sin(a) * l;
      }
      this.move(m, x, z, dt, has && this.charge[s] > 0 ? 0.6 : 1);
    }
    if (!has || this.frozen(s)) {
      this.charge[s] = 0;
      if (m.stun) return;
      if (m.armed && this.rising(m) && this.marked(m)) this.jump(m);
      if (m.armed && Math.abs(st.z) > 0.4) this.aim[s] = Math.sign(st.z) * 0.7;
      if (st.shoot && !this.held[s] && this.inAir() && (this.to === i || Math.hypot(b.x - m.x, b.z - m.z) < 4)) {
        m.armed = 1.1;
        this.aim[s] = Math.abs(st.z) > 0.4 ? Math.sign(st.z) * 0.7 : 0;
        return;
      }
      // a button pressed early must not put him on the floor while his own side has it
      if ((this.men[this.owner] ?? this.men[this.to])?.side === s) return;
      if (st.shoot && !this.held[s]) this.lunge(m);
      else if (st.through) this.lunge(m);
      else if (st.lob) this.poke(m, i);
      return;
    }
    const kind = st.lob ? "lob" : st.through || st.press ? "through" : "feet";
    this.mate = this.target(i, st.x, st.z, kind);
    const o = this.men[this.mate];
    this.free = !!o && this.near(o.x, o.z, (1 - s) as 0 | 1)[1] > 2.6;
    if (st.lob && (this.charge[s] ? this.panenka(i, this.aim[s]) : this.chip(i, st.x))) return;
    if (st.pass || st.through || st.lob) return this.pass(i, st.x, st.z, kind);
    if (st.shoot) {
      if (!this.held[s]) this.aim[s] = Math.abs(st.z) > 0.4 ? Math.sign(st.z) * 0.7 : this.gap(s) * 0.8;
      if (!this.held[s]) this.cut[s] = m.vz;
      if (!this.held[s] || this.charge[s]) this.charge[s] = Math.min(1, this.charge[s] + dt / 0.85);
      this.aim[s] = clamp(this.aim[s] + st.z * dt * 2.6, -1, 1);
    } else if (this.charge[s]) {
      const c = this.charge[s],
        gold = c >= GOLD[0] && c <= GOLD[1];
      this.charge[s] = 0;
      this.hit(i, c, this.aim[s], gold, this.shape(m, this.aim[s], this.cut[s], gold));
    }
  }
  /** The side of the goal the keeper has left open. */
  private gap(side: 0 | 1) {
    const z = this.men[side ? 0 : SIZE].z;
    return z > 0.15 ? -1 : z < -0.15 ? 1 : this.rand() < 0.5 ? 1 : -1;
  }
  private dash(m: Man, i: number, x: number, z: number) {
    if (m.cool > 0 || m.stun || m.y > 0) return;
    const has = this.owner === i,
      sp = Math.hypot(m.vx, m.vz),
      run = sp > 2 ? Math.atan2(m.vz, m.vx) : m.dir,
      to = Math.hypot(x, z) > 0.2 ? Math.atan2(z, x) : run,
      off = Math.abs(turned(to - run)),
      foe = this.facing(m, run, 1.2),
      t: Trick | undefined = !has
        ? undefined
        : off > 2.1
          ? "roulette"
          : off > 0.75
            ? "elastico"
            : foe && foe.d < 2.1 && foe.off < 0.5 && Math.cos(foe.o.dir - run) < -0.6
              ? "nutmeg"
              : foe && foe.d < 4
                ? "stepover"
                : undefined;
    m.cool = this.fire[m.side] > 0 ? 1.2 : 2.2;
    this.beats.push("burst");
    if (t === "roulette") {
      // he turns on the ball and carries on the way he was going
      m.wx = Math.cos(run);
      m.wz = Math.sin(run);
    } else {
      m.dir = to;
      m.burst = 0.24;
    }
    if (!has) return;
    this.safe = Math.max(this.safe, t === "roulette" ? TRICKS.roulette : 0.4);
    if (t) this.show(m, t);
    for (const [j, o] of this.men.entries()) {
      const d = Math.hypot(o.x - m.x, o.z - m.z);
      if (o.side === m.side || !o.role || o.stun || this.on(o.side, "giant") || d > 1.7) continue;
      if (this.fools(m, o, d, t)) this.beaten(m, o, 0.6);
      else if (t && d < 1.6 && this.rand() < 0.5) return this.rob(j, m, 0.45);
    }
  }
  private show(m: Man, t: Trick) {
    m.trick = t;
    m.tricking = TRICKS[t];
    this.beats.push(t);
  }
  /** The nearest rival ahead of him, `wide` radians either side of the way he is going. */
  private facing(m: Man, run: number, wide: number) {
    let best: { o: Man; d: number; off: number } | undefined;
    for (const o of this.men) {
      if (o.side === m.side || !o.role || o.stun) continue;
      const d = Math.hypot(o.x - m.x, o.z - m.z),
        off = Math.abs(turned(Math.atan2(o.z - m.z, o.x - m.x) - run));
      if (off < wide && d < (best?.d ?? 9)) best = { o, d, off };
    }
    return best;
  }
  /** Feet against a tackler, best done an arm's length away; the same trick twice running hardly works on anybody. */
  private fools(m: Man, o: Man, d: number, t?: Trick) {
    const odds =
        0.42 +
        n01((stat(m.card, "dribbling") + stat(m.card, "agility")) / 2) * 0.35 +
        (m.card.sm - 3) * 0.04 -
        n01(stat(o.card, "standingTackle")) * 0.15 +
        (d > 0.9 && d < 1.5 ? 0.1 : -0.05),
      wise = t && this.seen.get(o) === t ? 0.35 : 0;
    if (t) this.seen.set(o, t);
    return this.rand() < (odds - wise) * (this.steered[m.side] ? 1 : 0.65);
  }
  private beaten(m: Man, o: Man, secs: number) {
    o.stun = secs;
    if (this.beats.includes("skill")) return;
    this.earn(m.side, m.trick === "nutmeg" || m.trick === "rainbow" ? 0.12 : 0.05);
    this.beats.push("skill");
  }
  private rob(i: number, own: Man, secs: number) {
    own.stun = secs;
    own.burst = 0;
    this.take(i);
    this.earn(this.men[i].side, 0.06);
    this.beats.push("tackle");
  }
  /** Up and over the man in front, for himself to run on to. */
  private rainbow(m: Man, i: number) {
    const sp = Math.hypot(m.vx, m.vz),
      run = sp > 2 ? Math.atan2(m.vz, m.vx) : m.dir,
      foe = this.facing(m, run, 0.6);
    if (!foe || foe.d > 2.4 || foe.o.slide > 0 || m.cool > 0 || m.stun || m.y > 0) return false;
    m.cool = 2.2;
    this.show(m, "rainbow");
    if (!this.fools(m, foe.o, foe.d, "rainbow")) {
      if (foe.d < 1.7 && this.rand() < 0.6) this.rob(this.men.indexOf(foe.o), m, 0.45);
      return true;
    }
    const t = 1.05, // long enough to clear his head
      v = clamp(sp * 1.05, 5.5, 8);
    this.release(i, Math.cos(run) * v, (G * t) / 2, Math.sin(run) * v);
    this.to = i;
    this.lock = 0.5;
    this.beaten(m, foe.o, 0.7);
    return true;
  }
  private poke(m: Man, i: number) {
    const own = this.men[this.owner],
      b = this.ball;
    m.kick = 0.25;
    if (own?.role && own.side !== m.side && Math.hypot(b.x - m.x, b.z - m.z) < 1.5 && this.safe <= 0)
      if (this.rand() < (0.3 + n01(stat(m.card, "standingTackle")) * 0.3) * this.weight(m, own))
        return this.rob(i, own, 0.45);
    m.stun = 0.7; // a miss leaves him flat-footed
  }
  /** A giant wins the shoulder-to-shoulder stuff. */
  private weight = (m: Man, own: Man) => (this.on(m.side, "giant") ? 2 : 1) * (this.on(own.side, "giant") ? 0.2 : 1);
  /** Over a keeper who has wandered off his line. */
  private chip(i: number, x: number) {
    const m = this.men[i],
      s = this.sgn(m.side),
      gk = this.men[m.side ? 0 : SIZE],
      d = Math.hypot(s * LX - m.x, m.z),
      out = LX - s * gk.x;
    if (!gk || d > 12 || d < 3.5 || out < 1.7 || s * x < 0.5) return false;
    const t = 0.75 + d * 0.03,
      z = (this.rand() - 0.5) * 1.6,
      a = Math.atan2(z - m.z, s * (LX + 0.3) - m.x),
      v = d / t;
    this.release(i, Math.cos(a) * v, (1.1 + this.rand() * 0.9 + 0.5 * G * t * t) / t, Math.sin(a) * v);
    this.shotAt = this.clock;
    this.shots[m.side]++;
    this.onTarget[m.side]++;
    this.chipped = true;
    this.late = this.rand() - 0.4;
    this.beats.push("kick");
    return true;
  }
  /** A dink down the middle: in if the keeper goes, straight to him if he waits. */
  private panenka(i: number, aim: number) {
    const m = this.men[i],
      s = this.sgn(m.side),
      gk = this.men[m.side ? 0 : SIZE],
      d = Math.hypot(s * LX - m.x, m.z);
    if (!gk || d > 10 || d < 3 || Math.abs(m.z) > 5) return false;
    this.wind(i, "panenka", () => this.dink(i, aim));
    return true;
  }
  private dink(i: number, aim: number) {
    const m = this.men[i],
      s = this.sgn(m.side),
      gk = this.men[m.side ? 0 : SIZE],
      d = Math.hypot(s * LX - m.x, m.z);
    const cool = n01((stat(m.card, "composure") + stat(m.card, "finishing")) / 2),
      read = this.rand() < 0.35 + n01(stat(gk.card, "gkReflexes")) * 0.2 - cool * 0.15 + this.dinks[m.side]++ * 0.25,
      t = 0.75 + d * 0.035,
      z = clamp(aim, -1, 1) * 0.4 + (this.rand() - 0.5) * (1.6 - cool),
      y = 1.3 + (this.rand() - 0.3) * (1.5 - cool),
      a = Math.atan2(z - this.ball.z, s * LX - this.ball.x),
      v = Math.hypot(s * LX - this.ball.x, z - this.ball.z) / t;
    this.release(i, Math.cos(a) * v, (y - this.ball.y + 0.5 * G * t * t) / t, Math.sin(a) * v);
    this.shotAt = this.clock;
    this.shots[m.side]++;
    if (y < BAR) this.onTarget[m.side]++;
    this.chipped = true;
    this.late = read ? -1 : 1;
    if (!read && !gk.stun) {
      gk.dive = { z: gk.z + (Math.sign(aim) || 1) * 1.8, y: 0.7 };
      this.jump(gk, 0.2);
    }
    this.beats.push("kick");
    this.swing(m, "panenka");
  }
  /** The leg starts now and the ball goes in a moment; nobody can take it off him in between. */
  private wind(i: number, act: Strike, hit: () => void) {
    this.swing(this.men[i], act);
    this.charge[this.men[i].side] = 0;
    this.safe = 0.2;
    this.wound = { i, left: act === "panenka" ? DINK : WINDUP, hit };
  }
  private swing(m: Man, act: Act) {
    this.how = act;
    if (this.wound) return;
    m.act = act;
    m.kick = SWING[act];
    this.beats.push(act);
  }
  private hit(i: number, power: number, aim: number, gold: boolean, act?: Strike) {
    if (act) this.wind(i, act, () => this.shoot(i, power, aim, gold, act));
    else this.shoot(i, power, aim, gold);
  }
  /** The shot this situation asks for, if it is not a plain one. `cut`: his pace across the pitch as he shaped up. */
  private shape(m: Man, aim: number, cut: number, gold: boolean): Strike | undefined {
    const s = this.sgn(m.side),
      d = Math.hypot(s * LX - m.x, m.z),
      wide = Math.sign(m.z),
      far = aim * wide < -0.3,
      // a right-footer on the left has the ball on his other foot when he runs wide
      wrong = (m.card.foot === "R" ? -1 : 1) * s * wide > 0;
    if (Math.cos(m.dir) * s < -0.4) return d < 8 ? "backheel" : undefined;
    if (d > 14) return gold ? "knuckle" : undefined;
    if (Math.abs(m.z) > 2.5 && far) {
      if (cut * wide < -2 && d > 6) return "curler";
      if (cut * wide > 2 && wrong && m.card.sm > 2 && d < 12) return "rabona";
    }
    // running one way, shooting the other
    if (Math.abs(aim) > 0.35 && cut * aim < 0 && Math.abs(cut) > 2.5) return "trivela";
  }
  /** First time, out of the air. */
  private strike(i: number, act: Air) {
    const m = this.men[i],
      show = act === "bicycle" || act === "scorpion";
    m.armed = 0;
    this.earn(m.side, show ? 0.35 : 0.2);
    this.shoot(
      i,
      0.55,
      this.steered[m.side] && this.aim[m.side] ? this.aim[m.side] : this.gap(m.side) * 0.8,
      false,
      act,
    );
    m.stun = show ? 0.9 : act === "diving" ? 0.8 : act === "header" ? 0.25 : 0; // he has to get up again
  }
  private meet(m: Man) {
    const b = this.ball;
    m.fast = true;
    if (this.inAir()) {
      const at = under(b, m);
      return this.want(m, at.x, at.z);
    }
    // run on to it, not back for it, while it is still on its way
    const g = this.into;
    if (g && Math.hypot(b.x - m.x, b.z - m.z) > 2 && (g.x - b.x) * b.vx + (g.z - b.z) * b.vz > 0)
      return this.want(m, g.x, g.z);
    const k = clamp(Math.hypot(b.x - m.x, b.z - m.z) / 14, 0, 0.7);
    this.want(m, b.x + b.vx * k, b.z + b.vz * k);
  }
  /** How high he can get. */
  private spring = (m: Man) => 0.6 + n01(stat(m.card, "jumping")) * 0.4;
  private jump(m: Man, h = this.spring(m)) {
    if (m.y > 0 || m.land > 0 || m.stun || m.slide > 0) return;
    m.vy = Math.sqrt(2 * G * h);
    m.y = 0.01;
    // a dash does not turn into a long jump
    const k = Math.min(1, 8 / (Math.hypot(m.vx, m.vz) || 1));
    m.vx *= k;
    m.vz *= k;
    m.burst = 0;
    this.beats.push("jump");
  }
  private hop(m: Man, dt: number) {
    m.land = Math.max(0, m.land - dt);
    if (m.y <= 0) return;
    m.vy -= G * dt;
    m.y += m.vy * dt;
    if (m.y > 0) return;
    m.y = m.vy = 0;
    m.land = 0.18;
  }
  /** Jump now and the ball will be there at the top of it. */
  private rising(m: Man) {
    const b = this.ball,
      h = this.spring(m),
      t = Math.sqrt((2 * h) / G),
      y = b.y + b.vy * t - 0.5 * G * t * t;
    return (
      this.inAir() &&
      this.clock - this.shotAt > 1 &&
      y > 1.7 &&
      y < HEAD + h &&
      Math.hypot(b.x + (b.vx - m.vx) * t - m.x, b.z + (b.vz - m.vz) * t - m.z) < 0.9
    );
  }
  private marked = (m: Man) => this.near(m.x, m.z, (1 - m.side) as 0 | 1)[1] < 2.5;
  private lunge(m: Man) {
    if (m.y > 0) return;
    // slide at the ball when it is roughly in front
    const a = Math.atan2(this.ball.z - m.z, this.ball.x - m.x);
    if (Math.hypot(this.ball.z - m.z, this.ball.x - m.x) < 5) m.dir = a;
    m.slide = 0.38;
  }

  private move(m: Man, wx: number, wz: number, dt: number, k = 1) {
    const len = Math.hypot(wx, wz),
      sp = Math.hypot(m.vx, m.vz);
    if (m.burst > 0 && !m.stun) {
      m.vx = Math.cos(m.dir) * 12;
      m.vz = Math.sin(m.dir) * 12;
    } else if (m.stun && !m.y) {
      m.vx *= Math.exp(-dt * 5);
      m.vz *= Math.exp(-dt * 5);
    } else if (!m.y) {
      const go = len > 0.05,
        top = go ? this.pace(m) * k * Math.min(1, len) * (this.men[this.owner] === m ? 0.9 : 1) : 0,
        from = sp > 0.3 ? Math.atan2(m.vz, m.vx) : Math.atan2(wz, wx),
        off = go ? Math.atan2(wz, wx) - from : 0,
        turn = Math.atan2(Math.sin(off), Math.cos(off)),
        // quick feet when slow; at a sprint he runs a curve, and a sharp turn means planting a foot first
        plant = sp > 3 && Math.abs(turn) > 1.7,
        most = (sp < 3 ? 40 : 22 - Math.min(9, sp) * 1.7) * dt,
        to = from + (plant ? 0 : clamp(turn, -most, most)),
        drive = (24 + n01(stat(m.card, "acceleration")) * 14) * Math.max(0.12, 1 - sp / (top * 1.1 || 1)),
        v = plant ? sp - 34 * dt : sp < top ? Math.min(top, sp + drive * dt) : Math.max(top, sp - 22 * dt);
      m.vx = Math.cos(to) * v;
      m.vz = Math.sin(to) * v;
    }
    m.x += m.vx * dt;
    m.z += m.vz * dt;
    m.run += Math.hypot(m.vx, m.vz) * dt;
    this.fence(m);
    if (m.y) return;
    // he looks where he is told at once, his legs follow
    const face =
        len > 0.2 && !m.stun
          ? Math.atan2(wz, wx)
          : sp > 0.6
            ? Math.atan2(m.vz, m.vx)
            : Math.atan2(this.ball.z - m.z, this.ball.x - m.x),
      turn = Math.atan2(Math.sin(face - m.dir), Math.cos(face - m.dir));
    if (m.burst <= 0) m.dir += turn * (1 - Math.exp(-dt * 13));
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
      sk = this.wit(m.side);
    if (this.owner === i) return this.carry(m, i, dt);
    // up for it: always if he is waiting on it with a man on him, now and then if not
    if (!m.y && this.rising(m) && this.marked(m)) if (m.armed || this.rand() < dt * (4 + sk * 8)) this.jump(m);
    if (this.to === i) {
      if (!m.armed && this.inAir() && s * m.x > LX - 11 && this.rand() < dt * (1 + sk * 2)) m.armed = 1;
      return this.meet(m);
    }
    const [chaser] = this.near(b.x + b.vx * 0.3, b.z + b.vz * 0.3, m.side);
    if (m.role > 1 && this.keen[m.side] && (own?.side === m.side || i !== chaser)) {
      const g = this.pickups.find((g) => Math.hypot(g.x - m.x, g.z - m.z) < 7 && this.near(g.x, g.z, m.side)[0] === i);
      if (g) {
        m.fast = true;
        // straight through it: want() eases off on arrival
        return this.want(m, g.x + (g.x - m.x), g.z + (g.z - m.z));
      }
    }
    const wing = m.role === 2 ? -s : s; // which touchline a middle man belongs to
    if (own?.side === m.side || (this.to >= 0 && this.men[this.to].side === m.side)) {
      const drift = Math.sin(this.clock * 0.7 + m.role * 2) * 2.5;
      m.fast = m.role === 4 && s * (m.x - b.x) < 4;
      if (this.press[m.side] && m.role > 1) {
        // called: go, now
        m.fast = true;
        return this.want(m, s * (LX - 3), m.role === 4 ? Math.sign(m.z || 1) * 2 : wing * 8);
      }
      if (m.role === 1) return this.want(m, clamp(b.x - s * 8, -LX + 4, LX - 4), -b.z * 0.35 + drift);
      if (m.role < 4) {
        // ball on his side: he goes ahead of it and wide. Ball on the other: he tucks in behind
        const k = clamp((wing * b.z) / 4, -1, 1);
        return this.want(m, clamp(b.x + s * (2 + 4 * k), -LX + 5, LX - 5), wing * (7.5 + 2 * k) + drift * 0.5);
      }
      return this.want(m, s * Math.min(LX - 4.5, s * b.x + 9), (b.z > 0 ? -2.5 : 2.5) + drift * 1.4);
    }
    if (!own || i === chaser) {
      // go and get it
      if (i === chaser && !(mate && !this.press[m.side] && this.active[m.side] !== i && own)) {
        const lead = own ? 0.12 : 0.3,
          gap = own ? 0.35 * s * sk : 0; // the good ones stay goal-side
        m.fast = Math.hypot(b.x - m.x, b.z - m.z) > 4.5 - sk * 3.5;
        if (!own && this.inAir()) return this.meet(m);
        this.want(m, b.x + b.vx * lead - gap * 2, b.z + b.vz * lead);
        if (own?.role && sk > 0.45 && !m.stun && Math.hypot(b.x - m.x, b.z - m.z) < 1.9 && this.rand() < dt * 0.12)
          this.lunge(m);
        return;
      }
    }
    // called over: only the nearest other man, the rest hold their shape
    if (mate && this.press[m.side] && own && this.near(b.x, b.z, m.side, this.active[m.side])[0] === i) {
      m.fast = true;
      return this.want(m, b.x, b.z);
    }
    // stay between your man and your goal
    const foe = this.men[(m.side ? 0 : SIZE) + [0, 4, 3, 2, 1][m.role]],
      gx = -s * LX,
      tight = m.role === 1 ? 0.3 : 0.15;
    m.fast = s * (m.x - b.x) > 1;
    this.want(m, foe.x + (gx - foe.x) * tight, foe.z * (1 - tight));
  }
  private want(m: Man, x: number, z: number) {
    const dx = x - m.x,
      dz = z - m.z,
      d = Math.hypot(dx, dz);
    const k = d < 0.3 ? 0 : Math.min(1, d / 1.8) / d;
    m.wx = dx * k;
    m.wz = dz * k;
  }
  /** An AI man with the ball: shoot, pass or run. */
  private carry(m: Man, i: number, dt: number) {
    const s = this.sgn(m.side),
      sk = this.wit(m.side),
      gx = s * LX,
      d = Math.hypot(gx - m.x, m.z);
    let ax = (gx - m.x) / d,
      az = -m.z / d,
      press = 9;
    for (const o of this.men) {
      if (o.side === m.side || !o.role) continue;
      if (o.slide > 0 && Math.hypot(o.x - m.x, o.z - m.z) < 2.2 && this.rand() < dt * sk * 5) this.jump(m);
      const dx = m.x - o.x,
        dz = m.z - o.z,
        e = Math.hypot(dx, dz) || 0.01;
      press = Math.min(press, e);
      if (e < 3.5 && -s * dx > -1) {
        az += ((dz || 0.1) / e) * (3.5 - e) * 0.7;
        ax += (dx / e) * (3.5 - e) * 0.15;
      }
    }
    if (m.trick === "roulette") return;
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
    ) {
      const aim = this.gap(m.side) * 0.85,
        bold = this.rand() < 0.3 + sk * 0.6;
      if (bold && m.card.sm > 3 && d < 8 && this.rand() < 0.08 && this.panenka(i, aim)) return;
      return this.hit(i, 0.35 + this.rand() * 0.4, aim, false, bold ? this.shape(m, aim, m.vz, false) : undefined);
    }
    if (d > 14 && d < 18 && press > 3 && this.rand() < n01(stat(m.card, "longShots")) * (0.02 + sk * 0.06))
      return this.hit(i, 0.7, this.gap(m.side) * 0.85, false, "knuckle");
    if (press < 1.9 && m.cool <= 0 && this.rand() < 0.05 + sk * 0.13 + (m.card.sm - 3) * 0.03) {
      const go = this.rand(),
        side = this.rand() < 0.5 ? 1 : -1;
      if (m.card.sm > 3 && go < 0.25 && this.rainbow(m, i)) return;
      if (go < 0.6) return this.dash(m, i, m.wx, m.wz);
      if (go < 0.82) return this.dash(m, i, m.wx * 0.5 - m.wz * side, m.wz * 0.5 + m.wx * side);
      return this.dash(m, i, -m.vx || -m.wx, -m.vz || -m.wz);
    }
    // out wide near the end: swing it in
    if (Math.abs(m.z) > 5.5 && s * m.x > LX - 9 && this.rand() < 0.15 + sk * 0.25) return this.pass(i, 0, -m.z, "lob");
    if (press < 1.3 + sk * 0.9 && this.rand() < 0.25 + sk * 0.3) this.pass(i, s * 0.5, 0);
  }

  /** Who a ball played that way is for. */
  private target(i: number, dx: number, dz: number, kind: Ball) {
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
      if (j === i || o.side !== m.side || o.stun > 0.3 || (!o.role && this.fed === m.side)) return;
      const x = o.x + o.vx * 0.4 - m.x,
        z = o.z + o.vz * 0.4 - m.z,
        d = Math.hypot(x, z) || 1,
        cos = (x * dx + z * dz) / d / n;
      let v =
        cos * (l > 0.2 ? 3 : 1.4) -
        Math.abs(d - (kind === "feet" ? 8 : 12)) * 0.06 +
        (s * x) / (kind === "through" ? 9 : 30) -
        (o.role ? 0 : 1.6);
      // somebody standing in the way
      if (kind !== "lob")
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
    return best;
  }
  pass(i: number, dx: number, dz: number, kind: Ball = "feet") {
    const m = this.men[i],
      s = this.sgn(m.side),
      best = this.target(i, dx, dz, kind);
    if (best < 0) return;
    const o = this.men[best],
      q = n01(stat(m.card, !m.role ? "gkKicking" : kind === "lob" ? "crossing" : "shortPassing")),
      d0 = Math.hypot(o.x - m.x, o.z - m.z),
      off = (1 - q) * 0.09 * (this.rand() - 0.5) * 2;
    if (kind === "lob") {
      // hangs, then drops at chest height in front of him; near goal far enough in front to have to attack it
      const t = 0.62 + d0 * 0.035,
        tx = clamp(o.x + o.vx * t * 0.6 + s * (s * o.x > LX - 13 ? 1.6 : 0.6), -LX + 1.5, LX - 1.5),
        tz = clamp(o.z + o.vz * t * 0.6, -LZ + 1, LZ - 1),
        a = Math.atan2(tz - m.z, tx - m.x) + off,
        v = Math.hypot(tx - m.x, tz - m.z) / t;
      this.release(i, Math.cos(a) * v, (1.15 - this.ball.y + 0.5 * G * t * t) / t, Math.sin(a) * v);
    } else {
      const ahead = kind === "through" ? 3.5 + d0 * 0.15 : 0,
        x = clamp(o.x + s * ahead, -LX + 2, LX - 2),
        z = o.z * (ahead ? 0.85 : 1),
        d = Math.hypot(x - m.x, z - m.z),
        v = clamp(7 + d * 0.85, 9.5, 20),
        t = d / v,
        a = Math.atan2(z + (ahead ? 0 : o.vz * t) - m.z, x + (ahead ? 0 : o.vx * t) - m.x) + off;
      this.release(i, Math.cos(a) * v, d > 13 ? 4.2 : 0.4, Math.sin(a) * v);
      if (ahead) this.into = { x, z };
    }
    this.to = best;
    if (!o.role) {
      this.fed = m.side;
      this.form[m.side] += 0.2; // playing for time only brings them on
    }
    this.beats.push("pass");
  }
  /** `aim` -1 … 1 across the goal. */
  shoot(i: number, power: number, aim: number, gold = false, act?: Act) {
    const m = this.men[i],
      s = this.sgn(m.side),
      gx = s * LX,
      half = this.goalHalf(m.side),
      d = Math.max(1.5, Math.hypot(gx - m.x, m.z)),
      hit = act && act in STRIKES ? STRIKES[act as keyof typeof STRIKES] : undefined,
      air = act && !hit,
      dir = m.dir,
      // cutting in on to the other foot
      weak = act === "curler" && (m.card.foot === "R" ? 1 : -1) * s * m.z > 0 ? 1 + (5 - m.card.wf) * 0.12 : 1,
      fin = n01(
        stat(
          m.card,
          act === "header" || act === "diving"
            ? "headingAccuracy"
            : act
              ? (hit?.stat ?? "volleys")
              : d > 10
                ? "longShots"
                : "finishing",
        ),
      ),
      [, press] = this.near(m.x, m.z, (1 - m.side) as 0 | 1),
      rocket = this.on(m.side, "rocket"),
      lit = rocket || this.fire[m.side] > 0,
      wild =
        (0.3 +
          (1 - fin) * 0.75 +
          (press < 1.5 ? 0.35 : 0) +
          Math.max(0, Math.hypot(m.vx, m.vz) - 6) * 0.2 + // snatched at on the run
          d * 0.028 +
          this.soft(m.side) * 1.3 +
          Math.max(0, power - GOLD[1]) * 3) *
          (lit ? 0.35 : gold ? 0.4 : act === "diving" ? 1.3 : air ? 2 : 1) *
          (hit?.wild ?? 1) *
          weak +
        Math.max(0, d - 10) * 0.12,
      gauss = () => this.rand() + this.rand() + this.rand() - 1.5,
      tz = clamp(aim, -1, 1) * (half - 0.4) + gauss() * wild,
      ty = Math.max(0.15, 0.25 + power * 1.45 + gauss() * wild * 0.7),
      v =
        (11.5 + power * 10 + n01(stat(m.card, "shotPower")) * 5) *
        (lit ? 1.28 : gold ? 1.12 : act === "header" ? 0.85 : act === "scorpion" ? 0.9 : air ? 1.1 : 1) *
        (hit?.v ?? 1),
      // from the ball, not the man: half a metre at his feet is enough to turn a goal into a post
      t = Math.max(1, Math.hypot(gx - this.ball.x, tz - this.ball.z)) / v,
      spin = (hit?.bend ?? 0) * Math.sign(aim) * s * (0.7 + fin * 0.3);
    let a = Math.atan2(tz - this.ball.z, gx - this.ball.x);
    // start it wide enough that the bend brings it to where he meant
    if (spin) for (let n = 0; n < 4; n++) a += ((tz - lands(this.ball, gx, a, v, spin)) / v / t) * s;
    // from right under the bar there is no time to lift it: not up into the clouds
    this.release(i, Math.cos(a) * v, Math.min(9, (ty - this.ball.y + 0.5 * G * t * t) / t), Math.sin(a) * v);
    this.ball.spin = spin;
    this.wobble = act === "knuckle" ? t : 0;
    this.shotAt = this.clock;
    this.shots[m.side]++;
    if (Math.abs(tz) < half && ty < BAR) this.onTarget[m.side]++;
    this.how = lit ? "star" : gold ? "gold" : undefined;
    this.hot = lit;
    // now and then he guesses right, so no spot on the pitch is a sure goal
    this.late = this.rand() * 0.38 - (lit ? 0.06 : gold ? 0.1 : 0.16);
    // the same kind of shot again and again, and the keeper is waiting for it
    const kind = this.hot ? "star" : (act ?? this.how),
      hab = this.habit[m.side];
    hab.n = kind === hab.how ? hab.n + (act ? 2 : 1) : 0; // the fancy ones are remembered
    hab.how = kind;
    this.late -= Math.min(WISE_MAX, hab.n * WISE);
    this.form[m.side] += Math.min(4, hab.n) * SAME; // and so are his team-mates
    // one shot spends it
    if (rocket) delete this.powers[m.side].rocket;
    else if (lit) this.fire[m.side] = 0;
    this.beats.push("kick");
    if (act) this.swing(m, act);
    // over his own back, or with his heel: he never turned round
    if (act === "scorpion" || act === "backheel") m.dir = dir;
    if (gold) {
      this.earn(m.side, 0.1);
      this.beats.push("gold");
    }
  }
  private release(i: number, vx: number, vy: number, vz: number) {
    const m = this.men[i];
    if (!this.wound) {
      m.kick = 0.3;
      m.act = undefined;
    }
    this.how = undefined;
    this.into = undefined;
    this.chipped = false;
    this.ball.spin = this.wobble = 0;
    this.charge[m.side] = 0;
    this.aim[m.side] = 0;
    m.dir = Math.atan2(vz, vx);
    Object.assign(this.ball, { vx, vy, vz });
    this.owner = -1;
    this.to = -1;
    this.lock = 0.35;
    this.hot = false;
    this.mate = -1;
    this.last = i;
    if (m.role) this.lastOf[m.side] = i;
    this.rolled.clear();
  }
  private take(i: number) {
    if (this.owner !== i) this.beats.push("touch");
    if (this.to === i && this.last !== i) this.earn(this.men[i].side, 0.05, 0);
    this.hot = false;
    this.ball.spin = this.wobble = 0;
    this.men[i].armed = 0;
    if (this.men[i].side !== this.fed) this.fed = -1;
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
      own = this.men[this.owner],
      half = this.goalHalf((1 - m.side) as 0 | 1),
      guess = this.guess[m.side];
    m.fast = false;
    if (this.owner === i) {
      m.dive = undefined;
      m.hy += (1.1 - m.hy) * 0.2;
      m.hz += (m.z - m.hz) * 0.2;
      m.think -= dt;
      this.move(m, 0, 0, dt);
      if (st?.pass || st?.through || st?.lob || m.think <= 0)
        this.pass(
          i,
          st && Math.hypot(st.x, st.z) > 0.3 ? st.x : s,
          st?.z ?? 0,
          st?.lob ? "lob" : st?.through ? "through" : "feet",
        );
      return;
    }
    // a chip leaves him stranded unless he read it
    const inbound = !own && (this.chipped ? this.late < 0 : -s * b.vx > 7),
      eta = (m.x - b.x) / b.vx;
    if (inbound && eta > 0 && eta < 1.1) {
      const wait =
        0.17 +
        this.late +
        (1 - n01(stat(m.card, "gkReflexes"))) * 0.2 -
        (st ? 0.05 : this.wit(m.side) * READS) +
        this.soft(m.side) * 0.09 +
        (this.hot ? 0.12 : 0) -
        (this.how && this.how !== "star" && this.how !== "gold" && !(this.how in STRIKES) ? 0.08 : 0); // he saw the cross coming
      if (!m.dive && (guess !== undefined || this.clock - this.shotAt > Math.max(BLINK, wait))) {
        const y = b.y + b.vy * eta - 0.5 * G * eta * eta,
          // he allows for some of the bend, the good ones for most of it
          read = 0.3 + n01(stat(m.card, "gkReflexes")) * 0.5,
          z = b.z + b.vz * eta - ((b.spin * Math.sign(b.vx) * eta * eta) / 2) * read;
        // a penalty: right side and he goes for the ball, wrong side and he is gone
        if (guess !== undefined)
          m.dive = guess === third(z) ? { z, y: clamp(y, 0.2, BAR) } : { z: guess * 1.8, y: 0.8 };
        else if (Math.abs(z) < half + 0.9) {
          m.dive = { z, y: clamp(y, 0.2, BAR) };
          this.jump(m, 0.1 + m.dive.y * 0.2);
        }
      }
    } else if (own || !this.chipped || this.clock - this.shotAt > 1.3) if (!inbound || eta < -0.6) m.dive = undefined;
    if (m.dive) {
      const dz = m.dive.z - m.hz,
        dy = m.dive.y - m.hy,
        d = Math.hypot(dz, dy) || 1,
        v =
          (4.6 + n01(stat(m.card, "gkDiving")) * 2.6) *
          (this.late < 0 ? 1.4 : 1) *
          (st ? 1.1 : 1 + this.wit(m.side) * QUICK) *
          (this.frozen(m.side) ? 0.55 : 1) *
          dt,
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
      loose =
        guess === undefined && !own && Math.hypot(b.vx, b.vz) < 9 && dist < 5 && dist < foe && Math.abs(line - b.x) < 5;
    m.fast = loose;
    if (loose) this.want(m, b.x, b.z);
    else this.want(m, line + s * threat * 2.2, clamp(b.z * 0.3, -half * 0.8, half * 0.8));
    this.move(m, m.wx, m.wz, dt);
    m.hz = m.z;
    m.hy = 1;
  }

  private reach = (m: Man) => (m.role && this.on(m.side, "giant") ? 1.5 : 1);
  /** Whoever is highest gets his head to it; a man waiting on a dropping one hits it first time. */
  private aerial() {
    const b = this.ball;
    let best = -1,
      top = -1,
      act: Air | undefined;
    this.men.forEach((m, i) => {
      const up = m.y > 0.15 && b.y > 1.3,
        big = this.on(m.side, "giant");
      if (!m.role || m.stun || m.slide > 0 || !(m.armed || up) || (i === this.last && this.lock > 0)) return;
      const hit = hitOf(b, m, this.near(m.x, m.z, (1 - m.side) as 0 | 1)[1] < MARK, big);
      if (!hit) return;
      const v = m.y + n01(stat(m.card, "jumping")) * 0.3 + (big ? 0.4 : 0) + this.rand() * 0.2;
      if (v > top) {
        top = v;
        best = i;
        act = hit;
      }
    });
    const m = this.men[best];
    if (!m || !act) return false;
    const s = this.sgn(m.side);
    if (m.armed || s * m.x > LX - 12) this.strike(best, act);
    else {
      // too far out to score: nod it to a mate
      if (this.target(best, s, 0, "feet") < 0) return false;
      this.pass(best, s, 0);
      m.act = "header";
      m.kick = 0.4;
      this.beats.push("header");
    }
    return true;
  }
  private duels(dt: number) {
    const b = this.ball,
      own = this.men[this.owner];
    if (!own && this.aerial()) return;
    for (const [i, m] of this.men.entries()) {
      if (m.stun || i === this.owner) continue;
      const d = Math.hypot(b.x - m.x, b.z - m.z);
      if (own) {
        if (own.side === m.side || !own.role) continue;
        if (m.slide > 0 && !this.wound && d < 1.05 * this.reach(m) && !this.on(own.side, "giant")) {
          if (own.y > 0.2) {
            // hopped it, and the slider is left on the floor
            m.slide = 0.01;
            this.earn(own.side, 0.2);
            this.beats.push("skill");
            continue;
          }
          own.stun = 0.75;
          m.slide = 0.12;
          this.owner = -1;
          this.last = i;
          this.lock = 0;
          Object.assign(b, { spin: 0, vx: Math.cos(m.dir) * 7, vz: Math.sin(m.dir) * 7, vy: 1.5 });
          this.earn(m.side, 0.06);
          this.beats.push("tackle");
          return;
        }
        if (m.slide > 0 || d > (this.steered[m.side] ? 1.1 : 0.85) * this.reach(m) || this.safe > 0) continue;
        const win = n01(stat(m.card, m.role ? "standingTackle" : "gkReflexes")),
          keep = n01((stat(own.card, "dribbling") + stat(own.card, "ballControl")) / 2);
        if (
          this.rand() <
          dt *
            (0.45 + win * 1.3) *
            (1.5 - keep) *
            this.weight(m, own) *
            (this.steered[m.side] ? 2.4 : (0.55 + this.wit(m.side) * 0.9) * (1 - this.soft(m.side) * 0.5))
        ) {
          return this.rob(i, own, 0.4);
        }
        continue;
      }
      if (i === this.last && this.lock > 0) continue;
      if (b.y > 1.3 + m.y || b.y < m.y - 0.1 || (!m.role && m.dive) || (m.armed && b.y > 0.4)) continue;
      const v = Math.hypot(b.vx, b.vz),
        mine = this.to === i;
      if (d > (mine ? 0.95 : 0.7) * this.reach(m)) continue;
      if (v > 13 && !mine) {
        // a shot or a hard pass through a crowd: sometimes it hits you
        if (this.rolled.has(i)) continue;
        this.rolled.add(i);
        if (m.side === this.men[this.last]?.side || this.rand() > 0.4) continue;
        b.spin = this.wobble = 0;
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
      b.y += ((own.role ? BALL + own.y * 0.8 : 1) - b.y) * k;
      b.vx = (b.x - px) / dt;
      b.vz = (b.z - pz) / dt;
      b.vy = 0;
      return;
    }
    const px = b.x;
    if (this.wobble > 0) {
      // one full sway, so it ends up where it was going
      this.wobble -= dt;
      b.spin = this.wobble > 0 && this.wobble < WOBBLE ? 38 * Math.cos((this.wobble / WOBBLE) * Math.PI * 2) : 0;
    }
    if (b.spin) [b.vx, b.vz, b.spin] = bent(b.vx, b.vz, b.spin, dt);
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
      const half = this.goalHalf(b.x > 0 ? 0 : 1);
      b.z = clamp(b.z, -half + 0.2, half - 0.2);
      return;
    }
    for (const g of [this.men[0], this.men[SIZE]]) {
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
        b.spin = this.wobble = 0;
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
      b.vz *= -0.55;
    }
    if (Math.abs(b.x) > LX - BALL && Math.sign(b.vx) === Math.sign(b.x)) {
      const edge = Math.max(Math.abs(b.z) - this.goalHalf(b.x > 0 ? 0 : 1), b.y - BAR);
      if (edge < -0.08) {
        if (Math.abs(b.x) > LX) this.goal(b.x > 0 ? 0 : 1);
        return;
      }
      if (edge < 0.14) this.beats.push("post");
      b.spin = this.wobble = 0;
      b.x = Math.sign(b.x) * (LX - BALL);
      b.vx *= -0.4; // soft boards: a miss stays near enough to fight for
      this.to = -1;
    }
  }
  private goal(side: 0 | 1) {
    this.scorer = this.men[this.last].side === side && this.men[this.last].role ? this.last : this.lastOf[side];
    this.score[side]++;
    this.earn(side, 0.15, 0);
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
  /** `pens`: how the shoot-out went. A level match without one leans to the stronger XI. */
  result(strength: [number, number], pens?: [number, number]): MatchResult {
    const base = { score: this.score, goals: this.goals, strength, shots: this.shots, onTarget: this.onTarget };
    if (this.score[0] !== this.score[1]) return { ...base, winner: this.score[0] > this.score[1] ? 0 : 1 };
    if (pens) return { ...base, winner: pens[0] > pens[1] ? 0 : 1, pens };
    const winner = this.rand() < 1 / (1 + Math.exp(-(strength[0] - strength[1]) * 0.15)) ? 0 : 1;
    return { ...base, winner, pens: winner ? [3, 4] : [4, 3] };
  }
}

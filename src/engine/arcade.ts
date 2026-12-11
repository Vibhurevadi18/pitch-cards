/* Arcade match: a real-time, top-down 11v11 you actually play. Pure simulation, stepped at a
   fixed dt with the human's input; rendering lives in ui/ArcadeMatch.tsx.
   Pitch is 105 × 68 metres. Team 0 (you) attacks to the right (+x).
   Card attributes drive everything: pace, acceleration, shot power and accuracy, passing,
   tackling, dribbling and goalkeeping. */
import type { Card } from "./catalog";
import { FORMATIONS, chemistry, fit, type Slot } from "./squad";

export const W = 105, H = 68, GOAL_HALF = 3.66, MATCH_SECONDS = 180;
const GOAL_Y0 = H / 2 - GOAL_HALF, GOAL_Y1 = H / 2 + GOAL_HALF;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const len = (x: number, y: number) => Math.hypot(x, y);

export interface Input { mx: number; my: number; sprint: boolean; pass: boolean; shoot: boolean; through: boolean; switch: boolean }
export const NO_INPUT: Input = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, through: false, switch: false };

export interface P {
  t: 0 | 1; card: Card; slot: Slot; gk: boolean; x: number; y: number; vx: number; vy: number; fx: number; fy: number;
  bx: number; by: number; stun: number; cd: number; num: number;
  spd: number; acc: number; shot: number; fin: number; pas: number; tck: number; dri: number; gkr: number;
}
export interface Ball { x: number; y: number; vx: number; vy: number; owner: number | null; last: 0 | 1; noTouch: number; noTouchFor: number; shot: number; shotTeam: 0 | 1 | null; target: number | null; saveTried: number }
export interface GoalEv { min: number; t: 0 | 1; scorer: Card; assist?: Card }
export interface ArcadeState {
  ps: P[]; ball: Ball; time: number; score: [number, number]; goals: GoalEv[];
  freeze: number; banner: { text: string; sub?: string; t: 0 | 1 | null; until: number } | null;
  half: 1 | 2; over: boolean; controlled: number; skill: number; lastPasser: [number | null, number | null];
  ai: { think: number[]; tackleCd: number[] }; stats: { shots: [number, number]; onTarget: [number, number]; poss: [number, number] }; kickoffTeam: 0 | 1;
}

export interface ArcadeTeam { name: string; formation: string; team: Record<string, Card>; boost?: Record<string, number> }

function statsOf(c: Card, bonus: number) {
  const a = c.attrs; const b = (v: number) => clamp(v + bonus, 1, 99);
  return {
    spd: 5.4 + (b(a.sprintSpeed) - 40) / 59 * 3.6,          // 5.4–9 m/s
    acc: 9 + (b(a.acceleration) - 40) / 59 * 9,
    shot: 17 + (b(a.shotPower) - 40) / 59 * 13,              // ball speed
    fin: b(c.positions[0] === "GK" ? 30 : a.finishing),
    pas: b(a.shortPassing * 0.6 + a.vision * 0.4),
    tck: b(a.standingTackle * 0.5 + a.defensiveAwareness * 0.5),
    dri: b(a.dribbling * 0.6 + a.ballControl * 0.4),
    gkr: b((a.gkDiving + a.gkReflexes + a.gkPositioning + a.gkHandling) / 4),
  };
}

function baseSpot(t: 0 | 1, s: Slot): [number, number] {
  const x = s.pos === "GK" ? 3 : 6 + ((92 - s.y) / 81) * 42;
  const y = (s.x / 100) * H;
  return t === 0 ? [x, y] : [W - x, H - y];
}

export function newArcade(home: ArcadeTeam, away: ArcadeTeam, skill: number): ArcadeState {
  const ps: P[] = [];
  ([home, away] as const).forEach((tm, t) => {
    const slots = FORMATIONS[tm.formation]; const cards = slots.map((s) => tm.team[s.id]);
    const chem = chemistry(slots, cards).total;
    slots.forEach((s, i) => {
      const c = cards[i]; if (!c) return;
      const bonus = (chem / 33) * 4 + (tm.boost?.[s.id] ?? 0) + (fit(c, s.pos) === "off" ? -8 : 0);
      const [bx, by] = baseSpot(t as 0 | 1, s);
      ps.push({ t: t as 0 | 1, card: c, slot: s, gk: s.pos === "GK", x: bx, y: by, vx: 0, vy: 0, fx: t === 0 ? 1 : -1, fy: 0, bx, by, stun: 0, cd: 0, num: s.pos === "GK" ? 1 : 2 + i, ...statsOf(c, bonus) });
    });
  });
  const st: ArcadeState = {
    ps, ball: { x: W / 2, y: H / 2, vx: 0, vy: 0, owner: null, last: 0, noTouch: 0, noTouchFor: -1, shot: 0, shotTeam: null, target: null, saveTried: -1 }, time: 0, score: [0, 0], goals: [],
    freeze: 1.2, banner: { text: "KICK OFF", t: null, until: 1.2 }, half: 1, over: false, controlled: 0, skill, lastPasser: [null, null],
    ai: { think: ps.map(() => 0), tackleCd: ps.map(() => 0) }, stats: { shots: [0, 0], onTarget: [0, 0], poss: [0, 0] }, kickoffTeam: 0,
  };
  kickoff(st, 0);
  return st;
}

function kickoff(st: ArcadeState, t: 0 | 1) {
  for (const p of st.ps) { p.x = p.bx; p.y = p.by; p.vx = p.vy = 0; p.stun = 0; p.fx = p.t === 0 ? 1 : -1; p.fy = 0; }
  // the kicking team's most advanced player takes it
  const taker = st.ps.map((p, i) => ({ p, i })).filter(({ p }) => p.t === t && !p.gk).sort((a, b) => Math.abs(a.p.x - W / 2) - Math.abs(b.p.x - W / 2))[0];
  taker.p.x = W / 2 - (t === 0 ? 0.8 : -0.8); taker.p.y = H / 2;
  Object.assign(st.ball, { x: W / 2, y: H / 2, vx: 0, vy: 0, owner: taker.i, last: t, shotTeam: null, target: null });
  st.kickoffTeam = t;
}

const goalX = (t: 0 | 1) => (t === 0 ? W : 0);            // the goal team t attacks
const dirOf = (t: 0 | 1) => (t === 0 ? 1 : -1);
export const minuteOf = (st: ArcadeState) => Math.min(90, Math.floor((st.time / MATCH_SECONDS) * 90));

function nearest(st: ArcadeState, t: 0 | 1 | null, x: number, y: number, skip = -1, noGk = false) {
  let best = -1, bd = Infinity;
  st.ps.forEach((p, i) => { if (i === skip || (t !== null && p.t !== t) || (noGk && p.gk)) return; const d = len(p.x - x, p.y - y); if (d < bd) { bd = d; best = i; } });
  return { i: best, d: bd };
}

function kick(st: ArcadeState, from: number, tx: number, ty: number, speed: number, noise: number, rand: () => number, kind: "pass" | "shot", target: number | null = null) {
  const p = st.ps[from]; const b = st.ball;
  let ang = Math.atan2(ty - b.y, tx - b.x) + (rand() - 0.5) * 2 * noise;
  b.vx = Math.cos(ang) * speed; b.vy = Math.sin(ang) * speed; b.owner = null; b.last = p.t; b.noTouch = 0.22; b.noTouchFor = from;
  b.target = target; b.shotTeam = kind === "shot" ? p.t : null; b.shot = kind === "shot" ? b.shot + 1 : b.shot;
  if (kind === "pass") st.lastPasser[p.t] = from;
  if (kind === "shot") { st.stats.shots[p.t]++; }
  p.cd = 0.3;
}

/** Best pass for player i: prefers the given direction, open and forward teammates. */
function choosePass(st: ArcadeState, i: number, dx: number, dy: number, through: boolean) {
  const p = st.ps[i]; const dl = len(dx, dy);
  let best = -1, bs = -Infinity;
  st.ps.forEach((q, j) => {
    if (j === i || q.t !== p.t) return;
    const ox = q.x - p.x, oy = q.y - p.y, d = len(ox, oy); if (d < 4 || d > 45) return;
    const cos = dl > 0.2 ? (ox * dx + oy * dy) / (d * dl) : (ox * dirOf(p.t)) / d * 0.6;
    if (dl > 0.2 && cos < 0.35) return;
    const open = nearest(st, (1 - p.t) as 0 | 1, q.x, q.y).d;
    const fwd = (q.x - p.x) * dirOf(p.t);
    const s = cos * 3 + Math.min(open, 8) * 0.35 + fwd * (through ? 0.08 : 0.03) - d * 0.03 - (q.gk ? 3 : 0);
    if (s > bs) { bs = s; best = j; }
  });
  return best;
}

function doPass(st: ArcadeState, i: number, dx: number, dy: number, through: boolean, rand: () => number) {
  const j = choosePass(st, i, dx, dy, through); if (j < 0) return false;
  const p = st.ps[i], q = st.ps[j];
  const lead = through ? 9 : 0.45;
  const tx = q.x + (through ? dirOf(q.t) * lead : q.vx * lead), ty = q.y + (through ? 0 : q.vy * lead);
  const d = len(tx - p.x, ty - p.y);
  kick(st, i, tx, ty, clamp(9 + d * 0.5, 11, 24), (1 - p.pas / 100) * 0.13, rand, "pass", j);
  return true;
}

function doShot(st: ArcadeState, i: number, aimY: number, rand: () => number) {
  const p = st.ps[i]; const gx = goalX(p.t);
  const dist = len(gx - p.x, H / 2 - p.y);
  const ty = aimY === 0 ? (rand() < 0.5 ? GOAL_Y0 + 0.9 : GOAL_Y1 - 0.9) : aimY < 0 ? GOAL_Y0 + 0.7 : GOAL_Y1 - 0.7;
  const noise = (1 - p.fin / 100) * 0.16 + dist / 900;
  kick(st, i, gx, ty, p.shot * (dist > 28 ? 1.05 : 1), noise, rand, "shot");
}

function tryTackle(st: ArcadeState, i: number, rand: () => number) {
  const b = st.ball; if (b.owner === null) return;
  const d = st.ps[i], o = st.ps[b.owner];
  if (o.t === d.t || len(o.x - d.x, o.y - d.y) > 1.9) return;
  const p = clamp(0.5 + (d.tck - o.dri) / 55, 0.18, 0.88);
  if (rand() < p) {
    const loser = b.owner;
    b.owner = null; b.last = d.t; b.vx = (d.fx * 3 + (rand() - 0.5) * 3); b.vy = (d.fy * 3 + (rand() - 0.5) * 3); b.noTouch = 0.15; b.noTouchFor = loser;
    o.stun = 0.55;
  } else d.stun = 0.75;
  d.cd = 0.4;
}

function moveTo(p: P, tx: number, ty: number, speedMul: number, dt: number, arrive = 2) {
  const dx = tx - p.x, dy = ty - p.y, d = len(dx, dy);
  const want = d < 0.3 ? 0 : p.spd * speedMul * Math.min(1, d / arrive);
  const vx = d > 0 ? (dx / d) * want : 0, vy = d > 0 ? (dy / d) * want : 0;
  steer(p, vx, vy, dt);
}
function steer(p: P, vx: number, vy: number, dt: number) {
  const a = p.acc * dt;
  const dvx = vx - p.vx, dvy = vy - p.vy, dv = len(dvx, dvy);
  if (dv <= a) { p.vx = vx; p.vy = vy; } else { p.vx += (dvx / dv) * a; p.vy += (dvy / dv) * a; }
  const s = len(p.vx, p.vy); if (s > 0.4) { p.fx = p.vx / s; p.fy = p.vy / s; }
}

/** Where an off-ball player should be: formation spot, shifted with the ball. */
function shapeSpot(st: ArcadeState, p: P): [number, number] {
  const b = st.ball; const own = b.owner !== null ? st.ps[b.owner].t : b.last; const attacking = own === p.t;
  const dir = dirOf(p.t);
  if (p.gk) {
    const gx = p.t === 0 ? 1.5 : W - 1.5; const by = clamp(H / 2 + (b.y - H / 2) * 0.12, GOAL_Y0 + 0.5, GOAL_Y1 - 0.5);
    const close = len(b.x - gx, b.y - H / 2) < 16;
    return close ? [gx + dir * Math.min(5, len(b.x - gx, b.y - H / 2) * 0.25), clamp(H / 2 + (b.y - H / 2) * 0.35, GOAL_Y0 - 1, GOAL_Y1 + 1)] : [gx + dir * 1, by];
  }
  const ballAdv = (b.x - W / 2) * dir;               // how far up the pitch the ball is, for this team
  const shift = ballAdv * 0.55 + (attacking ? 9 : -6);
  let x = p.bx + dir * shift; let y = p.by + (b.y - H / 2) * (attacking ? 0.15 : 0.3);
  if (attacking && p.slot.pos !== "CB") y = p.by + (p.by - H / 2) * 0.15 + (b.y - H / 2) * 0.12;   // stretch wide in possession
  x = clamp(x, 3, W - 3); y = clamp(y, 2, H - 2);
  // defenders don't go past the ball line much; attackers stay onside-ish
  return [x, y];
}

export function step(st: ArcadeState, inp: Input, dt: number, rand: () => number = Math.random): ArcadeState {
  if (st.over) return st;
  const b = st.ball;
  if (st.banner && st.time >= st.banner.until && st.freeze <= 0) st.banner = null;
  if (st.freeze > 0) { st.freeze -= dt; if (st.freeze <= 0 && st.banner?.text === "GOAL!") { st.banner = null; } return st; }
  st.time += dt;
  if (st.half === 1 && st.time >= MATCH_SECONDS / 2) { st.half = 2; st.freeze = 2; st.banner = { text: "HALF TIME", sub: `${st.score[0]} – ${st.score[1]}`, t: null, until: st.time + 2 }; kickoff(st, 1); return st; }
  if (st.time >= MATCH_SECONDS) { st.over = true; st.banner = { text: "FULL TIME", sub: `${st.score[0]} – ${st.score[1]}`, t: null, until: st.time + 99 }; return st; }

  // who do you control: the ball carrier if it's yours, otherwise the closest player (with stickiness)
  const ownerTeam = b.owner !== null ? st.ps[b.owner].t : null;
  if (ownerTeam === 0) st.controlled = b.owner!;
  else {
    const n = nearest(st, 0, b.x, b.y, -1, true); const cur = st.ps[st.controlled];
    const curD = cur && !cur.gk && cur.t === 0 ? len(cur.x - b.x, cur.y - b.y) : Infinity;
    if (inp.switch || n.d < curD - 4 || (b.target !== null && st.ps[b.target].t === 0 && b.target !== st.controlled)) st.controlled = b.target !== null && st.ps[b.target].t === 0 ? b.target : n.i;
  }
  if (ownerTeam === 0) st.stats.poss[0] += dt; else if (ownerTeam === 1) st.stats.poss[1] += dt;

  const sk = st.skill;                     // 0..1 AI quality
  st.ps.forEach((p, i) => {
    p.stun = Math.max(0, p.stun - dt); p.cd = Math.max(0, p.cd - dt);
    st.ai.tackleCd[i] = Math.max(0, st.ai.tackleCd[i] - dt);
    if (p.stun > 0) { steer(p, p.vx * 0.85, p.vy * 0.85, dt); return; }
    const hasBall = b.owner === i;
    const ctrl = i === st.controlled && p.t === 0;

    if (ctrl) {
      const ml = len(inp.mx, inp.my);
      const mul = (inp.sprint ? 1 : 0.78) * (hasBall ? 0.9 : 1);
      steer(p, ml > 0 ? (inp.mx / ml) * p.spd * mul : 0, ml > 0 ? (inp.my / ml) * p.spd * mul : 0, dt);
      if (hasBall && p.cd <= 0) {
        if (inp.shoot) doShot(st, i, inp.my, rand);
        else if (inp.pass || inp.through) doPass(st, i, ml > 0 ? inp.mx : p.fx, ml > 0 ? inp.my : p.fy, inp.through, rand);
      } else if (!hasBall && inp.shoot && p.cd <= 0) tryTackle(st, i, rand);
      return;
    }

    if (hasBall) { aiCarrier(st, i, dt, rand); return; }
    // receiving a pass
    if (b.target === i && b.owner === null) { moveTo(p, b.x + b.vx * 0.25, b.y + b.vy * 0.25, 1, dt, 0.5); return; }
    // pressing: the nearest one or two defenders go at the ball
    const defending = ownerTeam !== null ? ownerTeam !== p.t : b.last !== p.t;
    if (!p.gk) {
      const rank = st.ps.map((q, j) => ({ j, d: q.t === p.t && !q.gk && !(q.t === 0 && j === st.controlled) ? len(q.x - b.x, q.y - b.y) : Infinity })).sort((a, z) => a.d - z.d);
      const myRank = rank.findIndex((r) => r.j === i);
      const pressers = p.t === 1 ? (defending ? 2 : 1) : (defending ? 1 : 1);
      if (myRank < pressers && (b.owner === null || defending)) {
        const mul = p.t === 1 ? 0.86 + sk * 0.16 : 0.85;
        const tx = b.owner !== null ? b.x + st.ps[b.owner].vx * 0.3 : b.x + b.vx * 0.2, ty = b.owner !== null ? b.y + st.ps[b.owner].vy * 0.3 : b.y + b.vy * 0.2;
        moveTo(p, tx, ty, myRank === 0 ? mul : mul * 0.75, dt, 0.4);
        if (b.owner !== null && st.ai.tackleCd[i] <= 0 && len(p.x - b.x, p.y - b.y) < 1.8 && p.cd <= 0) {
          if (rand() < (p.t === 1 ? 0.45 + sk * 0.35 : 0.5)) tryTackle(st, i, rand);
          st.ai.tackleCd[i] = p.t === 1 ? 0.75 - sk * 0.3 : 0.9;
        }
        return;
      }
    }
    const [sx, sy] = shapeSpot(st, p);
    moveTo(p, sx, sy, p.gk ? 0.9 : 0.72, dt, 3);
  });

  // integrate players, keep apart a little
  for (const p of st.ps) { p.x = clamp(p.x + p.vx * dt, -1, W + 1); p.y = clamp(p.y + p.vy * dt, -1, H + 1); }
  for (let i = 0; i < st.ps.length; i++) for (let j = i + 1; j < st.ps.length; j++) {
    const a = st.ps[i], c = st.ps[j]; const dx = c.x - a.x, dy = c.y - a.y, d = len(dx, dy);
    if (d > 0 && d < 1.1) { const push = (1.1 - d) / 2; a.x -= (dx / d) * push; a.y -= (dy / d) * push; c.x += (dx / d) * push; c.y += (dy / d) * push; }
  }

  // ball
  b.noTouch = Math.max(0, b.noTouch - dt);
  if (b.owner !== null) {
    const o = st.ps[b.owner]; b.x = o.x + o.fx * 0.75; b.y = o.y + o.fy * 0.75; b.vx = o.vx; b.vy = o.vy;
  } else {
    b.x += b.vx * dt; b.y += b.vy * dt;
    const sp = len(b.vx, b.vy); const f = Math.max(0, sp - (2.2 + sp * 0.55) * dt) / (sp || 1);
    b.vx *= f; b.vy *= f;
    // keepers: one save attempt per shot
    for (let i = 0; i < st.ps.length; i++) {
      const k = st.ps[i]; if (!k.gk || b.shotTeam === null || b.shotTeam === k.t || b.saveTried === b.shot) continue;
      const reach = 1.5 + (k.gkr - 50) / 49 * 1.3;
      if (len(k.x - b.x, k.y - b.y) < reach + 0.4) {
        b.saveTried = b.shot; st.stats.onTarget[b.shotTeam]++;
        const p = clamp(0.5 + (k.gkr - 72) * 0.022 - (sp - 22) * 0.025 + st.skill * (k.t === 1 ? 0.06 : 0), 0.12, 0.9);
        if (rand() < p) {
          if (rand() < 0.5) { b.owner = i; b.shotTeam = null; b.vx = b.vy = 0; b.last = k.t; st.banner = { text: "SAVED!", t: k.t, until: st.time + 0.9 }; }
          else { b.vx = -b.vx * 0.35 + (rand() - 0.5) * 6; b.vy = (rand() - 0.5) * 14; b.shotTeam = null; b.last = k.t; b.noTouch = 0.2; b.noTouchFor = i; st.banner = { text: "PARRIED!", t: k.t, until: st.time + 0.9 }; }
        }
      }
    }
    // pick up a loose ball
    if (b.owner === null) {
      let best = -1, bd = Infinity;
      st.ps.forEach((p, i) => {
        if (p.stun > 0 || (b.noTouch > 0 && b.noTouchFor === i)) return;
        const d = len(p.x - b.x, p.y - b.y); const sp2 = len(b.vx, b.vy);
        const r = p.gk ? 1.6 : 1.05;
        if (d > r) return;
        if (sp2 > 17 && !p.gk && rand() > 0.04) return;   // hard shots mostly fly past outfielders
        if (d < bd) { bd = d; best = i; }
      });
      if (best >= 0) { const was = b.last; b.owner = best; b.target = null; b.last = st.ps[best].t; if (b.shotTeam !== null && st.ps[best].t !== b.shotTeam) b.shotTeam = null; if (was !== b.last) st.lastPasser[was] = null; }
    }
  }

  // goal / out of play
  {
    const inMouth = b.y > GOAL_Y0 && b.y < GOAL_Y1;
    if (b.x <= 0 || b.x >= W) {
      if (inMouth) {
        const t: 0 | 1 = b.x >= W ? 0 : 1;
        st.score[t]++;
        const scorerIdx = b.owner ?? b.noTouchFor;
        const scorer = st.ps[scorerIdx]?.t === t ? st.ps[scorerIdx] : st.ps.filter((p) => p.t === t && !p.gk).sort((a, z) => len(a.x - b.x, a.y - b.y) - len(z.x - b.x, z.y - b.y))[0];
        const ap = st.lastPasser[t]; const assist = ap !== null && st.ps[ap] !== scorer ? st.ps[ap].card : undefined;
        st.goals.push({ min: minuteOf(st), t, scorer: scorer.card, assist });
        st.banner = { text: "GOAL!", sub: scorer.card.short, t, until: st.time + 2.4 }; st.freeze = 2.4;
        kickoff(st, (1 - t) as 0 | 1); st.lastPasser = [null, null];
        return st;
      }
      // goal kick or corner
      const defT: 0 | 1 = b.x <= 0 ? 0 : 1;
      if (b.last === defT) restart(st, (1 - defT) as 0 | 1, b.x <= 0 ? 0.5 : W - 0.5, b.y < H / 2 ? 0.5 : H - 0.5, "CORNER");
      else { const k = st.ps.findIndex((p) => p.gk && p.t === defT); restart(st, defT, defT === 0 ? 5.5 : W - 5.5, H / 2, "GOAL KICK", k); }
      return st;
    }
    if (b.y <= 0 || b.y >= H) { restart(st, (1 - b.last) as 0 | 1, clamp(b.x, 1, W - 1), b.y <= 0 ? 0.4 : H - 0.4, "THROW-IN"); return st; }
  }
  return st;
}

function restart(st: ArcadeState, t: 0 | 1, x: number, y: number, text: string, who?: number) {
  const i = who ?? nearest(st, t, x, y, -1, true).i;
  const p = st.ps[i]; p.x = x; p.y = y; p.vx = p.vy = 0;
  Object.assign(st.ball, { x, y, vx: 0, vy: 0, owner: i, last: t, shotTeam: null, target: null });
  st.freeze = 0.7; st.banner = { text, t, until: st.time + 0.9 };
}

function aiCarrier(st: ArcadeState, i: number, dt: number, rand: () => number) {
  const p = st.ps[i]; const sk = p.t === 1 ? st.skill : 0.6;
  const gx = goalX(p.t), dir = dirOf(p.t);
  const dGoal = len(gx - p.x, H / 2 - p.y);
  const opp = nearest(st, (1 - p.t) as 0 | 1, p.x, p.y);
  st.ai.think[i] -= dt;
  if (p.gk) { if (st.ai.think[i] > 0.6) st.ai.think[i] = 0.6; }
  if (st.ai.think[i] <= 0 && p.cd <= 0) {
    st.ai.think[i] = 0.42 - sk * 0.22;
    if (p.gk) { doPass(st, i, dir, 0, false, rand); return; }
    if (dGoal < 24 && Math.abs(p.y - H / 2) < 17 && rand() < 0.35 + sk * 0.35) { doShot(st, i, rand() < 0.5 ? -1 : 1, rand); return; }
    if (opp.d < 3.4 && rand() < 0.55 + sk * 0.3) { if (doPass(st, i, dir, (rand() - 0.5) * 1.2, rand() < 0.25, rand)) return; }
    if (rand() < 0.08 + sk * 0.06) { if (doPass(st, i, dir, (rand() - 0.5), rand() < 0.4, rand)) return; }
  }
  // dribble towards goal, slipping away from the nearest defender
  const o = st.ps[opp.i];
  let tx = gx - dir * 6, ty = H / 2 + (p.y - H / 2) * 0.6;
  if (o && opp.d < 6) { const ax = p.x - o.x, ay = p.y - o.y; ty += (ay / (opp.d || 1)) * 8; tx += (ax / (opp.d || 1)) * 2; }
  moveTo(p, tx, clamp(ty, 3, H - 3), (0.8 + sk * 0.12) * 0.9, dt, 1);
}

/* Live match: a 90-minute sim that stops for key moments where a player makes the call
   (shoot / pass / take him on, or slide / jockey / rush the keeper), plus a tactic at half
   time. Pure reducer driven by `tick` actions with a timestamp, so the same code runs a
   local game, a game against the AI, or an online game where only the host reduces. */
import { getCard, type Card } from "./catalog";
import { FORMATIONS, chemistry, fit } from "./squad";
import { POS_GROUP } from "./ratings";
import { penGoalP } from "./clash";

export type Tactic = "attack" | "balanced" | "defend";
export const TACTICS: Record<Tactic, { label: string; text: string }> = {
  attack: { label: "All-out attack", text: "More chances for you, and for them" },
  balanced: { label: "Balanced", text: "Keep it as it is" },
  defend: { label: "Park the bus", text: "Fewer chances both ways" },
};
export interface LTeam { name: string; formation: string; team: Record<string, string>; boost?: Record<string, number> }
export interface Opt { id: string; label: string; sub: string; p: number; who: string }
export interface Moment { min: number; attack: 0 | 1; decider: 0 | 1; kind: "attack" | "defend"; q: number; opts: Opt[]; aiAt: number; deadline: number }
export interface LEvent { min: number; side: 0 | 1; kind: "goal" | "save" | "miss" | "stop"; who: string; text: string; key?: boolean }
export interface PenKick { side: 0 | 1; who: string; scored: boolean }
export interface Chance { min: number; attack: 0 | 1; key: boolean }
export interface LiveState {
  teams: [LTeam, LTeam]; ai: [boolean, boolean]; knockout: boolean;
  minute: number; score: [number, number]; events: LEvent[];
  tactics: [Tactic | null, Tactic | null]; schedule: Chance[]; keyCount: number;
  phase: "intro" | "play" | "moment" | "half" | "pens" | "done";
  nextAt: number; halfUntil?: number; moment?: Moment; flash?: { side: 0 | 1; who: string; text: string; goal: boolean; until: number };
  pens?: PenKick[]; penShown: number; penScore?: [number, number]; winner?: 0 | 1 | null;
}
/** An action without its timestamp (what UIs and the network send). */
export type LiveInput = { type: "choose"; side: 0 | 1; opt: string } | { type: "tactic"; side: 0 | 1; t: Tactic } | { type: "start" };
export type LiveAction = { type: "tick"; now: number } | { type: "choose"; side: 0 | 1; opt: string; now: number } | { type: "tactic"; side: 0 | 1; t: Tactic; now: number } | { type: "start"; now: number };

const MOMENT_MS = 12000, HALF_MS = 15000;
const TICK = 115, AFTER_EVENT = 1500, AFTER_GOAL = 2300, PEN_GAP = 1000;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const card = (id: string) => getCard(id)!;

interface Str { att: number; mid: number; def: number; gk: Card; outfield: { c: Card; g: string }[] }
function strength(t: LTeam): Str {
  const slots = FORMATIONS[t.formation]; const cards = slots.map((s) => (t.team[s.id] ? card(t.team[s.id]) : undefined));
  const bonus = (chemistry(slots, cards).total / 33) * 4;
  const ovr = (i: number) => cards[i]!.overall + (t.boost?.[slots[i].id] ?? 0) + (fit(cards[i]!, slots[i].pos) === "off" ? -10 : 0);
  const g = (k: string) => { const xs = slots.map((_s, i) => i).filter((i) => cards[i] && POS_GROUP[slots[i].pos] === k).map(ovr); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length + bonus : 60; };
  return {
    att: g("ATT"), mid: g("MID"), def: g("DEF") * 0.7 + g("GK") * 0.3,
    gk: cards[slots.findIndex((s) => s.pos === "GK")]!,
    outfield: slots.map((s, i) => ({ c: cards[i]!, g: POS_GROUP[s.pos] })).filter((x) => x.c && x.g !== "GK"),
  };
}
const tmod = (t: Tactic | null) => (t === "attack" ? 1 : t === "defend" ? -1 : 0);
function quality(st: LiveState, a: 0 | 1) {
  const A = strength(st.teams[a]), D = strength(st.teams[1 - a]);
  const ta = tmod(st.tactics[a]), td = tmod(st.tactics[1 - a]);
  return clamp(0.24 + (A.att - D.def) * 0.018 + ta * 0.03 + td * 0.035, 0.06, 0.55);
}
function weighted<T>(xs: T[], w: (x: T) => number, rand: () => number) {
  const ws = xs.map(w); let r = rand() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < xs.length; i++) { r -= ws[i]; if (r <= 0) return xs[i]; }
  return xs[xs.length - 1];
}
const shooterOf = (s: Str, rand: () => number) => weighted(s.outfield, (x) => (x.g === "ATT" ? 3 : x.g === "MID" ? 1.3 : 0.3) * Math.exp((x.c.attrs.finishing - 75) / 9), rand).c;

function makeSchedule(st: LiveState, from: number, to: number, n: number, rand: () => number): Chance[] {
  const A = strength(st.teams[0]), B = strength(st.teams[1]);
  const share = 1 / (1 + Math.exp(-((A.mid - B.mid) / 5 + (tmod(st.tactics[0]) - tmod(st.tactics[1])) * 0.35)));
  const mins = [...new Set(Array.from({ length: n }, () => from + Math.floor(rand() * (to - from))))].sort((a, b) => a - b);
  // 3 key moments per half, spread out
  const keys = new Set([Math.floor(mins.length * 0.15), Math.floor(mins.length * 0.5), Math.floor(mins.length * 0.85)]);
  return mins.map((min, i) => ({ min, attack: (rand() < share ? 0 : 1) as 0 | 1, key: keys.has(i) }));
}

export function newLive(teams: [LTeam, LTeam], ai: [boolean, boolean], knockout: boolean, rand: () => number = Math.random): LiveState {
  const st: LiveState = { teams, ai, knockout, minute: 0, score: [0, 0], events: [], tactics: ["balanced", "balanced"], schedule: [], keyCount: 0, phase: "intro", nextAt: 0, penShown: 0 };
  st.schedule = makeSchedule(st, 1, 46, 7, rand);
  return st;
}

function buildMoment(st: LiveState, c: Chance, now: number, rand: () => number): Moment {
  const a = c.attack, d = (1 - a) as 0 | 1; const q = quality(st, a);
  const A = strength(st.teams[a]), D = strength(st.teams[d]);
  // vs the AI you make every call (attack or defend); two humans alternate, 3 calls each
  const decider = (st.ai[a] !== st.ai[d] ? (st.ai[a] ? d : a) : st.keyCount % 2) as 0 | 1;
  let opts: Opt[];
  if (decider === a) {
    const s = shooterOf(A, rand);
    const passer = [...A.outfield].filter((x) => x.c.id !== s.id).sort((x, y) => y.c.attrs.shortPassing + y.c.attrs.vision - (x.c.attrs.shortPassing + x.c.attrs.vision))[0].c;
    const drib = [...A.outfield].filter((x) => x.g !== "DEF").sort((x, y) => y.c.attrs.dribbling + y.c.attrs.agility - (x.c.attrs.dribbling + x.c.attrs.agility))[0].c;
    const fin = (x: Card) => clamp(0.75 + (x.attrs.finishing - 75) / 60, 0.45, 1.25);
    opts = [
      { id: "shoot", label: `${s.short} shoots`, sub: `Finishing ${s.attrs.finishing}`, p: clamp(q * fin(s), 0.04, 0.8), who: s.id },
      { id: "pass", label: `${passer.short} squares it`, sub: `Passing ${passer.attrs.shortPassing} · tap-in if it gets through`, p: clamp(q * 1.45 * clamp(0.5 + (passer.attrs.shortPassing - 70) / 70, 0.3, 0.9), 0.04, 0.8), who: passer.id },
      { id: "dribble", label: `${drib.short} takes him on`, sub: `Dribbling ${drib.attrs.dribbling} · big chance if he beats his man`, p: clamp(q * 1.9 * clamp(0.32 + (drib.attrs.dribbling - 75) / 70, 0.15, 0.7), 0.04, 0.8), who: drib.id },
    ];
  } else {
    const defs = D.outfield.filter((x) => x.g === "DEF"); const tk = [...(defs.length ? defs : D.outfield)].sort((x, y) => y.c.attrs.slidingTackle - x.c.attrs.slidingTackle)[0].c;
    const jk = [...(defs.length ? defs : D.outfield)].sort((x, y) => y.c.attrs.defensiveAwareness - x.c.attrs.defensiveAwareness)[0].c;
    const gk = D.gk; const gko = gk.overall;
    opts = [
      { id: "slide", label: `${tk.short} slides in`, sub: `Sliding ${tk.attrs.slidingTackle} · 20% risk of a penalty`, p: clamp(0.2 * 0.76 + 0.8 * q * 0.42 * clamp(1.2 - (tk.attrs.slidingTackle - 70) / 60, 0.6, 1.3), 0.04, 0.8), who: tk.id },
      { id: "jockey", label: `${jk.short} jockeys`, sub: `Awareness ${jk.attrs.defensiveAwareness} · safe, but gives him time`, p: clamp(q * 0.8 * clamp(1.15 - (jk.attrs.defensiveAwareness - 70) / 80, 0.7, 1.2), 0.04, 0.8), who: jk.id },
      { id: "rush", label: `${gk.short} rushes out`, sub: `Keeper ${gko} · all or nothing`, p: clamp(0.55 - (gko - 75) * 0.02, 0.12, 0.65), who: gk.id },
    ];
  }
  return { min: c.min, attack: a, decider, kind: decider === a ? "attack" : "defend", q, opts, aiAt: now + 1300 + rand() * 900, deadline: now + MOMENT_MS };
}

function resolveAuto(st: LiveState, c: Chance, now: number, rand: () => number): LiveState {
  const a = c.attack; const A = strength(st.teams[a]), D = strength(st.teams[1 - a]);
  const s = shooterOf(A, rand); const q = quality(st, a); const r = rand();
  if (r < q) return goal(st, a, s.id, `${s.short} scores!`, now, false);
  const ev: LEvent = r < q + 0.4 ? { min: st.minute, side: a, kind: "save", who: s.id, text: `${D.gk.short} saves from ${s.short}` } : { min: st.minute, side: a, kind: "miss", who: s.id, text: `${s.short} drags it wide` };
  return { ...st, events: [...st.events, ev], nextAt: now + TICK };
}
function goal(st: LiveState, side: 0 | 1, who: string, text: string, now: number, key: boolean): LiveState {
  const score = [...st.score] as [number, number]; score[side]++;
  return { ...st, score, events: [...st.events, { min: st.minute, side, kind: "goal", who, text, key }], flash: { side, who, text: "GOAL!", goal: true, until: now + AFTER_GOAL }, nextAt: now + AFTER_GOAL };
}

function choose(st: LiveState, optId: string, now: number, rand: () => number): LiveState {
  const m = st.moment!; const o = m.opts.find((x) => x.id === optId) ?? m.opts[0];
  const a = m.attack, d = (1 - a) as 0 | 1; const A = strength(st.teams[a]), D = strength(st.teams[d]);
  const base = { ...st, moment: undefined, phase: "play" as const, keyCount: st.keyCount + 1 };
  const scored = rand() < o.p;
  if (m.kind === "attack") {
    if (scored) return goal(base, a, o.who, `${card(o.who).short} scores!`, now, true);
    const defs = D.outfield.filter((x) => x.g === "DEF").map((x) => x.c);
    const stopper = o.id === "shoot" ? D.gk : [...(defs.length ? defs : [D.gk])].sort((x, y) => y.attrs.interceptions - x.attrs.interceptions)[0];
    const text = o.id === "shoot" ? `${D.gk.short} saves from ${card(o.who).short}` : o.id === "pass" ? `${stopper.short} cuts out the pass` : `${stopper.short} stops ${card(o.who).short}`;
    return { ...base, events: [...st.events, { min: st.minute, side: a, kind: "save", who: o.who, text, key: true }], flash: { side: d, who: stopper.id, text: o.id === "shoot" ? "SAVED!" : "STOPPED!", goal: false, until: now + AFTER_EVENT }, nextAt: now + AFTER_EVENT };
  }
  const s = shooterOf(A, rand);
  if (scored) {
    const pen = o.id === "slide" && rand() < 0.45;
    return goal(base, a, s.id, pen ? `Penalty! ${s.short} converts` : o.id === "rush" ? `${s.short} chips the keeper!` : `${s.short} finds the corner`, now, true);
  }
  const text = o.id === "slide" ? `${card(o.who).short} wins it clean` : o.id === "rush" ? `${card(o.who).short} smothers it!` : `${card(o.who).short} blocks ${s.short}`;
  return { ...base, events: [...st.events, { min: st.minute, side: a, kind: "stop", who: o.who, text, key: true }], flash: { side: d, who: o.who, text: o.id === "rush" ? "GREAT SAVE!" : "WHAT A TACKLE!", goal: false, until: now + AFTER_EVENT }, nextAt: now + AFTER_EVENT };
}

function penalties(st: LiveState, rand: () => number) {
  const S = [strength(st.teams[0]), strength(st.teams[1])];
  const takers = S.map((s) => [...s.outfield].map((x) => x.c).sort((a, b) => b.attrs.penalties + b.attrs.composure / 2 - (a.attrs.penalties + a.attrs.composure / 2)));
  const pens: PenKick[] = []; const ps: [number, number] = [0, 0];
  for (let k = 0; k < 30; k++) {
    for (const side of [0, 1] as const) {
      const who = takers[side][k % takers[side].length];
      const scored = rand() < penGoalP(who, S[1 - side].gk, rand() < 0.33);
      if (scored) ps[side]++;
      pens.push({ side, who: who.id, scored });
      const left = [Math.max(0, 4 - k), Math.max(0, 5 - k - side)];
      if (k < 5 && (ps[0] + left[0] < ps[1] || ps[1] + left[1] < ps[0])) return { pens, ps };
    }
    if (k >= 4 && ps[0] !== ps[1]) break;
  }
  if (ps[0] === ps[1]) ps[rand() < 0.5 ? 0 : 1]++;
  return { pens, ps };
}

const aiTactic = (st: LiveState, side: 0 | 1): Tactic => { const diff = st.score[side] - st.score[1 - side]; return diff < 0 ? "attack" : diff > 0 ? "defend" : "balanced"; };
function aiPick(m: Moment, rand: () => number) {
  const sorted = [...m.opts].sort((x, y) => (m.kind === "attack" ? y.p - x.p : x.p - y.p));
  return rand() < 0.7 ? sorted[0].id : sorted[1].id;
}

export function liveReducer(st: LiveState, act: LiveAction, rand: () => number = Math.random): LiveState {
  const now = act.now;
  if (act.type === "start") return st.phase === "intro" ? { ...st, phase: "play", nextAt: now + 400 } : st;
  if (act.type === "choose") return st.phase === "moment" && st.moment?.decider === act.side ? choose(st, act.opt, now, rand) : st;
  if (act.type === "tactic") {
    if (st.phase !== "half") return st;
    const tactics = [...st.tactics] as [Tactic | null, Tactic | null]; tactics[act.side] = act.t;
    const n = { ...st, tactics };
    return tactics[0] && tactics[1] ? secondHalf(n, now, rand) : n;
  }
  // tick
  if (st.flash && now >= st.flash.until) st = { ...st, flash: undefined };
  if (st.phase === "moment" && st.moment && ((st.ai[st.moment.decider] && now >= st.moment.aiAt) || now >= st.moment.deadline)) return choose(st, aiPick(st.moment, rand), now, rand);
  if (st.phase === "half") {
    let t = st;
    for (const s of [0, 1] as const) if (!t.tactics[s] && (st.ai[s] || now >= (st.halfUntil ?? 0))) { const tactics = [...t.tactics] as [Tactic | null, Tactic | null]; tactics[s] = st.ai[s] ? aiTactic(t, s) : "balanced"; t = { ...t, tactics }; }
    return t.tactics[0] && t.tactics[1] ? secondHalf(t, now, rand) : t;
  }
  if (st.phase === "pens") {
    if (now < st.nextAt) return st;
    if (st.penShown < st.pens!.length) return { ...st, penShown: st.penShown + 1, nextAt: now + PEN_GAP };
    return { ...st, phase: "done" };
  }
  if (st.phase !== "play" || now < st.nextAt) return st;
  const minute = st.minute + 1; st = { ...st, minute, nextAt: now + TICK };
  if (minute === 45) return { ...st, phase: "half", tactics: [null, null], halfUntil: now + HALF_MS };
  if (minute >= 90) {
    const [a, b] = st.score;
    if (a !== b) return { ...st, phase: "done", winner: a > b ? 0 : 1 };
    if (!st.knockout) return { ...st, phase: "done", winner: null };
    const { pens, ps } = penalties(st, rand);
    return { ...st, phase: "pens", pens, penScore: ps, penShown: 0, winner: ps[0] > ps[1] ? 0 : 1, nextAt: now + 1400 };
  }
  const c = st.schedule.find((x) => x.min === minute);
  if (!c) return st;
  if (c.key) return { ...st, phase: "moment", moment: buildMoment(st, c, now, rand) };
  return resolveAuto(st, c, now, rand);
}
function secondHalf(st: LiveState, now: number, rand: () => number): LiveState {
  const sched = makeSchedule(st, 46, 90, 7, rand);
  return { ...st, phase: "play", schedule: [...st.schedule.filter((c) => c.min < 45), ...sched], nextAt: now + 600 };
}

/** Run a whole match instantly (tests, and AI vs AI). */
export function playOut(st: LiveState, rand: () => number = Math.random): LiveState {
  let now = 0; let guard = 0;
  st = liveReducer(st, { type: "start", now }, rand);
  while (st.phase !== "done" && guard++ < 20000) {
    now += 200;
    if (st.phase === "moment") st = liveReducer(st, { type: "choose", side: st.moment!.decider, opt: aiPick(st.moment!, rand), now }, rand);
    else if (st.phase === "half") { st = liveReducer(st, { type: "tactic", side: 0, t: "balanced", now }, rand); st = liveReducer(st, { type: "tactic", side: 1, t: "balanced", now }, rand); }
    else st = liveReducer(st, { type: "tick", now: Math.max(now, st.nextAt) }, rand);
  }
  return st;
}

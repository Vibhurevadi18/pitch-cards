/* The match you play yourself after an auction: your XI's chances are yours to shoot, the rival's are yours to save.
   Goal space: x runs -1 (left post) to 1 (right post), y 0 (ground) to 1 (bar). Pure rules, no drawing. */
import type { Card } from "./catalog";
import { ATTACK, squadOf, type Bidder, type Goal, type MatchResult } from "./auction";

export interface Pt {
  x: number;
  y: number;
}
export interface Chance {
  side: 0 | 1;
  min: number;
  shooter: Card;
  keeper: Card;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const stat = (c: Card, k: "finishing" | "shotPower" | "gkReflexes" | "gkDiving") =>
  (c.attrs as Partial<Record<string, number>>)[k] ?? 40;

/** Five chances each on average; the stronger XI gets up to one more, the weaker up to one fewer. */
export function chances(bs: [Bidder, Bidder], formation: string, rand: () => number): Chance[] {
  const sq = bs.map((b) => squadOf(b, formation)),
    d = clamp(Math.round((sq[0].strength - sq[1].strength) / 4), -1, 1),
    left = [5 + d, 5 - d],
    out: Chance[] = [];
  for (let side: 0 | 1 = rand() < 0.5 ? 0 : 1; left[0] + left[1] > 0; side = (1 - side) as 0 | 1) {
    if (!left[side]) continue;
    left[side]--;
    out.push({ side, min: 0, ...duel(sq, side, rand) });
  }
  return out.map((c, i) => ({ ...c, min: Math.round(((i + 0.3 + rand() * 0.6) * 88) / out.length) + 1 }));
}
/** Level after 90: one chance each until somebody leads. */
export function golden(bs: [Bidder, Bidder], formation: string, round: number, rand: () => number): Chance[] {
  const sq = bs.map((b) => squadOf(b, formation));
  return ([0, 1] as const).map((side) => ({ side, min: 91 + round * 4 + side * 2, ...duel(sq, side, rand) }));
}
function duel(sq: ReturnType<typeof squadOf>[], side: 0 | 1, rand: () => number) {
  const pool = sq[side].slots.flatMap((s, i) =>
    sq[side].cards[i] ? [{ c: sq[side].cards[i]!, w: (ATTACK[s.pos] ?? 0) * sq[side].cards[i]!.overall }] : [],
  );
  let u = rand() * pool.reduce((a, x) => a + x.w, 0);
  const other = sq[1 - side],
    gk = other.cards[other.slots.findIndex((s) => s.pos === "GK")] ?? other.cards.find((c) => !!c)!;
  return { shooter: (pool.find((x) => (u -= x.w) <= 0) ?? pool[0]).c, keeper: gk };
}

/** Radius of the aim ring after holding for t seconds: composure tightens it, better finishers get it tighter. */
export const ring = (shooter: Card, t: number) =>
  0.08 + 0.85 * Math.exp(-t * (0.7 + clamp(stat(shooter, "finishing") - 60, 0, 39) * 0.045));
/** How far from his body a keeper gets to a shot. */
export const reach = (keeper: Card) => 0.3 + clamp(stat(keeper, "gkReflexes") - 60, -20, 39) * 0.0055;
/** How quickly he shifts towards where you are aiming, per second: hold too long and he reads you. */
export const reads = (keeper: Card) => 0.12 + clamp(stat(keeper, "gkReflexes") - 60, 0, 39) * 0.005;
/** Reach of your tap when you are the keeper. */
export const glove = (keeper: Card) => 0.3 + clamp(stat(keeper, "gkDiving") - 60, -20, 39) * 0.005;
/** Seconds a rival's shot takes; harder shots and a longer win streak make it quicker. */
export const flight = (shooter: Card, streak: number) =>
  (1.15 - clamp(stat(shooter, "shotPower") - 60, 0, 39) * 0.006) * (1 - Math.min(streak, 8) * 0.025);

/** Where a shot really goes: anywhere inside the ring. */
export function strike(aim: Pt, r: number, rand: () => number): Pt {
  const a = rand() * Math.PI * 2,
    d = Math.sqrt(rand()) * r;
  return { x: aim.x + Math.cos(a) * d, y: Math.max(0.03, aim.y + Math.sin(a) * d) };
}
export type Outcome = "goal" | "saved" | "post" | "wide";
export function outcome(shot: Pt, at: Pt, range: number): Outcome {
  const edge = Math.max(Math.abs(shot.x) - 1, shot.y - 1);
  if (edge > 0.05) return "wide";
  if (edge > 0) return "post";
  return Math.hypot(shot.x - at.x, (shot.y - at.y) * 0.8) <= range ? "saved" : "goal";
}
/** A rival's shot: usually towards a corner, now and then off target. */
export function rivalShot(shooter: Card, rand: () => number): Pt {
  const aim = { x: (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.6), y: 0.12 + rand() * 0.7 };
  return strike(aim, 0.25 + (99 - stat(shooter, "finishing")) * 0.008, rand);
}

export interface Played {
  goals: Goal[];
  shots: [number, number];
  onTarget: [number, number];
}
/** The played match as a normal result. Only call it with a winner on the board. */
export function toResult(p: Played, strength: [number, number]): MatchResult {
  const score = [0, 1].map((s) => p.goals.filter((g) => g.side === s).length) as [number, number];
  return { score, goals: p.goals, winner: score[0] > score[1] ? 0 : 1, strength, shots: p.shots, onTarget: p.onTarget };
}

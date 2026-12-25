/* Lucky draw: five cards a side dealt by luck, then straight into the 5v5. Screen: ui/LuckyDraw.tsx. */
import { fame, type Bidder } from "./auction";
import type { Card } from "./catalog";
import { bandOf, POOL, type Band } from "./draft";
import { POS_GROUP } from "./ratings";
import { pickWeighted } from "./rng";
import { fit, FORMATIONS } from "./squad";

export const LINES = ["GK", "DEF", "MID", "MID", "ATT"] as const;
export const LINE_NAME = ["Keeper", "Defender", "Midfielder", "Midfielder", "Forward"];
export const FORMATION = "4-3-3";
export type Five = [Card, Card, Card, Card, Card];
export interface Draw {
  sides: [Five, Five];
  /** the slot already spun again; one free go per draw */
  respun?: number;
}
/** Per card, in percent: nearly half of all draws bring at least one legend. */
export const ODDS: Record<Band, number> = { solid: 30, good: 39, star: 20, legend: 11 };
/** Even after a lucky re-spin neither side is more than this far ahead, on average rating. */
export const MAX_GAP = 4;

const FLOOR = 76; // nobody's lucky card is a 65
const LINE_POOL = LINES.map((g) =>
  POOL.filter((c) => POS_GROUP[c.positions[0]] === g && c.overall >= FLOOR && fame(c) > 0),
);
export const strengthOf = (f: readonly Card[]) => f.reduce((n, c) => n + c.overall, 0) / f.length;
/** The cards that get the long pause and the burst of light. */
export const isRare = (c: Card) => bandOf(c) === "legend" || c.tier === "toty" || c.overall >= 90;
/** How far ahead you should start: a small head start for newcomers, gone after three wins in a row. */
export const edge = (streak: number) => Math.max(-0.5, 1.5 - streak * 0.5);

function spin(line: number, used: Set<string>, rand: () => number, ok: (c: Card) => boolean = () => true) {
  const free = LINE_POOL[line].filter((c) => !used.has(c.baseId) && ok(c)),
    odds: Partial<Record<Band, number>> = {};
  for (const c of free) odds[bandOf(c)] = ODDS[bandOf(c)];
  const band = pickWeighted(odds, rand),
    xs = free.filter((c) => bandOf(c) === band);
  let u = rand() * xs.reduce((n, c) => n + fame(c), 0);
  return xs.find((c) => (u -= fame(c)) <= 0) ?? xs[xs.length - 1];
}
function five(used: Set<string>, rand: () => number) {
  const out: Card[] = [],
    seen = new Set(used);
  for (let i = 0; i < LINES.length; i++) {
    const c = spin(i, seen, rand);
    seen.add(c.baseId);
    out.push(c);
  }
  return out as Five;
}

/** `recent`: baseIds from the last draws, left out so every draw looks new. */
export function drawLucky(rand: () => number, streak = 0, recent: Iterable<string> = []): Draw {
  const mine = five(new Set(recent), rand),
    used = new Set([...recent, ...mine.map((c) => c.baseId)]),
    want = strengthOf(mine) - edge(streak),
    off = (f: Five) => Math.abs(strengthOf(f) - want);
  let them = five(used, rand);
  for (let n = 0; n < 60 && off(them) > 0.75; n++) {
    const f = five(used, rand);
    if (off(f) < off(them)) them = f;
  }
  // a freak draw (all legends, or none) needs a nudge: swap in the card that evens it up best
  for (let n = 0; n < 8 && off(them) > 1; n++) {
    const i = n % LINES.length,
      taken = new Set([...used, ...them.map((c) => c.baseId)]),
      need = them[i].overall + (want - strengthOf(them)) * LINES.length;
    for (const c of LINE_POOL[i])
      if (!taken.has(c.baseId) && Math.abs(c.overall - need) < Math.abs(them[i].overall - need))
        them = them.map((x, j) => (j === i ? c : x)) as Five;
  }
  return { sides: [mine, them] };
}

/** The one free re-spin. It can turn out worse: that is the gamble. */
export function respin(d: Draw, slot: number, rand: () => number): Draw {
  if (d.respun !== undefined) return d;
  const [mine, them] = d.sides,
    rest = mine.reduce((n, c, i) => n + (i === slot ? 0 : c.overall), 0),
    fair = (c: Card) => Math.abs((rest + c.overall) / mine.length - strengthOf(them)) <= MAX_GAP,
    c = spin(slot, new Set([...mine, ...them].map((x) => x.baseId)), rand, fair);
  return { sides: [mine.map((x, i) => (i === slot ? c : x)) as Five, them], respun: slot };
}

/** The five as an auction team, for the match: each in a slot of his own line, his natural one if there is one. */
export function luckyBidder(name: string, f: readonly Card[]): Bidder {
  const team: Record<string, string> = {};
  f.forEach((c, i) => {
    const slots = FORMATIONS[FORMATION].filter(
        (s) => (s.pos === "GK" ? "GK" : POS_GROUP[s.pos]) === LINES[i] && !team[s.id],
      ),
      slot = slots.find((s) => fit(c, s.pos) === "natural") ?? slots.find((s) => fit(c, s.pos) === "close") ?? slots[0];
    team[slot.id] = c.id;
  });
  return { name, budget: 0, team };
}

/** Coins. The auction pays 8,000 to 18,000 for a win and 3,000 for a loss; a draw takes seconds, so it always pays less. */
export const luckyPay = (won: boolean, streak: number) =>
  won ? 3000 + Math.min(4, Math.max(0, streak - 1)) * 500 : 1000;

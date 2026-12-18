/* Showdown: six rounds, each shows a country and a position. Both sides name a player who fits, without seeing the numbers.
   The best team total in the chosen category wins. Numbers are this game's own ratings, not real-world measurements. */
import type { Card } from "./catalog";
import { POOL } from "./draft";

export type CatId = "speed" | "value" | "skill" | "wall";
export const CATS: Record<CatId, { title: string; ask: string; unit: string; dp: number; of: (c: Card) => number }> = {
  speed: {
    title: "Fastest team",
    ask: "Quickest speed wins",
    unit: "km/h",
    dp: 1,
    of: (c) => Math.round((20 + c.attrs.sprintSpeed * 0.17) * 10) / 10,
  },
  value: { title: "Most expensive team", ask: "Biggest price tag wins", unit: "coins", dp: 0, of: (c) => c.price },
  skill: { title: "Best dribblers", ask: "Most skill wins", unit: "skill", dp: 0, of: (c) => c.attrs.dribbling },
  wall: { title: "Toughest team", ask: "Most strength wins", unit: "power", dp: 0, of: (c) => c.attrs.strength },
};
export type Line = "GK" | "DEF" | "MID" | "FWD";
export const LINE_NAME: Record<Line, string> = {
  GK: "goalkeeper",
  DEF: "defender",
  MID: "midfielder",
  FWD: "attacker",
};
const LINES: Record<Line, string[]> = {
  GK: ["GK"],
  DEF: ["CB", "LB", "RB", "LWB", "RWB"],
  MID: ["CM", "CDM", "CAM", "LM", "RM"],
  FWD: ["ST", "CF", "LW", "RW"],
};
/** The six slots in playing order, with their place on the pitch (%). */
export const SLOTS: { line: Line; x: number; y: number }[] = [
  { line: "GK", x: 50, y: 86 },
  { line: "DEF", x: 26, y: 64 },
  { line: "DEF", x: 74, y: 64 },
  { line: "MID", x: 26, y: 39 },
  { line: "MID", x: 74, y: 39 },
  { line: "FWD", x: 50, y: 14 },
];
export const ROUND_SECONDS = 25;
export const DUEL_PRIZE = { ai: 3_000, online: 10_000 } as const;

/** One card per player: their best version. */
const best = new Map<string, Card>();
for (const c of POOL) {
  const b = best.get(c.name);
  if (!b || c.overall > b.overall) best.set(c.name, c);
}
export const PLAYERS = [...best.values()];
export const NAMES = PLAYERS.map((c) => c.name).sort();
export const byName = (n: string) => best.get(n);

/** A round nobody answered in time: an empty slot worth 0. */
export const MISS = "";
export interface Prompt {
  nation: string;
  line: Line;
}
export interface Duel {
  game: number;
  cat: CatId;
  names: [string, string];
  prompts: Prompt[];
  picks: [string[], string[]];
} // picks: player names, MISS = no answer in time

export const fits = (c: Card, p: Prompt) => c.nation === p.nation && c.positions.some((x) => LINES[p.line].includes(x));
export const candidates = (p: Prompt, used: string[] = []) =>
  PLAYERS.filter((c) => fits(c, p) && !used.includes(c.name));

/** Countries with at least 4 players for the line, so there is always a real choice (and no round can run dry). */
export function newDuel(cat: CatId, names: [string, string], rand: () => number, game = 1): Duel {
  const nations = [...new Set(PLAYERS.map((c) => c.nation))],
    prompts: Prompt[] = [];
  for (const { line } of SLOTS) {
    const ok = nations.filter((nation) => candidates({ nation, line }).length >= 4),
      fresh = ok.filter((n) => !prompts.some((p) => p.nation === n)),
      from = fresh.length ? fresh : ok;
    prompts.push({ line, nation: from[Math.floor(rand() * from.length)] });
  }
  return { game, cat, names, prompts, picks: [[], []] };
}
/** Why a name can't be picked this round, or "" if it can. */
export function problem(d: Duel, side: 0 | 1, name: string): string {
  const c = byName(name),
    p = d.prompts[d.picks[side].length];
  if (!c) return "No player by that name in the game";
  if (!p) return "Your team is full";
  if (d.picks[side].includes(name)) return `${name} is already in your team`;
  if (c.nation !== p.nation) return `${name} doesn't play for ${p.nation}`;
  return fits(c, p) ? "" : `${name} isn't a ${LINE_NAME[p.line]}`;
}
/** Adds a legal pick. A side can't get ahead: round i+1 opens once both have picked in round i. */
export function pick(d: Duel, side: 0 | 1, round: number, name: string): Duel {
  if (d.picks[side].length !== round || d.picks[1 - side].length < round || (name !== MISS && problem(d, side, name)))
    return d;
  const picks: Duel["picks"] = [d.picks[0], d.picks[1]];
  picks[side] = [...picks[side], name];
  return { ...d, picks };
}
export const roundsDone = (d: Duel) => Math.min(d.picks[0].length, d.picks[1].length);
export const total = (d: Duel, side: 0 | 1, rounds = roundsDone(d)) =>
  Math.round(
    d.picks[side].slice(0, rounds).reduce((s, n) => s + (n === MISS ? 0 : CATS[d.cat].of(byName(n)!)), 0) * 10,
  ) / 10;
export const winner = (d: Duel): 0 | 1 | -1 => {
  const a = total(d, 0),
    b = total(d, 1);
  return a > b ? 0 : b > a ? 1 : -1;
};
/** AI: knows every number, so it names the best fit for the category. It slips to the runner-up 35% of the time
    at skill 0.3 (early rounds) down to 12% at skill 0.9, so it can be beaten. */
export function autoName(d: Duel, side: 0 | 1, rand: () => number, skill = 0.9): string {
  const c = candidates(d.prompts[d.picks[side].length], d.picks[side]).sort(
    (a, b) => CATS[d.cat].of(b) - CATS[d.cat].of(a),
  );
  return c[rand() < 0.35 - ((skill - 0.3) / 0.6) * 0.23 ? Math.min(1, c.length - 1) : 0].name;
}
/** A room state from the network: right shape, and every pick legal when replayed. */
export function validDuel(d: unknown): d is Duel {
  const x = d as Duel;
  if (
    !x ||
    typeof x.game !== "number" ||
    !Object.hasOwn(CATS, x.cat) ||
    !Array.isArray(x.names) ||
    x.names.length !== 2 ||
    !x.names.every((n) => typeof n === "string")
  )
    return false;
  if (
    !Array.isArray(x.prompts) ||
    x.prompts.length !== SLOTS.length ||
    !x.prompts.every((p, i) => p && p.line === SLOTS[i].line && candidates(p).length >= 4)
  )
    return false;
  return (
    Array.isArray(x.picks) &&
    x.picks.length === 2 &&
    x.picks.every(
      (side) =>
        Array.isArray(side) &&
        side.length <= SLOTS.length &&
        new Set(side.filter((n) => n !== MISS)).size === side.filter((n) => n !== MISS).length &&
        side.every((n, i) => {
          if (n === MISS) return true;
          const c = byName(n);
          return !!c && fits(c, x.prompts[i]);
        }),
    )
  );
}
export const show = (cat: CatId, n: number) =>
  n.toLocaleString("en-GB", { minimumFractionDigits: CATS[cat].dp, maximumFractionDigits: CATS[cat].dp });
/** Full-team totals, for the board after a match. */
export const battles = (a: Card[], b: Card[]) =>
  (Object.keys(CATS) as CatId[]).map((id) => {
    const sum = (t: Card[]) => Math.round(t.reduce((s, c) => s + CATS[id].of(c), 0) * 10) / 10;
    return { id, a: sum(a), b: sum(b) };
  });

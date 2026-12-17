/* Packs: each slot rolls a tier, then a card inside that tier. Inside a tier, higher-rated
   cards are exponentially rarer, so a 90 is a real event. A pity timer guarantees a big pull
   if you go too long without one. */
import type { Card, Tier } from "./catalog";
import { DEALT } from "./art";
import { pickWeighted } from "./rng";

export interface PackDef {
  id: string;
  name: string;
  cost: number;
  count: number;
  odds: Partial<Record<Tier, number>>;
  guarantee?: { tier: Tier[]; n: number };
  blurb: string;
  hue: string;
}
export const PACKS: PackDef[] = [
  {
    id: "silver",
    name: "Silver Pack",
    cost: 1500,
    count: 5,
    odds: { bronze: 10, silver: 62, gold: 24, rare_gold: 4 },
    blurb: "Cheap fodder for challenges.",
    hue: "#c9d2dc",
  },
  {
    id: "gold",
    name: "Gold Pack",
    cost: 6000,
    count: 6,
    odds: { gold: 72, rare_gold: 22, totw: 4, future: 2 },
    blurb: "Solid golds, a few rares.",
    hue: "#e8c34a",
  },
  {
    id: "rare",
    name: "Rare Players Pack",
    cost: 15000,
    count: 6,
    odds: { rare_gold: 81, totw: 9, future: 5, evo: 3, icon: 2 },
    guarantee: { tier: ["rare_gold", "totw", "future", "evo", "icon"], n: 6 },
    blurb: "All rares. Promo chances.",
    hue: "#f5b400",
  },
  {
    id: "promo",
    name: "Promo Pack",
    cost: 35000,
    count: 5,
    odds: { rare_gold: 34, totw: 22, future: 14, evo: 8, flashback: 4, icon: 6, prime: 7, toty: 4, goat: 1 },
    guarantee: { tier: ["totw", "future", "evo", "flashback", "icon", "prime", "toty", "goat"], n: 1 },
    blurb: "At least one promo card.",
    hue: "#7c5cff",
  },
  {
    id: "icon",
    name: "Icon Pack",
    cost: 95000,
    count: 3,
    odds: { rare_gold: 40, future: 20, toty: 10, icon: 26, goat: 4 },
    guarantee: { tier: ["icon", "goat"], n: 1 },
    blurb: "A guaranteed Icon. Small chance of a GOAT.",
    hue: "#f0d68a",
  },
];
export const PITY_AFTER = 8; // packs without an 86+ before the pity kicks in
export const isWalkout = (c: Card) =>
  c.overall >= 86 || ["totw", "future", "toty", "icon", "goat", "prime", "flashback"].includes(c.tier);

const POOLS = new Map<Tier, Card[]>();
for (const c of DEALT) {
  if (!POOLS.has(c.tier)) POOLS.set(c.tier, []);
  POOLS.get(c.tier)!.push(c);
}

function fromPool(pool: Card[], rand: () => number) {
  const lo = Math.min(...pool.map((c) => c.overall));
  const ws = pool.map((c) => Math.exp(-(c.overall - lo) / 3.4));
  let r = rand() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= ws[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function openPack(def: PackDef, sincePull: number, rand: () => number = Math.random) {
  const out: Card[] = [];
  const g = def.guarantee;
  for (let i = 0; i < def.count; i++) {
    let tier = pickWeighted(def.odds, rand);
    if (g && i < g.n && !g.tier.includes(tier))
      tier = pickWeighted(
        Object.fromEntries(g.tier.map((t) => [t, def.odds[t] ?? 1])) as Partial<Record<Tier, number>>,
        rand,
      );
    const pool = POOLS.get(tier) ?? POOLS.get("gold")!;
    out.push(fromPool(pool, rand));
  }
  let pity = false;
  if (!out.some(isWalkout) && sincePull + 1 >= PITY_AFTER && def.id !== "silver") {
    const big = DEALT.filter((c) => c.overall >= 86 && c.tier !== "toty");
    out[0] = fromPool(big, rand);
    pity = true;
  }
  return { cards: out.sort((a, b) => b.overall - a.overall), pity };
}

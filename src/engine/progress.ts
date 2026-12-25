/* Progression: XP and levels, rotating objectives, and Squad Building Challenges (trade
   cards from your collection for packs). Pure data and helpers; the store applies them. */
import type { Card } from "./catalog";

export type Counter = "packs" | "walkouts" | "auctions" | "auctionWins" | "sbcs";
export type Reward = { kind: "pack"; pack: string } | { kind: "coins"; n: number };
export const XP_FOR: Record<Counter, number> = { packs: 20, walkouts: 50, auctions: 60, auctionWins: 150, sbcs: 120 };

/** XP needed to go from level L to L+1. */
export const xpToNext = (level: number) => 200 + level * 100;
export function levelOf(xp: number) {
  let level = 1,
    left = xp;
  while (left >= xpToNext(level)) {
    left -= xpToNext(level);
    level++;
  }
  return { level, into: left, need: xpToNext(level) };
}
export const levelReward = (level: number): Reward =>
  level % 5 === 0
    ? { kind: "pack", pack: "promo" }
    : level % 2 === 0
      ? { kind: "pack", pack: "rare" }
      : { kind: "pack", pack: "gold" };

export interface ObjDef {
  key: Counter;
  n: number;
  label: string;
  reward: Reward;
}
export const OBJECTIVES: ObjDef[] = [
  { key: "packs", n: 3, label: "Open 3 packs", reward: { kind: "coins", n: 10000 } },
  { key: "auctions", n: 1, label: "Play an auction match", reward: { kind: "pack", pack: "gold" } },
  { key: "auctionWins", n: 1, label: "Win an auction", reward: { kind: "pack", pack: "rare" } },
  { key: "sbcs", n: 1, label: "Complete an SBC", reward: { kind: "pack", pack: "gold" } },
  { key: "walkouts", n: 1, label: "Pack a walkout", reward: { kind: "coins", n: 15000 } },
  { key: "auctions", n: 3, label: "Play 3 auction matches", reward: { kind: "coins", n: 20000 } },
  { key: "packs", n: 6, label: "Open 6 packs", reward: { kind: "pack", pack: "rare" } },
  { key: "auctionWins", n: 3, label: "Win 3 auctions", reward: { kind: "pack", pack: "promo" } },
  { key: "sbcs", n: 3, label: "Complete 3 SBCs", reward: { kind: "pack", pack: "rare" } },
  { key: "auctions", n: 8, label: "Play 8 auction matches", reward: { kind: "pack", pack: "promo" } },
  { key: "walkouts", n: 3, label: "Pack 3 walkouts", reward: { kind: "pack", pack: "promo" } },
  { key: "auctionWins", n: 6, label: "Win 6 auctions", reward: { kind: "pack", pack: "icon" } },
];

const PROMO = new Set(["totw", "future", "toty", "icon", "goat", "prime", "flashback", "evo"]);
export interface SbcDef {
  id: string;
  name: string;
  text: string;
  reward: string;
  need: number;
  ok: (c: Card) => boolean;
  group?: "league" | "nation" | "club";
  avg?: number;
}
export const SBCS: SbcDef[] = [
  {
    id: "bronze",
    name: "Bronze Bin",
    text: "Any 4 bronze cards",
    reward: "silver",
    need: 4,
    ok: (c) => c.tier === "bronze",
  },
  {
    id: "silver",
    name: "Silver Swap",
    text: "Any 5 silver cards",
    reward: "gold",
    need: 5,
    ok: (c) => c.tier === "silver",
  },
  {
    id: "gold",
    name: "Gold Upgrade",
    text: "Any 5 non-rare gold cards",
    reward: "rare",
    need: 5,
    ok: (c) => c.tier === "gold",
  },
  {
    id: "league",
    name: "League Lads",
    text: "4 players from the same league, all 78+",
    reward: "rare",
    need: 4,
    group: "league",
    ok: (c) => c.overall >= 78 && !PROMO.has(c.tier),
  },
  {
    id: "nation",
    name: "Nation Builders",
    text: "5 players from the same nation, average 80+",
    reward: "promo",
    need: 5,
    group: "nation",
    avg: 80,
    ok: (c) => !PROMO.has(c.tier),
  },
  {
    id: "elite",
    name: "Elite XI",
    text: "11 players, average rating 84+",
    reward: "icon",
    need: 11,
    avg: 84,
    ok: () => true,
  },
];

/** Cheapest set of owned cards that completes the SBC, or null. */
export function autofill<T extends { uid: string; card: Card }>(def: SbcDef, pool: T[]): T[] | null {
  const cands = pool.filter((p) => def.ok(p.card));
  const groups: T[][] = def.group
    ? Object.values(
        cands.reduce<Record<string, T[]>>((m, p) => {
          (m[p.card[def.group!]] ??= []).push(p);
          return m;
        }, {}),
      )
    : [cands];
  let best: T[] | null = null;
  let bestCost = Infinity;
  for (const g of groups) {
    const pick = cheapest(g, def.need, def.avg);
    if (!pick) continue;
    const cost = pick.reduce((s, p) => s + p.card.price, 0);
    if (cost < bestCost) {
      best = pick;
      bestCost = cost;
    }
  }
  return best;
}
function cheapest<T extends { card: Card }>(g: T[], n: number, avg?: number): T[] | null {
  if (g.length < n) return null;
  const byPrice = [...g].sort((a, b) => a.card.price - b.card.price);
  if (!avg) return byPrice.slice(0, n);
  // start from the n best, then swap the priciest for cheaper cards while the average holds
  const byOvr = [...g].sort((a, b) => b.card.overall - a.card.overall);
  let pick = byOvr.slice(0, n);
  const mean = (xs: T[]) => xs.reduce((s, x) => s + x.card.overall, 0) / xs.length;
  if (mean(pick) < avg) return null;
  for (let guard = 0; guard < 200; guard++) {
    const rest = byPrice.filter((x) => !pick.includes(x));
    const dear = [...pick].sort((a, b) => b.card.price - a.card.price);
    let swapped = false;
    for (const d of dear) {
      const sub = rest.find((r) => r.card.price < d.card.price && mean(pick.map((x) => (x === d ? r : x))) >= avg);
      if (sub) {
        pick = pick.map((x) => (x === d ? sub : x));
        swapped = true;
        break;
      }
    }
    if (!swapped) break;
  }
  return pick;
}

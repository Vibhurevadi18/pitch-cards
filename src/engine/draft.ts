/* Draft: pick a formation, a captain, then 1 of 5 cards for every slot. Then the cup. */
import type { Card } from "./catalog";
import { DEALT } from "./art";
import { FORMATIONS, fit, type Slot } from "./squad";

export const POOL = DEALT.filter((c) => c.tier !== "evo" && c.tier !== "flashback");
export type Band = "solid" | "good" | "star" | "legend";
export const bandOf = (c: Card): Band =>
  c.tier === "icon" || c.tier === "goat" || c.tier === "prime"
    ? "legend"
    : c.overall >= 88 || c.tier === "toty" || c.tier === "totw" || c.tier === "future"
      ? "star"
      : c.overall >= 83
        ? "good"
        : "solid";
const BAND_W: Record<Band, number> = { solid: 46, good: 34, star: 15, legend: 5 };

const pickOne = <T>(xs: T[], rand: () => number) => xs[Math.floor(rand() * xs.length)];
function rollBand(rand: () => number, avail: Set<Band>): Band {
  const opts = (Object.keys(BAND_W) as Band[]).filter((b) => avail.has(b));
  let r = rand() * opts.reduce((s, b) => s + BAND_W[b], 0);
  for (const b of opts) {
    r -= BAND_W[b];
    if (r <= 0) return b;
  }
  return opts[0];
}

/** Five options for a position. `taken` holds baseIds already in the team. `owned` (card ids) can sneak in. */
export function draftOptions(
  pos: string,
  taken: Set<string>,
  rand: () => number = Math.random,
  owned: Set<string> = new Set(),
  n = 5,
): Card[] {
  let cands = POOL.filter((c) => !taken.has(c.baseId) && fit(c, pos) === "natural");
  if (cands.length < 12) cands = cands.concat(POOL.filter((c) => !taken.has(c.baseId) && fit(c, pos) === "close"));
  const out: Card[] = [];
  const used = new Set<string>();
  const mine = cands.filter((c) => owned.has(c.id));
  if (mine.length && rand() < 0.6) {
    const c = pickOne(mine, rand);
    out.push(c);
    used.add(c.baseId);
  }
  let guard = 0;
  while (out.length < n && guard++ < 200) {
    const left = cands.filter((c) => !used.has(c.baseId));
    if (!left.length) break;
    const b = rollBand(rand, new Set(left.map(bandOf)));
    const c = pickOne(
      left.filter((x) => bandOf(x) === b),
      rand,
    );
    out.push(c);
    used.add(c.baseId);
  }
  return out.sort((a, b) => b.overall - a.overall);
}

/** A face-down mystery pick: usually a big upgrade, sometimes a promo or icon, sometimes a dud. */
export function mysteryCard(pos: string, taken: Set<string>, rand: () => number = Math.random): Card | undefined {
  let ok = POOL.filter((c) => !taken.has(c.baseId) && fit(c, pos) === "natural");
  if (ok.length < 6) ok = ok.concat(POOL.filter((c) => !taken.has(c.baseId) && fit(c, pos) === "close"));
  const r = rand();
  const band =
    r < 0.12
      ? ok.filter((c) => bandOf(c) === "legend")
      : r < 0.32
        ? ok.filter((c) => c.overall <= 79)
        : ok.filter((c) => c.overall >= 85);
  return pickOne(band.length ? band : ok, rand);
}

/** Captain: five big names, each with a natural slot in the chosen formation. */
export function captainOptions(slots: Slot[], rand: () => number = Math.random): { card: Card; slot: string }[] {
  const big = POOL.filter((c) => c.overall >= 88 && slots.some((s) => fit(c, s.pos) === "natural"));
  const out: { card: Card; slot: string }[] = [];
  const used = new Set<string>();
  const posUsed = new Map<string, number>();
  let guard = 0;
  while (out.length < 5 && guard++ < 300) {
    const c = pickOne(big, rand);
    const s = slots.find((x) => fit(c, x.pos) === "natural")!;
    if (used.has(c.baseId) || (posUsed.get(s.pos) ?? 0) >= 2) continue;
    used.add(c.baseId);
    posUsed.set(s.pos, (posUsed.get(s.pos) ?? 0) + 1);
    out.push({ card: c, slot: s.id });
  }
  return out.sort((a, b) => b.card.overall - a.card.overall);
}

export const randomFormations = (rand: () => number = Math.random) =>
  Object.keys(FORMATIONS)
    .sort(() => rand() - 0.5)
    .slice(0, 3);

/** After a win: three signings, each replacing one of your weaker players with someone better. */
export function signingOptions(slots: Slot[], team: Record<string, Card>, rand: () => number = Math.random) {
  const taken = new Set(Object.values(team).map((c) => c.baseId));
  const weak = [...slots]
    .sort((a, b) => team[a.id].overall - team[b.id].overall)
    .slice(0, 6)
    .sort(() => rand() - 0.5);
  const out: { slot: string; card: Card }[] = [];
  for (const s of weak) {
    if (out.length >= 3) break;
    const cur = team[s.id].overall;
    const better = POOL.filter(
      (c) => !taken.has(c.baseId) && fit(c, s.pos) === "natural" && c.overall >= cur + 2 && c.overall <= cur + 9,
    );
    if (!better.length) continue;
    const c = pickOne(better, rand);
    taken.add(c.baseId);
    out.push({ slot: s.id, card: c });
  }
  return out;
}

/* Rivals */
const RIVALS = [
  "Northbridge Athletic",
  "Real Costa",
  "Sporting Lumen",
  "Olympique Vire",
  "Dynamo Kestrel",
  "AC Varenna",
  "Union Halden",
  "Racing Solano",
  "Ferro Atlântico",
  "FC Brannock",
  "Inter Saverio",
  "Athletic Ormond",
];
export const ROUNDS = ["Round of 16", "Quarter-final", "Semi-final", "Final"] as const;
export const ROUND_RATING = [82, 84, 86, 88]; // fixed difficulty: drafting well actually matters
export const ROUND_SKILL = [0.3, 0.5, 0.7, 0.9]; // AI sharpness in the playable match
export const ENTRY_FEE = 1000;
/** Reward for finishing a run with this many wins (0–4). */
export const LADDER: { coins: number; pack?: string }[] = [
  { coins: 300 },
  { coins: 1200 },
  { coins: 2500, pack: "silver" },
  { coins: 5000, pack: "gold" },
  { coins: 9000, pack: "promo" },
];
export interface Rival {
  name: string;
  formation: string;
  team: Record<string, Card>;
}
export function makeRival(round: number, rand: () => number = Math.random, usedNames: string[] = []): Rival {
  const formation = pickOne(Object.keys(FORMATIONS), rand);
  const slots = FORMATIONS[formation];
  const target = ROUND_RATING[round];
  const team: Record<string, Card> = {};
  const taken = new Set<string>();
  const final = round === 3;
  for (const s of slots) {
    let opts = POOL.filter(
      (c) =>
        !taken.has(c.baseId) &&
        fit(c, s.pos) === "natural" &&
        Math.abs(c.overall - target) <= 2 &&
        (final || c.tier !== "icon"),
    );
    if (!opts.length)
      opts = POOL.filter((c) => !taken.has(c.baseId) && fit(c, s.pos) !== "off" && (final || c.tier !== "icon"))
        .sort((a, b) => Math.abs(a.overall - target) - Math.abs(b.overall - target))
        .slice(0, 4);
    const c = pickOne(opts, rand);
    taken.add(c.baseId);
    team[s.id] = c;
  }
  const name =
    pickOne(
      RIVALS.filter((n) => !usedNames.includes(n)),
      rand,
    ) ?? RIVALS[0];
  return { name: final ? `${name} All-Stars` : name, formation, team };
}

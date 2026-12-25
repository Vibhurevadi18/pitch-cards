/* My XI vs Your XI: eleven cards you own in a 4-3-3, against a friend online or the AI.
   The match is the auction's simulate() fed both XIs and a shared seed, so every device that has
   the same two XIs and seed computes the same score, scorers and highlights. */
import { getCard, type Card } from "./catalog";
import { POOL } from "./draft";
import { FORMATIONS, autoPick, fit, oopPenalty } from "./squad";
import { MGR_LINK, MGR_LINK_MAX, simulate, squadOf, type Bidder, type MatchResult } from "./auction";
import { mulberry32 } from "./rng";
import { MANAGERS, getManager } from "../data/managers";

export const XI_FORMATION = "4-3-3";
export const XI_SLOTS = FORMATIONS[XI_FORMATION];
/** Coins for a win. Online pays more (a real opponent); the AI pays a tenth so it can't be farmed into the economy. */
export const PRIZE = { online: 100_000, ai: 15_000 } as const;
export type Team = Record<string, string>; // slot id → card id (same shape as an auction Bidder's team), plus optional "mgr" → manager id

export const asBidder = (name: string, team: Team): Bidder => ({ name, budget: 0, team });
export const xiSquad = (team: Team) => squadOf(asBidder("", team), XI_FORMATION);
export const isFull = (team: Team) => XI_SLOTS.every((s) => team[s.id]);
export const prizeFor = (online: boolean, won: boolean) => (won ? PRIZE[online ? "online" : "ai"] : 0);
/** Rating a card plays at in a slot (out of position costs rating). */
export const playsAt = (c: Card, pos: string) => c.overall - oopPenalty(c, pos);

/** The remembered XI, minus cards you no longer own (sold, used in an SBC) and repeat players. */
export function cleanXI(team: Team, owned: Set<string>, hired: string[] = []): Team {
  const out: Team = {},
    seen = new Set<string>();
  for (const s of XI_SLOTS) {
    const c = team[s.id] && owned.has(team[s.id]) ? getCard(team[s.id]) : undefined;
    if (c && !seen.has(c.baseId)) {
      out[s.id] = c.id;
      seen.add(c.baseId);
    }
  }
  if (team.mgr && hired.includes(team.mgr)) out.mgr = team.mgr;
  return out;
}

/** Best XI from the cards you own: natural positions first, one version of each player. */
export const autoXI = (cards: Card[]): Team =>
  autoPick(
    XI_SLOTS,
    cards.map((card) => ({ uid: card.id, card })),
  );

/** Put `cardId` in `slot`. If it (or another version of the player) is already in the XI, the two slots swap. */
export function place(team: Team, slot: string, cardId: string): Team {
  const base = getCard(cardId)?.baseId,
    out = { ...team };
  const other = Object.keys(team).find((k) => k !== slot && getCard(team[k])?.baseId === base);
  if (other) {
    if (team[slot]) out[other] = team[slot];
    else delete out[other];
  }
  out[slot] = cardId;
  return out;
}

/** Owned cards for a slot, best first: natural, then related roles, then out of position (with the penalty). */
export function optionsFor(cards: Card[], pos: string) {
  const rank = { natural: 0, close: 1, off: 2 };
  return cards
    .map((c) => ({ c, fit: fit(c, pos), r: playsAt(c, pos) }))
    .sort((a, b) => rank[a.fit] - rank[b.fit] || b.r - a.r);
}

/** A team sent over the network: all 11 slots, real cards, no player twice, a real manager or none. */
export function validTeam(t: unknown): t is Team {
  if (!t || typeof t !== "object") return false;
  const team = t as Record<string, unknown>,
    seen = new Set<string>();
  if ("mgr" in team && !(typeof team.mgr === "string" && getManager(team.mgr))) return false;
  if (Object.keys(team).length !== XI_SLOTS.length + ("mgr" in team ? 1 : 0)) return false;
  for (const s of XI_SLOTS) {
    const id = team[s.id],
      c = typeof id === "string" ? getCard(id) : undefined;
    if (!c || seen.has(c.baseId)) return false;
    seen.add(c.baseId);
  }
  return true;
}

const naturals = new Map<string, Card[]>();
const natural = (pos: string) => {
  if (!naturals.has(pos))
    naturals.set(
      pos,
      POOL.filter((c) => fit(c, pos) === "natural"),
    );
  return naturals.get(pos)!;
};

/** An AI XI rated near `target`, built like a manager would. `skill` (0 to 1, ROUND_SKILL scale) sets how hard it is:
    easy rounds aim a point below, take one random draft and pick a random manager; the hardest aims a point above,
    leans toward shared club/league/nation, keeps the strongest of 24 drafts and hires the best-fit manager (only if you have one). */
export function aiXI(target: number, rand: () => number, managed = false, skill = 1): Team {
  const aim = target + (skill >= 0.9 ? 1 : skill >= 0.5 ? 0 : -1),
    drafts = skill >= 0.9 ? 24 : skill >= 0.7 ? 6 : skill >= 0.5 ? 2 : 1,
    lean = skill >= 0.5;
  const draft = (): Team => {
    const team: Team = {},
      used = new Set<string>(),
      mine: Card[] = [];
    for (const s of XI_SLOTS) {
      let cands = natural(s.pos).filter((c) => !used.has(c.baseId));
      if (!cands.length) cands = POOL.filter((c) => !used.has(c.baseId) && fit(c, s.pos) !== "off");
      let near: Card[] = [];
      for (let d = 1; d <= 30 && !near.length; d++) near = cands.filter((c) => Math.abs(c.overall - aim) <= d);
      const link = (c: Card) =>
        lean
          ? 1 +
            3 * mine.filter((m) => m.club === c.club).length +
            mine.filter((m) => m.league === c.league).length +
            2 * mine.filter((m) => m.nation === c.nation).length
          : 1;
      const pool = near.length
        ? near
        : [cands.reduce((a, b) => (Math.abs(a.overall - aim) <= Math.abs(b.overall - aim) ? a : b))];
      const w = pool.map(link);
      let u = rand() * w.reduce((x, y) => x + y, 0);
      const c = pool.find((_, i) => (u -= w[i]) <= 0) ?? pool[pool.length - 1];
      team[s.id] = c.id;
      used.add(c.baseId);
      mine.push(c);
    }
    return team;
  };
  let team: Team = {},
    top = -Infinity;
  for (let i = 0; i < drafts; i++) {
    const t = draft(),
      str = drafts > 1 ? xiSquad(t).strength : 0;
    if (str > top) {
      top = str;
      team = t;
    }
  }
  if (managed) {
    // a manager is worth his attack and defence plus 0.3 strength per player from his country, capped
    const cards = xiSquad(team).cards,
      worth = (m: (typeof MANAGERS)[number]) =>
        m.atk + m.def + 0.09 * Math.min(MGR_LINK_MAX, cards.filter((c) => c?.nation === m.nation).length * MGR_LINK);
    team.mgr =
      skill >= 0.7
        ? MANAGERS.reduce((b, m) => (worth(m) > worth(b) ? m : b)).id
        : MANAGERS[Math.floor(rand() * MANAGERS.length)].id;
  }
  return team;
}

/** The match: pure function of the two XIs, names and seed. */
export function playXI(
  names: [string, string],
  teams: [Team, Team],
  seed: number,
): { bs: [Bidder, Bidder]; result: MatchResult } {
  const bs: [Bidder, Bidder] = [asBidder(names[0], teams[0]), asBidder(names[1], teams[1])];
  return { bs, result: simulate(bs, XI_FORMATION, mulberry32(seed)) };
}

/** Kick-off order for the line-up face-off: keeper first, strikers last. */
export const DUEL_ORDER = ["gk", "lb", "cb1", "cb2", "rb", "cm1", "cm2", "cm3", "lw", "st", "rw"];

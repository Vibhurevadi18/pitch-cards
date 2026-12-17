/* Combined XI: two clubs, eleven positions, two voters. Each vote is a point for that club. Agree and the player
   takes the shirt 2-0; disagree and it is a 1-1 split. The line-ups come from the clubs, so only votes are state. */
import { DEALT } from "./art";
import type { Card, Tier } from "./catalog";
import { autoPick, fit } from "./squad";
import { DUEL_ORDER, XI_SLOTS } from "./xi";

export type Side = 0 | 1;
export interface Debate {
  game: number;
  names: [string, string];
  clubs: [string, string];
  votes: [Side[], Side[]];
} // votes[voter][round] = club index
export const ROUNDS = DUEL_ORDER.length;
export const ROUND_SLOTS = DUEL_ORDER.map((id) => XI_SLOTS.find((s) => s.id === id)!);

/** Today's squad only: no promo or peak-era versions, so each player appears once. */
const CURRENT = new Set<Tier>(["bronze", "silver", "gold", "rare_gold"]);
const squads = new Map<string, Card[]>();
for (const c of DEALT) if (CURRENT.has(c.tier)) squads.set(c.club, [...(squads.get(c.club) ?? []), c]);

const worth = (c: Card, pos: string) => c.overall + { natural: 12, close: 4, off: -40 }[fit(c, pos)];
/** autoPick fills one slot at a time, so a star can lose his only position to someone who could play elsewhere
    (Raphinha at RW, Yamal left out). Keep moving a starter across to let a better bench player in. */
function bestEleven(cards: Card[]): Record<string, Card> {
  const byId = new Map(cards.map((c) => [c.id, c])),
    xi = autoPick(
      XI_SLOTS,
      cards.map((card) => ({ uid: card.id, card })),
    );
  const team: Record<string, Card> = Object.fromEntries(Object.entries(xi).map(([s, id]) => [s, byId.get(id)!]));
  if (Object.keys(team).length < XI_SLOTS.length) return team;
  for (let moved = true; moved; ) {
    moved = false;
    for (const s of XI_SLOTS)
      for (const t of XI_SLOTS)
        for (const c of cards) {
          if (s === t || Object.values(team).includes(c)) continue;
          const gain = worth(team[s.id], t.pos) + worth(c, s.pos) - worth(team[s.id], s.pos) - worth(team[t.id], t.pos);
          if (gain > 0) {
            team[t.id] = team[s.id];
            team[s.id] = c;
            moved = true;
          }
        }
  }
  return team;
}

/** Club → its best XI, slot id → card. Only clubs that can fill every position with a photographed player. */
export const LINEUPS = new Map<string, Record<string, Card>>();
for (const [club, cards] of squads) {
  const xi = bestEleven(cards);
  if (XI_SLOTS.every((s) => xi[s.id] && fit(xi[s.id], s.pos) !== "off")) LINEUPS.set(club, xi);
}
export const CLUB_NAMES = [...LINEUPS.keys()].sort();

export const newDebate = (clubs: [string, string], names: [string, string], game = 1): Debate => ({
  game,
  names,
  clubs,
  votes: [[], []],
});
/** The two players up for a round, in club order. */
export const pairAt = (d: Debate, round: number) =>
  d.clubs.map((c) => LINEUPS.get(c)![DUEL_ORDER[round]]) as [Card, Card];
export const roundsDone = (d: Debate) => Math.min(d.votes[0].length, d.votes[1].length);
/** One vote. Late or repeated votes change nothing, so a message sent twice is safe, and nobody can run ahead. */
export function vote(d: Debate, voter: Side, round: number, club: Side): Debate {
  if (round >= ROUNDS || d.votes[voter].length !== round || roundsDone(d) !== round) return d;
  const votes: Debate["votes"] = [d.votes[0], d.votes[1]];
  votes[voter] = [...votes[voter], club];
  return { ...d, votes };
}
/** Who won a finished round: a club, or -1 for a split. */
export const resultAt = (d: Debate, round: number): Side | -1 =>
  d.votes[0][round] === d.votes[1][round] ? d.votes[0][round] : -1;
export const score = (d: Debate, rounds = roundsDone(d)) =>
  ([0, 1] as const).map((club) =>
    d.votes.reduce((n, v) => n + v.slice(0, rounds).filter((x) => x === club).length, 0),
  ) as [number, number];
/** What the host may send before both have voted: its own open vote stays out, so a friend can't peek. */
export const sealed = (d: Debate): Debate => ({ ...d, votes: [d.votes[0].slice(0, d.votes[1].length), d.votes[1]] });
/** The AI leans to the higher rating but can be talked into the other one. */
export function aiVote(d: Debate, round: number, rand: () => number): Side {
  const [a, b] = pairAt(d, round);
  return rand() < 1 / (1 + Math.exp((b.overall - a.overall) / 3)) ? 0 : 1;
}
/** A debate from the network has the right shape. */
export function validDebate(x: unknown): x is Debate {
  const d = x as Debate,
    two = (a: unknown): a is unknown[] => Array.isArray(a) && a.length === 2;
  return (
    !!d &&
    typeof d.game === "number" &&
    two(d.names) &&
    d.names.every((n) => typeof n === "string") &&
    two(d.clubs) &&
    d.clubs.every((c) => LINEUPS.has(c)) &&
    d.clubs[0] !== d.clubs[1] &&
    two(d.votes) &&
    d.votes.every((v) => Array.isArray(v) && v.length <= ROUNDS && v.every((n) => n === 0 || n === 1)) &&
    Math.abs(d.votes[0].length - d.votes[1].length) <= 1
  );
}

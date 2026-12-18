/* Pack Battle: both players open the same number of packs, dealt from one shared seed, and the better best-XI wins.
   Sandbox: nothing here reads or writes the store, so no coins or cards leave the mode. */
import { CATALOG, type Card } from "./catalog";
import { PACKS, openPack, type PackDef } from "./packs";
import { mulberry32, hash } from "./rng";
import { FORMATIONS, autoPick, oopPenalty, teamRating } from "./squad";

export const BATTLE_PACK: PackDef = PACKS.find((p) => p.id === "rare")!;
export const BATTLE_PACKS = 5;
export const BATTLE_FORMATION = "4-3-3";

/** Side's packs, a pure function of (seed, side, n): the host shares only the seed, so pulls can't be faked. */
export function dealPacks(seed: number, side: 0 | 1, n = BATTLE_PACKS): Card[][] {
  const rand = mulberry32(hash(`${seed}:${side}`));
  return Array.from({ length: n }, () => openPack(BATTLE_PACK, 0, rand).cards);
}

export interface BattleXI {
  slots: { pos: string; card?: Card; ovr: number }[];
  rating: number;
}
/** Best XI from every pulled card; a card out of position loses rating like everywhere else. */
export function bestBattleXI(cards: Card[], formation = BATTLE_FORMATION): BattleXI {
  const slots = FORMATIONS[formation];
  const pool = cards.map((card, i) => ({ uid: String(i), card }));
  const pick = autoPick(slots, pool);
  const out = slots.map((s) => {
    const card = pick[s.id] === undefined ? undefined : cards[Number(pick[s.id])];
    return {
      pos: s.pos,
      card,
      ovr: card ? card.overall - oopPenalty(card, s.pos) : 0,
    };
  });
  return { slots: out, rating: teamRating(out.map((s) => s.ovr)) };
}

/** 0 or 1 for the winner, -1 for a tie. */
export const battleWinner = (a: number, b: number): -1 | 0 | 1 => (a === b ? -1 : a > b ? 0 : 1);

export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** Hash of every card id and rating: a stale tab with an older catalog would deal and rate differently. */
export const catalogFp = () => hash(CATALOG.all.map((c) => `${c.id}:${c.overall}`).join("|"));

/** Guest-side check of a host seed message: "ok" only for a newer round, a matching catalog and two names. */
export function checkSeed(
  m: { seed: unknown; round: unknown; fp: unknown; names: unknown },
  curRound: number,
  fp = catalogFp(),
): "ok" | "stale" | "mismatch" | "bad" {
  if (!Number.isInteger(m.seed) || !Number.isInteger(m.round) || !Array.isArray(m.names) || m.names.length !== 2)
    return "bad";
  if (m.fp !== fp) return "mismatch";
  return (m.round as number) > curRound ? "ok" : "stale";
}

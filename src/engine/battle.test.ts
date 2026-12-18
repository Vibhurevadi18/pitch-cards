import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { FORMATIONS } from "./squad";
import { BATTLE_PACKS, battleWinner, bestBattleXI, catalogFp, checkSeed, dealPacks } from "./battle";

describe("pack battle", () => {
  it("same seed gives the same pulls, per side; sides and seeds differ", () => {
    const ids = (s: number, side: 0 | 1) =>
      dealPacks(s, side)
        .flat()
        .map((c) => c.id);
    expect(ids(7, 0)).toEqual(ids(7, 0));
    expect(ids(7, 1)).toEqual(ids(7, 1));
    expect(ids(7, 0)).not.toEqual(ids(7, 1));
    expect(ids(7, 0)).not.toEqual(ids(8, 0));
    expect(dealPacks(7, 0)).toHaveLength(BATTLE_PACKS);
  });
  it("picks a full XI of distinct players, best first", () => {
    const cards = dealPacks(3, 0).flat();
    const xi = bestBattleXI(cards);
    expect(xi.slots).toHaveLength(FORMATIONS["4-3-3"].length);
    const ids = xi.slots.map((s) => s.card!.baseId);
    expect(new Set(ids).size).toBe(11);
    // a star dropped into the pool lifts the rating and gets picked
    const star = CATALOG.all.filter((c) => c.positions.includes("ST")).sort((a, b) => b.overall - a.overall)[0];
    const xi2 = bestBattleXI([...cards, star]);
    expect(xi2.slots.some((s) => s.card === star)).toBe(true);
    expect(xi2.rating).toBeGreaterThanOrEqual(xi.rating);
  });
  it("leaves a slot empty rather than inventing a player", () => {
    expect(bestBattleXI(dealPacks(3, 0).flat().slice(0, 5)).slots.filter((s) => !s.card).length).toBe(6);
  });
  it("higher rating wins; equal is a tie", () => {
    expect(battleWinner(80, 79)).toBe(0);
    expect(battleWinner(79, 80)).toBe(1);
    expect(battleWinner(80, 80)).toBe(-1);
  });
  it("guest takes only newer rounds from a host on the same catalog", () => {
    const m = (round: number, fp = catalogFp(), names: unknown = ["a", "b"]) => ({ seed: 1, round, fp, names });
    expect(checkSeed(m(0), -1)).toBe("ok");
    expect(checkSeed(m(1), 0)).toBe("ok");
    expect(checkSeed(m(0), 1)).toBe("stale");
    expect(checkSeed(m(1), 1)).toBe("stale");
    expect(checkSeed(m(1, catalogFp() + 1), 0)).toBe("mismatch");
    expect(checkSeed(m(1, catalogFp(), ["a"]), 0)).toBe("bad");
  });
});

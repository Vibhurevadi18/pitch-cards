import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { FAMOUS_LEGENDS, nextLot, type Bidder } from "./auction";
import { bandOf } from "./draft";
import { getCard } from "./catalog";
import { mulberry32 } from "./rng";

describe("auction lots", () => {
  it("every famous legend is a real legend card", () => {
    const legends = new Set(CATALOG.all.filter((c) => bandOf(c) === "legend").map((c) => c.name));
    expect([...FAMOUS_LEGENDS].filter((n) => !legends.has(n))).toEqual([]);
  });
  it("Team of the Year cards are stars, not legends", () => {
    for (const c of CATALOG.all.filter((c) => c.tier === "toty")) expect(bandOf(c)).toBe("star");
  });
  it("lots lean to famous clubs and only famous legends come up, rarely", () => {
    const empty = (): Bidder => ({ name: "t", budget: 30000, team: {} });
    const rand = mulberry32(7);
    let legends = 0,
      big = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      const c = getCard(nextLot([empty(), empty()], "4-3-3", new Set(), rand)!.cardId)!;
      if (bandOf(c) === "legend") {
        legends++;
        expect(FAMOUS_LEGENDS.has(c.name)).toBe(true);
      }
      if (
        [
          "Real Madrid",
          "Barcelona",
          "Manchester City",
          "Manchester United",
          "Liverpool",
          "Arsenal",
          "Chelsea",
          "Tottenham Hotspur",
        ].includes(c.club)
      )
        big++;
    }
    expect(legends / N).toBeLessThan(0.15);
    expect(big / N).toBeGreaterThan(0.45);
  });
});

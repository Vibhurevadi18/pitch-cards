import { describe, expect, it } from "vitest";
import { highlights, manOfTheMatch, momentum, penStory, playerRatings, type HEvent } from "./highlights";
import { simulate, type Bidder } from "./auction";
import { CATALOG } from "./catalog";
import { FORMATIONS, fit } from "./squad";
import { mulberry32 } from "./rng";

function bidder(name: string, lo: number, hi: number, used: Set<string>): Bidder {
  const team: Record<string, string> = {};
  for (const s of FORMATIONS["4-3-3"]) {
    const c = CATALOG.base.find(
      (c) => !used.has(c.baseId) && fit(c, s.pos) === "natural" && c.overall >= lo && c.overall <= hi,
    )!;
    used.add(c.baseId);
    team[s.id] = c.id;
  }
  return { name, budget: 0, team };
}
const used = new Set<string>();
const bs: [Bidder, Bidder] = [bidder("A", 84, 99, used), bidder("B", 78, 88, used)];

describe("highlights", () => {
  it("tell exactly the simulated result, deterministically, with real players", () => {
    const ids = new Set([...Object.values(bs[0].team), ...Object.values(bs[1].team)]);
    for (let seed = 1; seed < 80; seed++) {
      const r = simulate(bs, "4-3-3", mulberry32(seed)),
        tl = highlights(bs, "4-3-3", r);
      const goals = tl.filter((e) => e.kind === "goal");
      expect(goals.map((e) => [e.side, e.min, e.who])).toEqual(r.goals.map((g) => [g.side, g.min, g.cardId]));
      expect(tl).toEqual(highlights(bs, "4-3-3", r));
      for (const e of tl) {
        expect(ids.has(e.who)).toBe(true);
        if (e.by) expect(ids.has(e.by)).toBe(true);
        expect(e.min).toBeGreaterThanOrEqual(1);
        expect(e.min).toBeLessThanOrEqual(90);
      }
      // a scored penalty is immediately followed by its goal
      tl.forEach((e, i) => {
        if (e.kind === "pen" && e.pen === "goal") {
          expect(tl[i + 1].kind).toBe("goal");
          expect(tl[i + 1].who).toBe(e.who);
        }
      });
      for (let i = 1; i < tl.length; i++) expect(tl[i].min).toBeGreaterThanOrEqual(tl[i - 1].min);
    }
  });
  it("penalty picks never change the outcome", () => {
    for (const d of ["L", "C", "R"] as const)
      for (const taker of [true, false])
        for (const salt of [0, 1]) {
          const s = penStory("saved", d, taker, salt);
          expect(s.shot).toBe(s.dive);
          const g = penStory("goal", d, taker, salt);
          expect(g.shot).not.toBe(g.dive);
          expect(taker ? g.shot : g.dive).toBe(d);
        }
  });
  it("rates all 22; man of the match is the top rating", () => {
    const r = simulate(bs, "4-3-3", mulberry32(4)),
      rs = playerRatings(bs, "4-3-3", r, highlights(bs, "4-3-3", r));
    expect(rs).toHaveLength(22);
    for (const x of rs) {
      expect(x.r).toBeGreaterThanOrEqual(3);
      expect(x.r).toBeLessThanOrEqual(10);
    }
    expect(manOfTheMatch(rs).r).toBe(Math.max(...rs.map((x) => x.r)));
  });
  it("momentum swings to whoever just scored and fades", () => {
    const g = (side: 0 | 1): HEvent => ({ min: 10, side, kind: "goal", who: "x", text: "" });
    expect(momentum([g(0)], 11)).toBeGreaterThan(0.4);
    expect(momentum([g(1)], 11)).toBeLessThan(-0.4);
    expect(momentum([g(0)], 30)).toBe(0);
  });
});

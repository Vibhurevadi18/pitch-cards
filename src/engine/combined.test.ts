import { describe, expect, it } from "vitest";
import {
  CLUB_NAMES,
  LINEUPS,
  ROUNDS,
  aiVote,
  newDebate,
  pairAt,
  resultAt,
  roundsDone,
  score,
  sealed,
  validDebate,
  vote,
} from "./combined";
import { mulberry32 } from "./rng";

const d0 = () => newDebate(["Arsenal", "Real Madrid"], ["A", "B"]);
describe("combined XI", () => {
  it("every club on offer fills eleven positions with different, photographed players of that club", () => {
    expect(CLUB_NAMES.length).toBeGreaterThanOrEqual(8);
    for (const [club, xi] of LINEUPS) {
      const cards = Object.values(xi);
      expect(new Set(cards.map((c) => c.name)).size, club).toBe(11);
      expect(
        cards.every((c) => c.club === club),
        club,
      ).toBe(true);
    }
  });
  it("a star is not benched because a team-mate took his only position", () => {
    const b = LINEUPS.get("Barcelona")!;
    expect(b.rw.name).toBe("Lamine Yamal");
    expect(b.lw.name).toBe("Raphinha");
  });
  it("agreeing is 2-0, a split is 1-1, and the full debate is worth 22", () => {
    let d = vote(vote(d0(), 0, 0, 1), 1, 0, 1);
    expect(score(d)).toEqual([0, 2]);
    expect(resultAt(d, 0)).toBe(1);
    d = vote(vote(d, 0, 1, 0), 1, 1, 1);
    expect(score(d)).toEqual([1, 3]);
    expect(resultAt(d, 1)).toBe(-1);
    const rand = mulberry32(5);
    for (let i = 2; i < ROUNDS; i++) d = vote(vote(d, 1, i, aiVote(d, i, rand)), 0, i, 0);
    expect(roundsDone(d)).toBe(ROUNDS);
    expect(score(d)[0] + score(d)[1]).toBe(22);
    expect(vote(d, 0, ROUNDS, 0)).toBe(d);
  });
  it("repeated, late and early votes change nothing", () => {
    const d = vote(d0(), 0, 0, 0);
    expect(vote(d, 0, 0, 1)).toBe(d);
    expect(vote(d, 0, 1, 1)).toBe(d);
    expect(vote(d, 1, 3, 1)).toBe(d);
  });
  it("the host's open vote is never sent", () => {
    const d = vote(d0(), 0, 0, 1);
    expect(sealed(d).votes).toEqual([[], []]);
    expect(sealed(vote(d, 1, 0, 0)).votes).toEqual([[1], [0]]);
  });
  it("the AI leans to the better player without always picking them", () => {
    const d = d0(),
      round = [...Array(ROUNDS).keys()].find((i) => pairAt(d, i)[0].overall !== pairAt(d, i)[1].overall)!;
    const [a, b] = pairAt(d, round),
      better = a.overall > b.overall ? 0 : 1,
      rand = mulberry32(1);
    const n = Array.from({ length: 600 }, () => aiVote(d, round, rand)).filter((v) => v === better).length;
    expect(n).toBeGreaterThan(320);
    expect(n).toBeLessThan(600);
  });
  it("bad network data is rejected", () => {
    const d = d0();
    expect(validDebate(d)).toBe(true);
    expect(validDebate(JSON.parse(JSON.stringify(vote(d, 1, 0, 1))))).toBe(true);
    for (const bad of [
      null,
      {},
      { ...d, clubs: ["Arsenal", "Nowhere FC"] },
      { ...d, clubs: ["Arsenal", "Arsenal"] },
      { ...d, votes: [[2], []] },
      { ...d, votes: [[0, 0], []] },
      { ...d, names: ["A"] },
    ])
      expect(validDebate(bad)).toBe(false);
  });
});

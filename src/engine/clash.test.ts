import { describe, expect, it } from "vitest";
import type { Card } from "./catalog";
import { mulberry32 } from "./rng";
import { makeRival, draftOptions, captainOptions, signingOptions } from "./draft";
import { FORMATIONS } from "./squad";
import { newClash, makeClashTeam, aiActions, resolveTurn, lanePowers, canPlace, type ClashState } from "./clash";

function play(st: ClashState, rand: () => number, noise0 = 0.35, noise1 = 0.35) {
  let turns = 0;
  while (!st.over && turns++ < 20) {
    const a = aiActions(st, 0, rand, noise0),
      b = aiActions(st, 1, rand, noise1);
    resolveTurn(st, a, b, rand);
  }
  return [st.sides[0].goals, st.sides[1].goals];
}

describe("clash engine", () => {
  it("plays 6 turns, lively scores, strength matters", () => {
    const rand = mulberry32(9);
    let goals = 0,
      strong = 0,
      draws = 0,
      evenA = 0,
      evenGoals = 0;
    const N = 150;
    const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const s = makeRival(3, rand),
        w = makeRival(0, rand);
      const g = play(
        newClash(makeClashTeam("S", s.formation, s.team), makeClashTeam("W", w.formation, w.team), rand),
        rand,
      );
      goals += g[0] + g[1];
      if (g[0] > g[1]) strong++;
      const e1 = makeRival(2, rand),
        e2 = makeRival(2, rand);
      const h = play(
        newClash(makeClashTeam("A", e1.formation, e1.team), makeClashTeam("B", e2.formation, e2.team), rand),
        rand,
      );
      if (h[0] === h[1]) draws++;
      if (h[0] > h[1]) evenA++;
      evenGoals += h[0] + h[1];
    }
    console.log(
      "CLASH avg goals",
      goals / N,
      "strong win",
      strong / N,
      "even draws",
      draws / N,
      "evenA",
      evenA / N,
      "evenGoals",
      evenGoals / N,
      "ms/game",
      (Date.now() - t0) / (2 * N),
    );
    expect(goals / N).toBeGreaterThan(1.5);
    expect(goals / N).toBeLessThan(8);
    expect(strong / N).toBeGreaterThan(0.6);
  });
  it("smart play beats random play", () => {
    const rand = mulberry32(4);
    let smart = 0;
    const N = 80;
    for (let i = 0; i < N; i++) {
      const a = makeRival(2, rand),
        b = makeRival(2, rand);
      const st = newClash(makeClashTeam("A", a.formation, a.team), makeClashTeam("B", b.formation, b.team), rand);
      const g = play(st, rand, 0.2, 50);
      if (g[0] > g[1]) smart++;
    }
    console.log("CLASH smart vs noisy", smart / N);
    expect(smart / N).toBeGreaterThan(0.5);
  });
  it("respects tempo and lane caps", () => {
    const rand = mulberry32(2);
    const a = makeRival(1, rand),
      b = makeRival(1, rand);
    const st = newClash(makeClashTeam("A", a.formation, a.team), makeClashTeam("B", b.formation, b.team), rand);
    const acts = aiActions(st, 0, rand);
    const spent = acts.reduce((s, x) => s + st.sides[0].hand.find((c) => c.uid === x.uid)!.cost, 0);
    expect(spent).toBeLessThanOrEqual(3);
    expect(canPlace(st, 0, [], st.sides[0].hand[0].uid, 0)).toBe(st.sides[0].hand[0].cost <= 3);
    resolveTurn(st, acts, []);
    expect(lanePowers(st, 0).total.length).toBe(2);
  });
  it("draft gives 5 distinct options for every slot of every formation", () => {
    const rand = mulberry32(5);
    for (const [f, slots] of Object.entries(FORMATIONS)) {
      expect(captainOptions(slots, rand).length, f).toBe(5);
      const taken = new Set<string>();
      const team: Record<string, Card> = {};
      for (const s of slots) {
        const o = draftOptions(s.pos, taken, rand);
        expect(o.length, f + s.pos).toBe(5);
        expect(new Set(o.map((c) => c.baseId)).size).toBe(5);
        taken.add(o[0].baseId);
        team[s.id] = o[4];
      }
      expect(signingOptions(slots, team, rand).length).toBeGreaterThan(0);
    }
  });
});

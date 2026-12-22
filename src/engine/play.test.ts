import { expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { FORMATIONS } from "./squad";
import { auctionReducer, newAuction, validAction, type AState, type Bidder } from "./auction";
import { chances, flight, glove, golden, outcome, reach, ring, strike, toResult } from "./play";
import { mulberry32 } from "./rng";

const F = "4-3-3";
const xi = (name: string, from: number): Bidder => ({
  name,
  budget: 0,
  team: Object.fromEntries(
    FORMATIONS[F].map((s) => [
      s.id,
      CATALOG.all.filter((c) => c.positions[0] === s.pos)[from]?.id ?? CATALOG.all[from].id,
    ]),
  ),
});
const bs: [Bidder, Bidder] = [xi("A", 0), xi("B", 3)];
const by = (k: string, dir: number) =>
  [...CATALOG.all].sort((a, b) => dir * (((a.attrs as never)[k] ?? 0) - ((b.attrs as never)[k] ?? 0)));

it("deals ten chances in time order, always against the other side's keeper", () => {
  const cs = chances(bs, F, mulberry32(4));
  expect(cs).toHaveLength(10);
  expect(cs.map((c) => c.min)).toEqual(cs.map((c) => c.min).sort((a, b) => a - b));
  for (const c of [...cs, ...golden(bs, F, 0, mulberry32(1))]) {
    expect(c.keeper.positions[0]).toBe("GK");
    expect(c.shooter.positions[0]).not.toBe("GK");
  }
});
it("a better card really plays better", () => {
  const f = by("finishing", -1),
    k = by("gkReflexes", -1),
    d = by("gkDiving", -1);
  expect(ring(f[0], 1)).toBeLessThan(ring(f[f.length - 1], 1));
  expect(ring(f[0], 1)).toBeLessThan(ring(f[0], 0));
  expect(reach(k[0])).toBeGreaterThan(reach(k[300]));
  expect(glove(d[0])).toBeGreaterThan(glove(d[300]));
  expect(flight(f[0], 5)).toBeLessThan(flight(f[0], 0));
});
it("judges goals, saves, the post and misses", () => {
  const at = { x: 0, y: 0.35 };
  expect(outcome({ x: 0.9, y: 0.2 }, at, 0.45)).toBe("goal");
  expect(outcome({ x: 0.2, y: 0.4 }, at, 0.45)).toBe("saved");
  expect(outcome({ x: 1.03, y: 0.2 }, at, 0.45)).toBe("post");
  expect(outcome({ x: 0, y: 1.3 }, at, 0.45)).toBe("wide");
  const rand = mulberry32(2);
  for (let i = 0; i < 200; i++) {
    const p = strike({ x: 0, y: 0.5 }, 0.2, rand);
    expect(Math.hypot(p.x, p.y - 0.5)).toBeLessThanOrEqual(0.2001);
  }
});
it("a played match replaces the simulated one and fixes the series, but never from the network", () => {
  const setup = {
    names: ["A", "B"],
    budget: 1,
    formation: F,
    bidding: "live",
    nominate: "random",
    reset: 8000,
  } as never;
  const sim = { score: [0, 2], goals: [], winner: 1, strength: [80, 80] } as never;
  const st: AState = { ...newAuction(setup, 0), stage: "squads", bidders: bs, result: sim, wins: [0, 1] };
  const goals = [{ side: 0 as const, min: 5, cardId: Object.values(bs[0].team)[0] }];
  const result = toResult({ goals, shots: [5, 5], onTarget: [3, 2] }, [80, 80]);
  const n = auctionReducer(st, { type: "played", result }, 0);
  expect(n.result).toMatchObject({ score: [1, 0], winner: 0 });
  expect(n.wins).toEqual([1, 0]);
  expect(validAction({ type: "played", result })).toBe(false);
});

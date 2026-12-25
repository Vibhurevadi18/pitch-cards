import { expect, it } from "vitest";
import { squadOf } from "./auction";
import { bandOf } from "./draft";
import { five, Kick } from "./kick";
import { drawLucky, edge, FORMATION, isRare, LINES, luckyBidder, luckyPay, MAX_GAP, respin, strengthOf } from "./lucky";
import { POS_GROUP } from "./ratings";
import { mulberry32 } from "./rng";

const N = 400,
  draws = Array.from({ length: N }, (_, s) => drawLucky(mulberry32(s), s % 8));
const all = (d: (typeof draws)[number]) => [...d.sides[0], ...d.sides[1]];

it("deals keeper, defender, two midfielders, forward to both sides, nobody twice", () => {
  for (const d of draws) {
    for (const f of d.sides) expect(f.map((c) => POS_GROUP[c.positions[0]])).toEqual([...LINES]);
    expect(new Set(all(d).map((c) => c.baseId)).size).toBe(10);
  }
  expect(drawLucky(mulberry32(7))).toEqual(drawLucky(mulberry32(7)));
});
it("is fair, and leans your way while you have no streak", () => {
  const gap = (d: (typeof draws)[number]) => strengthOf(d.sides[0]) - strengthOf(d.sides[1]);
  draws.forEach((d, s) => expect(Math.abs(gap(d) - edge(s % 8))).toBeLessThanOrEqual(1));
  const fresh = draws.filter((_, s) => s % 8 === 0).map(gap);
  expect(Math.min(...fresh)).toBeGreaterThan(0);
});
it("is exciting: legends turn up often but not always, and draws differ", () => {
  const rate = (f: (d: (typeof draws)[number]) => boolean) => draws.filter(f).length / N;
  const legend = rate((d) => d.sides[0].some((c) => bandOf(c) === "legend")),
    rare = rate((d) => d.sides[0].some(isRare));
  expect(legend).toBeGreaterThan(0.35);
  expect(legend).toBeLessThan(0.6);
  expect(rare).toBeLessThan(0.8);
  expect(new Set(draws.flatMap((d) => d.sides[0].map((c) => c.baseId))).size).toBeGreaterThan(150);
});
it("leaves out recent players", () => {
  const first = all(draws[0]).map((c) => c.baseId);
  for (let s = 0; s < 50; s++)
    for (const c of all(drawLucky(mulberry32(s), 0, first))) expect(first).not.toContain(c.baseId);
});
it("re-spins one slot, once, and stays fair", () => {
  draws.forEach((d, s) => {
    const slot = s % 5,
      r = respin(d, slot, mulberry32(s + 999));
    expect(r.sides[1]).toBe(d.sides[1]);
    r.sides[0].forEach((c, i) =>
      i === slot ? expect(c.baseId).not.toBe(d.sides[0][i].baseId) : expect(c).toBe(d.sides[0][i]),
    );
    expect(POS_GROUP[r.sides[0][slot].positions[0]]).toBe(LINES[slot]);
    expect(new Set(all(r).map((c) => c.baseId)).size).toBe(10);
    expect(Math.abs(strengthOf(r.sides[0]) - strengthOf(r.sides[1]))).toBeLessThanOrEqual(MAX_GAP);
    expect(respin(r, (slot + 1) % 5, mulberry32(1))).toBe(r);
  });
});
it("the match gets exactly the five, in order", () => {
  for (const d of draws)
    for (const f of d.sides) {
      const b = luckyBidder("You", f);
      expect(squadOf(b, FORMATION).cards.filter(Boolean)).toHaveLength(5);
      // the better midfielder goes first
      const [gk, back, m1, m2, front] = f,
        mids = m2.overall > m1.overall ? [m2, m1] : [m1, m2],
        got = five(b, FORMATION);
      expect([got[0], got[1], got[4]].map((c) => c.id)).toEqual([gk, back, front].map((c) => c.id));
      expect(got.slice(2, 4).map((c) => c.overall)).toEqual(mids.map((c) => c.overall));
      expect(new Set(got.map((c) => c.id))).toEqual(new Set(f.map((c) => c.id)));
    }
  const k = new Kick(draws[0].sides, mulberry32(1), [0.5, 0.5]);
  for (let i = 0; i < 600; i++) k.step(1 / 60, [null, null]);
  expect(k.time).toBeGreaterThan(0);
});
it("always pays less than the auction", () => {
  expect([1, 2, 5, 50].map((s) => luckyPay(true, s))).toEqual([3000, 3500, 5000, 5000]);
  expect(luckyPay(false, 0)).toBe(1000);
});

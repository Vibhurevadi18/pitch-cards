import { expect, it } from "vitest";
import { mulberry32 } from "./rng";
import {
  CATS,
  MISS,
  SLOTS,
  autoName,
  candidates,
  newDuel,
  pick,
  problem,
  roundsDone,
  total,
  validDuel,
  winner,
  type CatId,
  type Duel,
} from "./showdown";

const play = (seed: number, cat: CatId = "speed") => {
  const r = mulberry32(seed);
  let d: Duel = newDuel(cat, ["A", "B"], r);
  for (let i = 0; i < SLOTS.length; i++) for (const s of [0, 1] as const) d = pick(d, s, i, autoName(d, s, r));
  return d;
};
it("every game can be finished, whatever the prompts", () => {
  for (let s = 0; s < 200; s++) {
    const d = play(s, (Object.keys(CATS) as CatId[])[s % 4]);
    expect(roundsDone(d)).toBe(6);
    expect(validDuel(JSON.parse(JSON.stringify(d)))).toBe(true);
    expect(winner(d)).toBe(Math.sign(total(d, 1) - total(d, 0)) === 1 ? 1 : total(d, 0) === total(d, 1) ? -1 : 0);
  }
});
it("rejects the wrong country, repeats, unknown names and playing ahead", () => {
  const d = newDuel("speed", ["A", "B"], mulberry32(3)),
    p = d.prompts[0],
    good = candidates(p)[0].name;
  const wrong = candidates({ line: p.line, nation: d.prompts[1].nation })[0];
  if (wrong) expect(problem(d, 0, wrong.name)).toContain(p.nation);
  expect(problem(d, 0, "Nobody")).not.toBe("");
  expect(pick(d, 0, 0, "Nobody")).toBe(d);
  const one = pick(d, 0, 0, good);
  expect(one.picks[0]).toEqual([good]);
  expect(pick(one, 0, 1, candidates(d.prompts[1])[0].name)).toBe(one); // rival hasn't picked yet
  expect(validDuel({ ...d, picks: [["Nobody"], []] })).toBe(false);
  expect(validDuel({ ...d, cat: "toString" })).toBe(false);
});
it("no answer is an empty slot worth 0, and the game goes on", () => {
  let d = newDuel("speed", ["A", "B"], mulberry32(5));
  const n = candidates(d.prompts[0])[0].name;
  d = pick(pick(d, 0, 0, MISS), 1, 0, n);
  expect(roundsDone(d)).toBe(1);
  expect(total(d, 0)).toBe(0);
  expect(winner(d)).toBe(1);
  d = pick(pick(d, 0, 1, MISS), 1, 1, MISS);
  expect(roundsDone(d)).toBe(2);
  expect(validDuel(JSON.parse(JSON.stringify(d)))).toBe(true);
});

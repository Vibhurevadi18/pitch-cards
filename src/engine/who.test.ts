import { expect, it } from "vitest";
import { ROUNDS, endRound, guess, isOver, newRace, score, validRace, winner } from "./who";

const start = () => newRace(["A", "B"], () => 0.3);
it("first right answer takes the round, and a late or repeated one changes nothing", () => {
  const r = start(),
    won = guess(r, 1, 0, r.players[0]);
  expect(won.results).toEqual([1]);
  expect(guess(won, 0, 0, r.players[0])).toBe(won);
  const miss = guess(r, 0, 0, "Nobody");
  expect(miss.wrong[0]).toEqual(["Nobody"]);
  expect(guess(miss, 0, 0, "nobody")).toBe(miss);
});
it("three wrong each ends the round with no winner; one side out does not", () => {
  let r = start();
  for (const g of ["x1", "x2", "x3", "x4"]) r = guess(r, 0, 0, g);
  expect(r.wrong[0]).toHaveLength(3);
  expect(guess(r, 0, 0, r.players[0])).toBe(r);
  expect(r.results).toEqual([]);
  for (const g of ["x1", "x2", "x3"]) r = guess(r, 1, 0, g);
  expect(r.results).toEqual([-1]);
  expect(r.wrong).toEqual([[], []]);
});
it("plays five different players, then stops; a rematch brings new ones", () => {
  let r = start();
  expect(new Set(r.players).size).toBe(ROUNDS);
  for (let i = 0; i < ROUNDS; i++) r = i < 2 ? guess(r, 0, i, r.players[i]) : endRound(r, i, i === 2 ? 1 : -1);
  expect(isOver(r)).toBe(true);
  expect([score(r, 0), score(r, 1), winner(r)]).toEqual([2, 1, 0]);
  expect(endRound(r, ROUNDS, 1)).toBe(r);
  expect(newRace(r.names, () => 0, 2, r.players).players.some((p) => r.players.includes(p))).toBe(false);
});
it("rejects broken network states", () => {
  const r = start();
  expect(validRace(JSON.parse(JSON.stringify(r)))).toBe(true);
  for (const bad of [
    null,
    {},
    { ...r, players: ["Nobody", ...r.players.slice(1)] },
    { ...r, results: [2] },
    { ...r, wrong: [[]] },
  ])
    expect(validRace(bad)).toBe(false);
});

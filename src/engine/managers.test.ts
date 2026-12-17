import { expect, it } from "vitest";
import { MANAGERS } from "../data/managers";
import { mulberry32 } from "./rng";
import { aiXI, cleanXI, playXI, validTeam, xiSquad } from "./xi";
import { useGame } from "../store";

const team = aiXI(84, mulberry32(1)),
  rival = aiXI(84, mulberry32(2));
const goals = (a: typeof team, b: typeof team) => {
  let f = 0,
    g = 0;
  for (let s = 0; s < 1500; s++) {
    const r = playXI(["A", "B"], [a, b], s).result;
    f += r.score[0];
    g += r.score[1];
  }
  return [f, g];
};

it("attacking managers score more, defensive ones concede less", () => {
  const [f, g] = goals(team, rival);
  expect(goals({ ...team, mgr: "flick" }, rival)[0]).toBeGreaterThan(f * 1.08);
  expect(goals({ ...team, mgr: "mourinho" }, rival)[1]).toBeLessThan(g * 0.95);
});
it("a manager never changes the player rating, and his countrymen add at most 1.5 strength", () => {
  for (const m of MANAGERS) {
    const a = xiSquad(team),
      b = xiSquad({ ...team, mgr: m.id });
    expect(b.rating).toBe(a.rating);
    expect(b.strength - a.strength).toBeLessThanOrEqual(1.51);
  }
});
it("the network check takes a real manager or none, nothing else", () => {
  expect(validTeam(team)).toBe(true);
  expect(validTeam({ ...team, mgr: "klopp" })).toBe(true);
  expect(validTeam({ ...team, mgr: "nobody" })).toBe(false);
  expect(validTeam({ ...team, extra: "klopp" })).toBe(false);
});
it("hiring charges once, needs the coins, and an unhired manager is dropped", () => {
  const g = useGame.getState();
  g.set({ coins: 25_000, managers: [], xi: {} });
  expect(g.hire("guardiola")).toBe(false);
  expect(g.hire("scaloni")).toBe(true);
  expect(g.hire("scaloni")).toBe(true);
  expect(useGame.getState().coins).toBe(5_000);
  expect(useGame.getState().xi.mgr).toBe("scaloni");
  expect(cleanXI({ mgr: "klopp" }, new Set(), ["scaloni"]).mgr).toBeUndefined();
});

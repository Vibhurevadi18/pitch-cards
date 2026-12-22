import { expect, it } from "vitest";
import { auctionReducer, newAuction, validAction, type AState, type Bidder } from "./auction";
import { CATALOG, type Card } from "./catalog";
import { fours, Kick, LX, LZ, rival, type Stick } from "./kick";
import { mulberry32 } from "./rng";
import { FORMATIONS } from "./squad";

const pos = (p: string, from: number) =>
  CATALOG.all.filter((c) => c.positions[0] === p).sort((a, b) => b.overall - a.overall)[from];
const team = (from: number): Card[] => ["GK", "CB", "CM", "ST"].map((p) => pos(p, from));
const play = (a: Card[], b: Card[], seed: number, skill: [number, number] = [0.5, 0.5]) => {
  const k = new Kick([a, b], mulberry32(seed), skill);
  let n = 0;
  while (k.phase !== "over" && n++ < 60 * 300) {
    k.step(1 / 60, [null, null]);
    if (
      !(
        Math.abs(k.ball.x) < LX + 3 &&
        Math.abs(k.ball.z) <= LZ &&
        k.men.every((m) => Math.abs(m.x) <= LX && Math.abs(m.z) <= LZ)
      )
    )
      throw new Error("off the pitch");
  }
  return k;
};
it("matches end, stay on the pitch, and have a lively but believable number of goals", () => {
  let goals = 0,
    shots = 0,
    left = 0;
  for (let s = 0; s < 40; s++) {
    const k = play(team(5), team(5), s);
    expect(k.phase).toBe("over");
    goals += k.score[0] + k.score[1];
    shots += k.shots[0] + k.shots[1];
    left += k.score[0] - k.score[1];
    expect(k.goals).toHaveLength(k.score[0] + k.score[1]);
  }
  console.log(`goals/match ${goals / 40}, shots ${shots / 40}, side bias ${left / 40}`);
  expect(goals / 40).toBeGreaterThan(2);
  expect(goals / 40).toBeLessThan(9);
  expect(Math.abs(left / 40)).toBeLessThan(1.2);
});
it("better signings and a smarter rival both win more", () => {
  let stars = 0,
    smart = 0;
  for (let s = 0; s < 40; s++) {
    const a = play(team(1), team(60), s).score,
      b = play(team(5), team(5), s, [1, 0]).score;
    stars += a[0] - a[1];
    smart += b[0] - b[1];
  }
  console.log(`stars +${stars / 40}, smart +${smart / 40}`);
  expect(stars).toBeGreaterThan(0);
  expect(smart).toBeGreaterThan(0);
});
it("a stick moves your man, Pass finds a mate and Shoot shoots", () => {
  let k = new Kick([team(5), team(5)], mulberry32(1));
  while (k.owner !== 3) k = new Kick([team(5), team(5)], Math.random);
  const st = (p: Partial<Stick>): [Stick, null] => [
    { x: 0, z: 0, sprint: false, pass: false, shoot: false, ...p },
    null,
  ];
  for (let i = 0; i < 60; i++) k.step(1 / 60, st({}));
  const x = k.men[3].x;
  k.step(1 / 60, st({ z: 1 }));
  for (let i = 0; i < 6; i++) k.step(1 / 60, st({ x: -1 }));
  expect(k.men[3].x).toBeLessThan(x);
  k.step(1 / 60, st({ pass: true, x: -1 }));
  expect(k.owner).toBe(-1);
  expect(k.men[k.active[0]].side).toBe(0);
  k.owner = 3;
  for (let i = 0; i < 20; i++) k.step(1 / 60, st({ shoot: true }));
  if (k.owner === 3) {
    k.step(1 / 60, st({}));
    expect(k.shots[0]).toBeGreaterThan(0);
  }
});
it("picks four different signings, and a played match replaces the simulated one but never from the network", () => {
  const F = "4-3-3",
    xi = (name: string, from: number): Bidder => ({
      name,
      budget: 0,
      team: Object.fromEntries(FORMATIONS[F].map((s, i) => [s.id, pos(s.pos, from + i).id])),
    }),
    bs: [Bidder, Bidder] = [xi("A", 0), xi("B", 3)],
    four = fours(bs[0], F);
  expect(new Set(four.map((c) => c.id)).size).toBe(4);
  expect(four[0].positions[0]).toBe("GK");
  const setup = {
      names: ["A", "B"],
      budget: 1,
      formation: F,
      bidding: "live",
      nominate: "random",
      reset: 8000,
    } as never,
    sim = { score: [0, 2], goals: [], winner: 1, strength: [80, 80] } as never,
    st: AState = { ...newAuction(setup, 0), stage: "squads", bidders: bs, result: sim, wins: [0, 1] },
    k = play(four, fours(bs[1], F), 3),
    result = k.result([80, 80]),
    n = auctionReducer(st, { type: "played", result }, 0);
  expect(n.result).toEqual(result);
  expect(n.wins[result.winner]).toBe(1);
  expect(validAction({ type: "played", result })).toBe(false);
});
it("a so-so player usually wins at first, and a long streak brings a real fight", () => {
  // reacts four times a second, chases the ball, runs at goal, shoots inside 9 m, passes when crowded
  const run = (streak: number) => {
    let won = 0;
    const goals = [0, 0];
    for (let seed = 0; seed < 30; seed++) {
      const k = new Kick([team(5), team(5)], mulberry32(seed), [0.55, rival(streak)]),
        st: Stick = { x: 0, z: 0, sprint: false, pass: false, shoot: false };
      for (let n = 1, hold = 0; k.phase !== "over" && n < 12000; n++) {
        st.pass = false;
        if (hold) st.shoot = --hold > 0;
        else if (n % 15 === 0) {
          const i = k.active[0],
            m = k.men[i],
            mine = k.owner === i,
            dx = (mine ? LX : k.ball.x) - m.x,
            dz = (mine ? 0 : k.ball.z) - m.z,
            d = Math.hypot(dx, dz) || 1,
            crowd = Math.min(...k.men.slice(5).map((o) => Math.hypot(o.x - m.x, o.z - m.z)));
          st.x = dx / d;
          st.z = dz / d;
          st.sprint = !mine || crowd > 2;
          if (mine && d < 9) {
            hold = 20;
            st.shoot = true;
          } else if (mine && crowd < 1.6 && Math.sin(n) > 0) st.pass = true;
        }
        k.step(1 / 60, [st, null]);
      }
      goals[0] += k.score[0] / 30;
      goals[1] += k.score[1] / 30;
      if (k.score[0] > k.score[1]) won++;
    }
    console.log(`streak ${streak}: won ${won}/30, ${goals.map((g) => g.toFixed(1)).join("-")}`);
    return won / 30;
  };
  const first = run(0),
    third = run(3),
    late = run(7);
  expect(first).toBeGreaterThan(0.55);
  expect(third).toBeGreaterThan(0.25);
  expect(late).toBeLessThan(first);
});

import { expect, it } from "vitest";
import { auctionReducer, newAuction, validAction, type AState, type Bidder } from "./auction";
import { CATALOG, type Card } from "./catalog";
import {
  five,
  GOAL,
  hitOf,
  Kick,
  LASTS,
  LX,
  LZ,
  POWERS,
  rival,
  SIZE,
  SWING,
  TRICKS,
  type Power,
  type Stick,
} from "./kick";
import { mulberry32 } from "./rng";
import { FORMATIONS } from "./squad";

const pos = (p: string, from: number) =>
  CATALOG.all.filter((c) => c.positions[0] === p).sort((a, b) => b.overall - a.overall)[from];
const team = (from: number): Card[] => ["GK", "CB", "CM", "CAM", "ST"].map((p) => pos(p, from));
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
  while (k.owner !== 4) k = new Kick([team(5), team(5)], Math.random);
  const st = (p: Partial<Stick>): [Stick, null] => [
    { x: 0, z: 0, sprint: false, pass: false, shoot: false, ...p },
    null,
  ];
  for (let i = 0; i < 60; i++) k.step(1 / 60, st({}));
  const x = k.men[4].x;
  k.step(1 / 60, st({ z: 1 }));
  for (let i = 0; i < 6; i++) k.step(1 / 60, st({ x: -1 }));
  expect(k.men[4].x).toBeLessThan(x);
  k.step(1 / 60, st({ pass: true, x: -1 }));
  expect(k.owner).toBe(-1);
  expect(k.men[k.active[0]].side).toBe(0);
  k.owner = 4;
  for (let i = 0; i < 20; i++) k.step(1 / 60, st({ shoot: true }));
  if (k.owner === 4) {
    k.step(1 / 60, st({}));
    expect(k.shots[0]).toBeGreaterThan(0);
  }
});
it("picks five different signings, and a played match replaces the simulated one but never from the network", () => {
  const F = "4-3-3",
    xi = (name: string, from: number): Bidder => ({
      name,
      budget: 0,
      team: Object.fromEntries(FORMATIONS[F].map((s, i) => [s.id, pos(s.pos, from + i).id])),
    }),
    bs: [Bidder, Bidder] = [xi("A", 0), xi("B", 3)],
    xs = five(bs[0], F);
  expect(new Set(xs.map((c) => c.id)).size).toBe(5);
  expect(xs[0].positions[0]).toBe("GK");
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
    k = play(xs, five(bs[1], F), 3),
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
            crowd = Math.min(...k.men.slice(SIZE + 1).map((o) => Math.hypot(o.x - m.x, o.z - m.z)));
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
      // level: a shoot-out, and that is anybody's
      won += k.score[0] > k.score[1] ? 1 : k.score[0] === k.score[1] ? 0.5 : 0;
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

const AIR = ["volley", "header", "bicycle", "diving", "scorpion"],
  DT = 1 / 60,
  still: Stick = { x: 0, z: 0, sprint: false, pass: false, shoot: false };
/** Play is on, side 0's front man has it at x, z and everybody else is out of the way. */
const scene = (seed: number, x = 0, z = 0, skill: [number, number] = [0.5, 0.5]) => {
  const k = new Kick([team(5), team(5)], mulberry32(seed * 7919 + 13), skill);
  for (let n = 0; n < 60; n++) k.step(DT, [still, null]);
  k.men.forEach((m, i) => {
    if (m.role) Object.assign(m, { x: -16 + i, z: i % 2 ? 11 : -11, vx: 0, vz: 0, stun: 0 });
  });
  Object.assign(k.men[4], { x, z, dir: 0 });
  Object.assign(k.ball, { x: x + 0.5, z });
  k.owner = 4;
  k.to = -1;
  k.active = [4, 9];
  return k;
};
const run = (k: Kick, secs: number, st: (n: number) => Partial<Stick> = () => ({})) => {
  const beats: string[] = [];
  for (let n = 0; n < secs * 60; n++) {
    k.step(DT, [{ ...still, ...st(n) }, null]);
    beats.push(...k.beats);
  }
  return beats;
};
/** Goals from 200 goes at the same thing. */
const tries = (go: (k: Kick) => void, x: number, z: number, secs = 1.5) => {
  let goals = 0;
  for (let s = 0; s < 200; s++) {
    const k = scene(s, x, z);
    go(k);
    run(k, secs);
    goals += k.score[0];
  }
  return goals / 200;
};
const give = (k: Kick, kind: Power, side: 0 | 1 = 0) => {
  const m = k.men[side * SIZE + 4];
  k.pickups = [{ kind, x: m.x, z: m.z, t: 0 }];
  k.step(DT, [still, null]);
};

it("power-ups drop early, in fair places, are taken by both sides and run out", () => {
  const took = [0, 0],
    kinds = new Set<Power>();
  for (let s = 0; s < 40; s++) {
    const k = new Kick([team(5), team(5)], mulberry32(s * 31));
    let first = 0;
    while (k.phase !== "over") {
      k.step(DT, [null, null]);
      if (k.pickups.length && !first) first = k.time;
      expect(k.pickups.length).toBeLessThan(3);
      for (const g of k.pickups) {
        expect(g.t).toBeLessThan(9);
        expect(LX - Math.abs(g.x)).toBeGreaterThan(3);
      }
      if (k.beats.includes("power")) {
        took[k.got!.side]++;
        kinds.add(k.got!.kind);
      }
    }
    expect(first).toBeGreaterThan(7);
    expect(first).toBeLessThan(9);
  }
  expect(kinds.size).toBe(POWERS.length);
  expect(Math.min(...took) / Math.max(...took)).toBeGreaterThan(0.6);
  for (const kind of POWERS) {
    const k = scene(1);
    give(k, kind);
    expect(k.beats).toContain("power");
    expect(k.powers[0][kind]).toBe(LASTS[kind]);
    run(k, LASTS[kind] + 0.1);
    expect(!!k.powers[0][kind]).toBe(kind === "rocket" && k.shots[0] === 0);
  }
});
it("rocket lights one shot, wide grows only the goal you attack", () => {
  let k = scene(1, 5);
  give(k, "rocket");
  k.shoot(4, 0.5, 0.5);
  expect([k.hot, k.how, k.powers[0].rocket]).toEqual([true, "star", undefined]);
  k = scene(1);
  give(k, "wide");
  expect(k.goalHalf(0)).toBeGreaterThan(GOAL + 1);
  expect(k.goalHalf(1)).toBe(GOAL);
  // the same ball, just outside the usual post
  const roll = (wide: boolean) => {
    const j = scene(1);
    if (wide) give(j, "wide");
    j.owner = -1;
    Object.assign(j.ball, { x: LX - 1, z: GOAL + 0.7, y: 1, vx: 20, vy: 0, vz: 0 });
    run(j, 0.2);
    return j.score[0];
  };
  expect([roll(false), roll(true)]).toEqual([0, 1]);
});
it("turbo is faster, freeze stops rivals until it ends or the next kick-off", () => {
  const dash = (kind?: Power) => {
    const k = scene(1, -10);
    if (kind) give(k, kind);
    const x = k.men[4].x;
    run(k, 1.5, () => ({ x: 1, sprint: true }));
    return k.men[4].x - x;
  };
  expect(dash("turbo")).toBeGreaterThan(dash() * 1.1);
  const k = scene(1);
  give(k, "freeze");
  const at = k.men.slice(SIZE + 1).map((m) => m.x);
  run(k, 2);
  k.men.slice(SIZE + 1).forEach((m, i) => expect(Math.abs(m.x - at[i])).toBeLessThan(0.3));
  run(k, 1.5);
  expect(k.men.slice(SIZE + 1).some((m, i) => Math.abs(m.x - at[i]) > 0.5)).toBe(true);
  k.powers[0].freeze = 2;
  k.owner = -1;
  Object.assign(k.ball, { x: LX - 0.3, z: 2.2, y: 2, vx: 25, vy: 0, vz: 0 });
  run(k, 2.8);
  expect(k.score[0]).toBe(1);
  expect(k.powers[0].freeze).toBeUndefined();
});
it("a giant cannot be slid, and the magnet bends a loose ball", () => {
  const slid = (big: boolean) => {
    const k = scene(1);
    if (big) give(k, "giant");
    Object.assign(k.men[9], { x: 1.6, z: 0, dir: Math.PI, slide: 0.38 });
    return run(k, 0.4).includes("tackle");
  };
  expect([slid(false), slid(true)]).toEqual([true, false]);
  const loose = (kind?: Power) => {
    const k = scene(1);
    if (kind) give(k, kind);
    k.owner = -1;
    Object.assign(k.ball, { x: -3, z: 3, vx: 7, vz: 0 });
    run(k, 0.3);
    return k.ball.z;
  };
  expect(loose("magnet")).toBeLessThan(loose() - 0.2);
});
it("a gold shot beats a normal one, and nothing always scores", () => {
  const gold = tries((k) => k.shoot(4, 0.7, 0.8, true), LX - 10, 1),
    plain = tries((k) => k.shoot(4, 0.7, 0.8), LX - 10, 1),
    close = tries((k) => k.shoot(4, 0.7, 0.8, true), LX - 6, 1),
    chip = tries(
      (k) => {
        k.men[SIZE].x = LX - 2.8;
        run(k, 1 / 60, () => ({ x: 1, lob: true }));
      },
      LX - 7,
      1,
    );
  console.log(`gold ${gold}, plain ${plain}, close ${close}, chip ${chip}`);
  expect(gold).toBeGreaterThan(plain + 0.05);
  for (const v of [gold, plain, close, chip]) expect(v).toBeLessThan(0.95);
});
it("a lob can be hit first time, and a through ball reaches the runner", () => {
  let goals = 0,
    reached = 0;
  const how = new Set<string>();
  for (let s = 0; s < 150; s++) {
    let k = scene(s, LX - 7, 8);
    Object.assign(k.men[2], { x: LX - 9 + (s % 5), z: -2 + (s % 3) });
    for (const b of run(k, 2, (n) => ({ z: n < 2 ? -1 : 0, lob: n === 1, shoot: n === 15 })))
      if (AIR.includes(b)) how.add(b);
    goals += k.score[0];
    k = scene(s, -6, 0);
    Object.assign(k.men[2], { x: -2, z: 4 });
    k.step(DT, [{ ...still, x: 1, z: 0.6, through: true }, null]);
    const to = k.to;
    for (let n = 0; n < 150 && k.owner < 0; n++) k.step(DT, [still, null]);
    if (k.owner === to && to === 2 && k.men[to].x > 0) reached++;
  }
  console.log(`lob goals ${goals}/150, ${[...how]}; through ${reached}/150`);
  expect(goals).toBeGreaterThan(15);
  expect(goals).toBeLessThan(130);
  expect(how.size).toBeGreaterThan(1);
  expect(reached).toBeGreaterThan(120);
});
it("a dash has to be waited for, and a poke needs a man who has settled on it", () => {
  const k = scene(1, -15);
  expect(run(k, 2, () => ({ x: 1, burst: true })).filter((b) => b === "burst")).toHaveLength(1);
  // charging, then passing, leaves nothing behind
  const j = scene(1);
  run(j, 0.3, () => ({ shoot: true }));
  expect(j.charge[0]).toBeGreaterThan(0);
  run(j, 1 / 60, () => ({ shoot: true, pass: true }));
  expect([j.charge[0], j.aim[0]]).toEqual([0, 0]);
  // buttons pressed while the keeper has it do not floor your own man
  const g = scene(1);
  g.owner = 0;
  g.men[0].think = 5;
  run(g, 0.1, (n) => ({ shoot: n % 2 === 0 }));
  expect(g.men[4].slide + g.men[4].stun).toBe(0);
});
it("a man builds up to a sprint, turns at once when slow, and plants a foot when fast", () => {
  const k = scene(1, -15);
  k.owner = -1;
  const m = k.men[4],
    v = () => Math.hypot(m.vx, m.vz),
    go = (secs: number, st: Partial<Stick>) => {
      for (let n = 0; n < secs * 60; n++) {
        // the ball hangs over him, so he stays the man on the stick
        Object.assign(k.ball, { x: m.x, z: m.z, y: 6, vx: 0, vy: 0, vz: 0 });
        k.step(DT, [{ ...still, ...st }, null]);
      }
    };
  go(0.08, { x: 1, sprint: true });
  expect(m.vx).toBeGreaterThan(1);
  const early = v();
  go(1.4, { x: 1, sprint: true });
  expect(v()).toBeGreaterThan(early * 2);
  expect(v()).toBeGreaterThan(7);
  expect(v()).toBeLessThan(10.5);
  go(0.08, { z: 1, sprint: true });
  expect(m.vz).toBeGreaterThan(0.8);
  go(0.6, { x: 1, sprint: true });
  const x = m.x;
  go(0.1, { x: -1, sprint: true });
  expect(m.x).toBeGreaterThan(x);
  go(0.6, { x: -1, sprint: true });
  expect(m.vx).toBeLessThan(-3);
  go(0.6, {});
  expect(v()).toBeLessThan(0.1);
});
it("a jump clears a slide, and the higher man wins the header", () => {
  const slide = (jump: boolean) => {
    const k = scene(1);
    Object.assign(k.men[9], { x: 2.6, z: 0, dir: Math.PI, slide: 0.38 });
    const star = k.star[0],
      beats = run(k, 0.4, (n) => ({ jump: jump && n === 0 }));
    return [beats.includes("tackle"), beats.includes("skill"), k.star[0] > star, k.owner === 4];
  };
  expect(slide(false)).toEqual([true, false, false, false]);
  expect(slide(true)).toEqual([false, true, true, true]);
  const k = scene(1);
  let top = 0;
  for (let n = 0; n < 60; n++) {
    k.step(DT, [{ ...still, jump: n === 0 }, null]);
    top = Math.max(top, k.men[4].y);
  }
  expect(top).toBeGreaterThan(0.55);
  expect(top).toBeLessThan(1.05);
  expect(k.men[4].y).toBe(0);
  // both under a dropping ball: one is up, the other mistimes it
  let won = 0;
  for (let s = 0; s < 40; s++) {
    const j = scene(s, 0, 0);
    Object.assign(j.men[4], { x: -0.4, y: 0.7, vy: 0.5 });
    Object.assign(j.men[9], { x: 0.4, z: 0, y: 0.25, vy: -2 });
    j.owner = -1;
    Object.assign(j.ball, { x: 0, z: 0, y: 2.15, vx: 0, vy: -1, vz: 0 });
    if (run(j, 0.05).includes("header") && j.men[4].act === "header") won++;
  }
  expect(won).toBeGreaterThan(35);
});
it("a ball in the air is hit the way it falls", () => {
  const hit = (x: number, y: number, m: object = {}, marked = false) =>
    hitOf({ x, y, z: 0, vy: -3 }, { side: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, dir: 0, ...m }, marked);
  expect(hit(0.5, 1.1)).toBe("volley");
  expect(hit(0.5, 1.1, { dir: Math.PI })).toBe("bicycle");
  expect(hit(-0.5, 1.1, { dir: Math.PI, side: 1 })).toBe("volley");
  expect([hit(0.5, 1.8), hit(0.5, 1.8, {}, true), hit(0.5, 2.5, { y: 0.7 })]).toEqual([undefined, "header", "header"]);
  expect([hit(1.4, 1), hit(1.4, 1, { vx: 7 })]).toEqual([undefined, "diving"]);
  expect([hit(-0.6, 1.3), hit(-0.6, 0.8)]).toEqual([undefined, "scorpion"]);
  expect(hit(3, 1)).toBeUndefined();
});
it("a thin squad still puts out who it has, each man once", () => {
  const F = "4-3-3",
    side = (n: number): Bidder => ({
      name: "A",
      budget: 0,
      team: Object.fromEntries(
        FORMATIONS[F]
          .filter((s) => s.pos !== "GK")
          .slice(0, n)
          .map((s, i) => [s.id, pos(s.pos, i).id]),
      ),
    });
  for (const n of [0, 1, 3, 7]) {
    const xs = five(side(n), F);
    expect(xs).toHaveLength(Math.min(5, n));
    expect(new Set(xs.map((c) => c.id)).size).toBe(xs.length);
  }
});
it("the scorer runs off, then stops to celebrate", () => {
  const k = scene(1);
  k.owner = -1;
  Object.assign(k.ball, { x: LX - 0.3, z: 2.2, y: 2, vx: 25, vy: 0, vz: 0 });
  run(k, 0.7);
  const m = k.men[k.scorer];
  expect([k.phase, Math.hypot(m.vx, m.vz) > 2]).toEqual(["goal", true]);
  run(k, 1.4);
  expect([k.phase, Math.hypot(m.vx, m.vz) < 0.2]).toEqual(["goal", true]);
});
/** Side 0's front man shapes up: runs with `go`, holds Shoot until `c`, and lets go. */
const strike = (seed: number, x: number, z: number, go: (n: number) => Partial<Stick>, c = 0.5) => {
  const k = scene(seed, x, z),
    beats: string[] = [];
  for (let n = 0; n < 70 && !k.shots[0]; n++) {
    k.step(DT, [{ ...still, ...go(n), shoot: n > 12 && k.charge[0] < c && !k.men[4].act }, null]);
    beats.push(...k.beats);
  }
  return { k, beats };
};
it("each ground shot comes from its own situation, and a plain run at goal gives a plain one", () => {
  const cases: [string, Parameters<typeof strike>][] = [
    ["curler", [1, LX - 10, 7, () => ({ x: 0.4, z: -0.9 })]],
    ["trivela", [1, LX - 9, -1, (n) => (n < 13 ? { x: 0.4, z: 0.9 } : { x: 0.6, z: -0.8 })]],
    ["knuckle", [1, LX - 19, 0, () => ({ x: 1 }), 0.7]],
    ["rabona", [1, LX - 8, -4, (n) => (n < 13 ? { x: 0.4, z: -0.9 } : { x: 0.6, z: 0.8 })]],
    ["backheel", [1, LX - 5, 0, () => ({ x: -0.5 })]],
    ["panenka", [1, LX - 8, 0, (n) => ({ x: 0.3, lob: n === 25 })]],
  ];
  for (const [act, args] of cases) {
    const { k, beats } = strike(...args);
    expect(beats, act).toContain(act);
    expect([k.how, k.men[4].act], act).toEqual([act, act]);
    // the leg is on its way before the ball goes, and swings once
    expect(beats.indexOf("kick"), act).toBeGreaterThan(beats.indexOf(act));
    expect(beats.filter((b) => b === act)).toHaveLength(1);
    expect(k.men[4].kick).toBeLessThan(SWING[act as "curler"] - 0.05);
  }
  const { k, beats } = strike(1, LX - 10, 0, () => ({ x: 1 }));
  expect([k.how, k.men[4].act, beats.includes("kick")]).toEqual([undefined, undefined, true]);
});
it("bending shots bend, and still end up where they were aimed", () => {
  for (const act of ["curler", "trivela", "knuckle", "rabona"] as const)
    for (const side of [0, 1] as const) {
      let off = 0,
        bow = 0;
      for (let s = 0; s < 40; s++) {
        const k = new Kick([team(5), team(5)], () => 0.5), // no error at all
          sg = side ? -1 : 1,
          i = side * SIZE + 4;
        run(k, 1);
        k.men.forEach((m, j) => j !== i && Object.assign(m, { x: -sg * (LX - 1), z: LZ - 1 - j }));
        const z = 6 - s * 0.1;
        Object.assign(k.men[i], { x: sg * (LX - 10), z });
        Object.assign(k.ball, { x: sg * (LX - 10), z });
        k.owner = i;
        k.shoot(i, 0.55, -0.8, false, act);
        const a = Math.atan2(k.ball.vz, sg * k.ball.vx);
        while (sg * k.ball.x < LX - 0.4) {
          k.step(DT, [null, null]);
          bow = Math.max(bow, Math.abs(z + Math.tan(a) * (sg * k.ball.x - LX + 10) - k.ball.z));
        }
        off = Math.max(off, Math.abs(k.ball.z - -0.8 * (GOAL - 0.4)));
      }
      expect(off, act).toBeLessThan(0.45);
      expect(bow, act).toBeGreaterThan(0.3);
    }
});
it("each trick has its moment, beats a man or loses the ball, and wears off", () => {
  const go = (seed: number, st: Partial<Stick>, foe?: object, again = false) => {
    const k = scene(seed, 0, 0);
    Object.assign(k.men[4], { vx: 6 });
    if (foe) Object.assign(k.men[9], { x: 1.4, z: 0, dir: Math.PI, ...foe });
    if (again) (k as unknown as { seen: Map<unknown, string> }).seen.set(k.men[9], "nutmeg");
    k.step(DT, [{ ...still, sprint: true, ...st }, null]);
    return { k, b: [...k.beats] };
  };
  const cases = [
    ["nutmeg", { x: 1, burst: true }, {}],
    ["stepover", { x: 1, burst: true }, { x: 3 }],
    ["elastico", { z: 1, burst: true }, {}],
    ["roulette", { x: -1, burst: true }, {}],
    ["rainbow", { x: 1, jump: true }, {}],
  ] as const;
  for (const [t, st, foe] of cases) {
    let won = 0,
      lost = 0,
      wise = 0;
    for (let s = 0; s < 100; s++) {
      const { k, b } = go(s, st, foe);
      expect(b, t).toContain(t);
      if (b.includes("skill")) won++;
      if (b.includes("tackle")) lost++;
      else expect([k.men[4].trick, k.men[4].tricking]).toEqual([t, TRICKS[t]]);
      if (go(s, st, foe, true).b.includes("skill")) wise++;
      run(k, TRICKS[t] + 0.05, () => ({ x: 1 }));
      expect([k.men[4].trick, k.men[4].tricking], t).toEqual([undefined, 0]);
    }
    if (t === "stepover") continue; // too far off to fool anybody yet
    expect(won, t).toBeGreaterThan(40);
    expect(won, t).toBeLessThan(97);
    expect(lost, t).toBeGreaterThan(1);
    if (t === "nutmeg") expect(wise).toBeLessThan(won - 20);
  }
  // nobody about: just a dash
  expect(go(1, { x: 1, burst: true }).b).toEqual(["burst"]);
  // over his head and on to it
  let ran = 0;
  for (let s = 0; s < 40; s++) {
    const { k, b } = go(s, { x: 1, jump: true }, {});
    if (!b.includes("skill")) continue;
    run(k, 1.6, () => ({ x: 1, sprint: true }));
    if (k.owner === 4) ran++;
  }
  expect(ran).toBeGreaterThan(15);
});
it("wild thumbs never break it, and every trick and every hit in the air turns up", () => {
  const seen = new Set<string>();
  for (let s = 0; s < 60; s++) {
    const r = mulberry32(s + 500),
      k = new Kick([team(s % 8), team((s * 3) % 40)], mulberry32(s), [1, r()]),
      st: Stick = { ...still },
      B = ["shoot", "pass", "lob", "burst", "jump", "through", "star", "press"] as const;
    for (let n = 0; k.phase !== "over" && n < 60 * 200; n++) {
      if (n % 7 === 0) Object.assign(st, { x: r() * 2 - 1, z: r() * 2 - 1, sprint: r() < 0.7 });
      for (const b of B) st[b] = b === "shoot" ? (n % 7 ? st.shoot : r() < 0.6) : r() < 0.02;
      k.step(DT, [s % 3 ? st : null, s % 4 ? null : st]);
      for (const b of k.beats) seen.add(b);
      const { x, y, z, vx, vy, vz, spin } = k.ball;
      if (![x, y, z, vx, vy, vz, spin, ...k.men.flatMap((m) => [m.x, m.z, m.y, m.dir, m.kick])].every(Number.isFinite))
        throw new Error(`NaN in ${s} at ${n}`);
      if (y > 12) throw new Error("into the clouds");
    }
    expect(k.phase).toBe("over");
  }
  // a scorpion is rarer than that, so he gets one laid on
  const k = scene(1, LX - 6, 0);
  Object.assign(k.men[4], { armed: 1 });
  k.owner = -1;
  k.to = 4;
  Object.assign(k.ball, { x: LX - 9.6, z: 0, y: 1.5, vx: 5, vy: 3.5, vz: 0 });
  for (const b of run(k, 1)) seen.add(b);
  for (const a of [...AIR, ...Object.keys(TRICKS)]) expect([...seen], a).toContain(a);
});

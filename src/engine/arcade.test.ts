import { describe, expect, it } from "vitest";
import { newArcade, step, MATCH_SECONDS, type ArcadeState, type Input, type ArcadeTeam, W, H } from "./arcade";
import { CATALOG } from "./catalog";
import { FORMATIONS, fit } from "./squad";
import { mulberry32 } from "./rng";

function team(name: string, lo: number, hi: number, f = "4-3-3"): ArcadeTeam {
  const used = new Set<string>(); const t: ArcadeTeam["team"] = {};
  for (const s of FORMATIONS[f]) { const c = CATALOG.base.find((c) => !used.has(c.baseId) && fit(c, s.pos) === "natural" && c.overall >= lo && c.overall <= hi)!; used.add(c.baseId); t[s.id] = c; }
  return { name, formation: f, team: t };
}
/** A simple bot standing in for the human: run at goal, shoot when close, pass under pressure, chase when defending. */
function bot(st: ArcadeState, rand: () => number): Input {
  const me = st.ps[st.controlled]; const b = st.ball; const has = b.owner === st.controlled;
  if (has) {
    const dx = W - me.x, dy = H / 2 - me.y; const d = Math.hypot(dx, dy);
    const press = st.ps.some((p) => p.t === 1 && Math.hypot(p.x - me.x, p.y - me.y) < 3);
    return { mx: dx / d, my: dy / d, sprint: true, shoot: d < 22 && rand() < 0.08, pass: press && rand() < 0.15, through: false, switch: false };
  }
  const dx = b.x - me.x, dy = b.y - me.y; const d = Math.hypot(dx, dy) || 1;
  return { mx: dx / d, my: dy / d, sprint: true, shoot: d < 1.8 && rand() < 0.1, pass: false, through: false, switch: false };
}
function play(home: ArcadeTeam, away: ArcadeTeam, skill: number, seed: number) {
  const rand = mulberry32(seed); let st = newArcade(home, away, skill); let n = 0;
  while (!st.over && n++ < 60 * (MATCH_SECONDS + 30)) st = step(st, bot(st, rand), 1 / 60, rand);
  return st;
}

describe("arcade match", () => {
  const good = team("Good", 84, 99), avg = team("Avg", 78, 83);
  it("plays a full match to full time with sane scores and stats", () => {
    const scores: number[] = []; const shots: number[] = [];
    for (let s = 1; s <= 12; s++) {
      const st = play(good, avg, 0.5, s);
      expect(st.over).toBe(true);
      expect(st.goals.length).toBe(st.score[0] + st.score[1]);
      scores.push(st.score[0] + st.score[1]); shots.push(st.stats.shots[0] + st.stats.shots[1]);
      for (const p of st.ps) { expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true); }
    }
    const avgGoals = scores.reduce((a, b) => a + b, 0) / scores.length, avgShots = shots.reduce((a, b) => a + b, 0) / shots.length;
    console.log("avg goals", avgGoals.toFixed(2), "avg shots", avgShots.toFixed(1), scores.join(","));
    expect(avgShots).toBeGreaterThan(4);
    expect(avgGoals).toBeGreaterThan(0.5); expect(avgGoals).toBeLessThan(12);
  }, 30000); // simulates several full matches: slow on CI runners
  it("both teams get the ball", () => {
    const st = play(avg, avg, 0.5, 3);
    expect(st.stats.poss[0]).toBeGreaterThan(10); expect(st.stats.poss[1]).toBeGreaterThan(10);
  });
});

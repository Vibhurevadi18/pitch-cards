import { describe, expect, it } from "vitest";
import { liveReducer, newLive, playOut, type LTeam } from "./live";
import { CATALOG } from "./catalog";
import { FORMATIONS, fit } from "./squad";
import { mulberry32 } from "./rng";

function team(name: string, lo: number, hi: number): LTeam {
  const used = new Set<string>(); const t: Record<string, string> = {};
  for (const s of FORMATIONS["4-3-3"]) { const c = CATALOG.base.find((c) => !used.has(c.baseId) && fit(c, s.pos) === "natural" && c.overall >= lo && c.overall <= hi)!; used.add(c.baseId); t[s.id] = c.id; }
  return { name, formation: "4-3-3", team: t };
}

describe("live match", () => {
  const strong = team("Strong", 84, 99), weak = team("Weak", 78, 83);
  it("always finishes, knockouts always have a winner", () => {
    for (let s = 1; s < 60; s++) {
      const st = playOut(newLive([strong, weak], [true, true], true, mulberry32(s)), mulberry32(s + 1000));
      expect(st.phase).toBe("done"); expect(st.winner === 0 || st.winner === 1).toBe(true);
      if (st.score[0] === st.score[1]) expect(st.penScore![0]).not.toBe(st.penScore![1]);
    }
  });
  it("the better team usually wins, but not always", () => {
    let wins = 0; for (let s = 1; s <= 300; s++) if (playOut(newLive([strong, weak], [true, true], true, mulberry32(s)), mulberry32(s + 7)).winner === 0) wins++;
    expect(wins).toBeGreaterThan(170); expect(wins).toBeLessThan(290);
    console.log("strong team win rate", wins / 300);
  });
  it("has 6 key moments with three options each", () => {
    const st = newLive([strong, weak], [true, true], true, mulberry32(3));
    expect(st.schedule.filter((c) => c.key)).toHaveLength(3);
    const done = playOut(st, mulberry32(4));
    expect(done.keyCount).toBe(6);
    // two humans: calls alternate between the players
    let st2 = newLive([strong, weak], [false, false], true, mulberry32(8)); const who: number[] = []; let now = 0;
    st2 = liveReducer(st2, { type: "start", now }, mulberry32(1));
    for (let i = 0; i < 5000 && st2.phase !== "done"; i++) {
      now += 300;
      if (st2.phase === "moment") { who.push(st2.moment!.decider); st2 = liveReducer(st2, { type: "choose", side: st2.moment!.decider, opt: "jockey", now }, mulberry32(i)); }
      else if (st2.phase === "half") { st2 = liveReducer(st2, { type: "tactic", side: 0, t: "balanced", now }); st2 = liveReducer(st2, { type: "tactic", side: 1, t: "balanced", now }); }
      else st2 = liveReducer(st2, { type: "tick", now }, mulberry32(i));
    }
    expect(who).toEqual([0, 1, 0, 1, 0, 1]);
  });
});

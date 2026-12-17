import { beforeEach, describe, expect, it } from "vitest";
import { CATALOG, getCard } from "./catalog";
import { POOL } from "./draft";
import { fit } from "./squad";
import { highlights } from "./highlights";
import { mulberry32 } from "./rng";
import {
  PRIZE,
  XI_SLOTS,
  aiXI,
  autoXI,
  cleanXI,
  isFull,
  place,
  playXI,
  playsAt,
  validTeam,
  xiSquad,
  type Team,
} from "./xi";
import { useGame } from "../store";

const natural = (pos: string) => POOL.filter((c) => fit(c, pos) === "natural")[0];
/** A plain full XI: the n-th natural player for every slot. */
const teamOf = (n: number): Team => {
  const t: Team = {},
    used = new Set<string>();
  for (const s of XI_SLOTS) {
    const c = POOL.filter((x) => fit(x, s.pos) === "natural" && !used.has(x.baseId))[n];
    t[s.id] = c.id;
    used.add(c.baseId);
  }
  return t;
};

describe("picking an XI", () => {
  it("auto-pick fills all 11 slots, nobody out of position, one version of each player", () => {
    const owned = CATALOG.all.filter((_, i) => i % 7 === 0);
    const t = autoXI(owned);
    expect(isFull(t)).toBe(true);
    const cards = Object.values(t).map((id) => getCard(id)!);
    expect(new Set(cards.map((c) => c.baseId)).size).toBe(11);
    for (const s of XI_SLOTS) expect(fit(getCard(t[s.id])!, s.pos), s.pos).not.toBe("off");
    expect(cards.every((c) => owned.includes(c))).toBe(true);
  });
  it("auto-pick takes the better of two strikers, and beats the XI with the worse one", () => {
    const base = teamOf(0),
      taken = new Set(Object.values(base).map((id) => getCard(id)!.baseId));
    const st = POOL.filter((c) => c.positions.length === 1 && c.positions[0] === "ST" && !taken.has(c.baseId)).sort(
      (a, b) => a.overall - b.overall,
    );
    const lo = st[0],
      hi = st[st.length - 1],
      rest = Object.entries(base)
        .filter(([k]) => k !== "st")
        .map(([, id]) => getCard(id)!);
    const t = autoXI([lo, hi, ...rest]);
    expect(t.st).toBe(hi.id);
    expect(xiSquad(t).rating).toBeGreaterThan(xiSquad({ ...base, st: lo.id }).rating);
  });
  it("with exactly 11 players of the wrong shape, everyone still gets a slot (out of position)", () => {
    const strikers = POOL.filter((c) => c.positions[0] === "ST")
      .filter((c, i, a) => a.findIndex((x) => x.baseId === c.baseId) === i)
      .slice(0, 11);
    const t = autoXI(strikers);
    expect(isFull(t)).toBe(true);
    expect(xiSquad(t).rating).toBeLessThan(Math.max(...strikers.map((c) => c.overall)));
  });
  it("out of position costs rating: 10 outfield, 25 when gloves are swapped; related roles are free", () => {
    const cb = natural("CB"),
      gk = natural("GK");
    expect(playsAt(cb, "CB")).toBe(cb.overall);
    expect(playsAt(cb, "ST")).toBe(cb.overall - 10);
    expect(playsAt(cb, "GK")).toBe(cb.overall - 25);
    expect(playsAt(gk, "ST")).toBe(gk.overall - 25);
    const t = teamOf(0),
      keeper = getCard(t.gk)!,
      off = { ...t, gk: cb.id, cb1: keeper.id }; // keeper and centre-back swapped
    expect(xiSquad(off).rating).toBeLessThan(xiSquad(t).rating);
  });
  it("placing a player already in the XI swaps the two slots", () => {
    const t = teamOf(0);
    const s = place(t, "cm1", t.cm2);
    expect(s.cm1).toBe(t.cm2);
    expect(s.cm2).toBe(t.cm1);
    const partial = { ...t };
    delete partial.cm3;
    const m = place(partial, "cm3", t.cm1);
    expect(m.cm3).toBe(t.cm1);
    expect(m.cm1).toBeUndefined();
  });
  it("the remembered XI drops cards you no longer own", () => {
    const t = teamOf(0),
      owned = new Set(Object.values(t));
    owned.delete(t.st);
    const c = cleanXI(t, owned);
    expect(Object.keys(c)).toHaveLength(10);
    expect(c.st).toBeUndefined();
  });
  it("network teams are checked: 11 real cards, no player twice", () => {
    const t = teamOf(0);
    expect(validTeam(t)).toBe(true);
    expect(validTeam({ ...t, st: "not-a-card" })).toBe(false);
    expect(validTeam({ ...t, st: t.lw })).toBe(false);
    const short = { ...t };
    delete short.gk;
    expect(validTeam(short)).toBe(false);
    expect(validTeam({ ...t, extra: t.gk })).toBe(false);
    expect(validTeam(null)).toBe(false);
    expect(validTeam("x")).toBe(false);
  });
  it("the AI XI lands near your rating", () => {
    for (const target of [75, 78, 81, 84, 88, 91, 94])
      for (let i = 0; i < 5; i++) {
        const t = aiXI(target, mulberry32(target * 100 + i));
        expect(validTeam(t)).toBe(true);
        expect(Math.abs(xiSquad(t).rating - target), `target ${target}`).toBeLessThanOrEqual(2);
      }
    // no real XI is weaker than ~75 (the lowest cards in the game): a weak team meets the weakest AI there is
    expect(xiSquad(aiXI(55, mulberry32(1))).rating).toBeLessThanOrEqual(75);
  });
});

describe("the match", () => {
  it("is the same on both devices: same XIs + seed → same score, scorers, pens and highlights", () => {
    const a = teamOf(0),
      b = teamOf(3),
      names: [string, string] = ["Host", "Guest"];
    for (let seed = 1; seed < 300; seed += 7) {
      // the guest's copy came over the network as JSON
      const host = playXI(names, [a, b], seed),
        guest = playXI(JSON.parse(JSON.stringify(names)), JSON.parse(JSON.stringify([a, b])), seed);
      expect(guest.result).toEqual(host.result);
      expect(highlights(guest.bs, "4-3-3", guest.result)).toEqual(highlights(host.bs, "4-3-3", host.result));
    }
  });
  it("different seeds give different matches, always a winner (draws go to penalties)", () => {
    const a = teamOf(0),
      b = teamOf(1),
      scores = new Set<string>();
    let pens = 0;
    for (let seed = 0; seed < 200; seed++) {
      const { result: r } = playXI(["A", "B"], [a, b], seed);
      scores.add(r.score.join("-"));
      expect([0, 1]).toContain(r.winner);
      if (r.score[0] === r.score[1]) {
        pens++;
        expect(r.pens![r.winner]).toBeGreaterThan(r.pens![1 - r.winner]);
      } else expect(r.score[r.winner]).toBeGreaterThan(r.score[1 - r.winner]);
    }
    expect(scores.size).toBeGreaterThan(4);
    expect(pens).toBeGreaterThan(0);
  });
  it("the stronger XI wins more often", () => {
    const strong = aiXI(90, mulberry32(1)),
      weak = aiXI(72, mulberry32(2));
    let w = 0;
    for (let seed = 0; seed < 300; seed++) if (playXI(["S", "W"], [strong, weak], seed).result.winner === 0) w++;
    expect(w).toBeGreaterThan(220);
  });
});

describe("rewards", () => {
  beforeEach(() => useGame.setState({ coins: 1000, xiStreak: 0, xiBest: 0, xiPending: null, xiLast: "" }));
  const g = () => useGame.getState();
  it("online win pays 100,000, AI win 10,000, a loss nothing", () => {
    expect(PRIZE).toEqual({ online: 100000, ai: 10000 });
    g().xiStart("m1", true, true);
    expect(g().coins).toBe(1000); // nothing until the result is shown
    expect(g().xiSettle()).toBe(100000);
    expect(g().coins).toBe(101000);
    g().xiStart("m2", true, false);
    g().xiSettle();
    expect(g().coins).toBe(111000);
    g().xiStart("m3", false, true);
    expect(g().xiSettle()).toBe(0);
    expect(g().coins).toBe(111000);
  });
  it("each match pays once, however often it is started or settled", () => {
    g().xiStart("m1", true, true);
    g().xiStart("m1", true, true);
    g().xiSettle();
    g().xiSettle();
    g().xiStart("m1", true, true);
    g().xiSettle();
    expect(g().coins).toBe(101000);
  });
  it("starting a new match settles one left unwatched", () => {
    g().xiStart("m1", true, false);
    g().xiStart("m2", true, false);
    g().xiSettle();
    expect(g().coins).toBe(21000);
    expect(g().xiStreak).toBe(2);
  });
  it("win streak counts up, a loss resets it, best is kept", () => {
    for (const [i, won] of [true, true, true, false, true].entries()) {
      g().xiStart(`s${i}`, won, false);
      g().xiSettle();
    }
    expect(g().xiStreak).toBe(1);
    expect(g().xiBest).toBe(3);
  });
});

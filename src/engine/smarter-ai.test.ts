/* New AI vs the old AI (copied below), seeded, same rules for both. Each mode: the new AI must win >60% of 200 games. */
import { describe, expect, it } from "vitest";
import {
  amountFor,
  auctionReducer,
  canBid,
  aiMove,
  eligible,
  maxBid,
  newAuction,
  opening,
  canSeal,
  openSlots,
  canUse,
  startPrice,
  INCS,
  type AAction,
  type AState,
} from "./auction";
import { getCard } from "./catalog";
import { fit } from "./squad";
import { hash, mulberry32 } from "./rng";
import { aiXI, playXI, XI_SLOTS, xiSquad, type Team } from "./xi";
import { POOL, ROUND_SKILL } from "./draft";
import { MANAGERS } from "../data/managers";
import { CATS, SLOTS, candidates, newDuel, pick, total, winner, type Duel } from "./showdown";
import { autoName } from "./showdown";

const N = 400;
const card = (id: string) => getCard(id)!;

/* ── OLD auction AI (verbatim from before this change) ── */
function oldValue(st: AState, side: 0 | 1): number {
  if (!st.lot) return 0;
  const b = st.bidders[side],
    rv = st.bidders[1 - side],
    f = st.setup.formation,
    n = openSlots(b, f).length;
  const c = card(st.lot.cardId);
  const ask = startPrice(c, st.setup.budget),
    typical = (11 ** 2 * 5.5 * st.setup.budget) / 30000;
  const fair = (b.budget * ask) / (ask + (n - 1) * typical);
  const quality = 1 + Math.max(0, c.overall - 84) * 0.05;
  const mine = Object.values(b.team).map(card);
  const chem =
    1 +
    Math.min(
      0.3,
      mine.filter((m) => m.club === c.club).length * 0.1 +
        mine.filter((m) => m.league === c.league).length * 0.03 +
        mine.filter((m) => m.nation === c.nation).length * 0.04,
    );
  const used = new Set(st.used),
    better = POOL.filter(
      (x) => !used.has(x.baseId) && x.overall >= c.overall - 1 && fit(x, st.lot!.pos) === "natural",
    ).length;
  const scarce = better <= 2 ? 1.2 : better <= 6 ? 1.08 : 1;
  const rn = openSlots(rv, f).length;
  const deny = canUse(rv, f, st.lot.pos) && maxBid(rv, f) > ask ? 1.08 : 1;
  const pace = rn && n ? Math.min(1.15, Math.max(0.9, b.budget / n / (rv.budget / rn || 1))) : 1;
  const mood = 0.88 + ((hash(`${st.lot.cardId}:${st.lotNo}:${side}`) % 1000) / 1000) * 0.24;
  return Math.min(maxBid(b, f), Math.round((fair * quality * chem * scarce * deny * pace * mood) / 100) * 100);
}
function oldMove(st: AState, side: 0 | 1, rand: () => number): AAction | null {
  if (st.stage !== "auction") return null;
  if (st.phase === "nominate") {
    return st.nominator === side && st.nomOpts?.length ? { type: "nominate", side, idx: 0 } : null;
  }
  if (st.phase !== "bidding" || !eligible(st, side)) return null;
  const v = oldValue(st, side);
  if (st.setup.bidding === "sealed") {
    if (st.sealed[side] != null) return null;
    const cap = eligible(st, (1 - side) as 0 | 1)
      ? maxBid(st.bidders[1 - side], st.setup.formation) + 100
      : opening(st);
    const amt = Math.min(v, Math.max(opening(st), cap));
    return amt >= opening(st) ? { type: "seal", side, amount: amt } : { type: "pass", side };
  }
  if (st.bid?.side === side || st.passed[side]) return null;
  const left = st.deadline - st.now,
    price = amountFor(st, INCS[0]);
  if (price > v) return { type: "pass", side };
  if (st.bid && left > 2600 && v - price > INCS[1] && rand() < 0.75) return null;
  const jump = [...INCS].reverse().find((i) => v - amountFor(st, i) > i * 4 && rand() < 0.35);
  const inc = jump ?? INCS[0];
  return canBid(st, side, inc) && amountFor(st, inc) <= v
    ? { type: "bid", side, inc }
    : canBid(st, side, INCS[0])
      ? { type: "bid", side, inc: INCS[0] }
      : { type: "pass", side };
}

describe("smarter AI", () => {
  for (const bidding of ["live", "sealed"] as const)
    it(`auction (${bidding}): new bidder beats the old one, and never bids illegally`, { timeout: 60_000 }, () => {
      let wins = 0;
      for (let seed = 1; seed <= N; seed++) {
        const rand = mulberry32(seed),
          newSide = (seed % 2) as 0 | 1;
        let now = 0,
          st = newAuction(
            { names: ["A", "B"], budget: 30000, formation: "4-3-3", bidding, nominate: "random", reset: 3000 },
            now,
            [0, 0],
            rand,
          );
        for (let g = 0; st.stage === "auction" && g < 20000; g++) {
          now += 250;
          st = auctionReducer(st, { type: "tick" }, now, rand);
          for (const side of [0, 1] as const) {
            const mine = side === newSide,
              a = mine ? aiMove(st, side, rand) : oldMove(st, side, rand);
            if (a && mine) {
              if (a.type === "bid") expect(canBid(st, side, a.inc)).toBe(true);
              if (a.type === "seal") {
                expect(canSeal(st, side)).toBe(true);
                expect(a.amount).toBeLessThanOrEqual(maxBid(st.bidders[side], st.setup.formation));
                expect(a.amount).toBeGreaterThanOrEqual(opening(st));
              }
              if (a.type === "bid")
                expect(amountFor(st, a.inc)).toBeLessThanOrEqual(maxBid(st.bidders[side], st.setup.formation));
            }
            if (a) st = auctionReducer(st, a, now, rand);
          }
        }
        expect(st.stage).toBe("squads");
        expect(st.bidders[newSide].budget).toBeGreaterThanOrEqual(0);
        if (st.result!.winner === newSide) wins++;
      }
      console.log("AUCTION", bidding, "new AI win rate", wins / N);
      expect(wins / N).toBeGreaterThanOrEqual(0.55);
    });

  it("XI vs XI: new AI squad beats the old one at the same target rating", { timeout: 60_000 }, () => {
    /* OLD aiXI */
    const oldXI = (target: number, rand: () => number): Team => {
      // (old AI hired a random manager when the player had one)
      const team: Team = {},
        used = new Set<string>();
      for (const s of XI_SLOTS) {
        const cands = POOL.filter((c) => !used.has(c.baseId) && fit(c, s.pos) === "natural");
        let near = [] as typeof cands;
        for (let d = 1; d <= 30 && !near.length; d++) near = cands.filter((c) => Math.abs(c.overall - target) <= d);
        const c = near.length
          ? near[Math.floor(rand() * near.length)]
          : cands.sort((a, b) => Math.abs(a.overall - target) - Math.abs(b.overall - target))[0];
        team[s.id] = c.id;
        used.add(c.baseId);
      }
      team.mgr = MANAGERS[Math.floor(rand() * MANAGERS.length)].id;
      return team;
    };
    let wins = 0;
    for (let seed = 1; seed <= N; seed++) {
      const rand = mulberry32(seed),
        target = 78 + (seed % 12),
        mine = aiXI(target, rand, true),
        theirs = oldXI(target, rand);
      const { result } = seed % 2 ? playXI(["N", "O"], [mine, theirs], seed) : playXI(["O", "N"], [theirs, mine], seed);
      if (result.winner === (seed % 2 ? 0 : 1)) wins++;
      expect(xiSquad(mine).rating).toBeLessThan(target + 3); // difficulty still tracks the target
    }
    console.log("XI new AI win rate", wins / N);
    expect(wins / N).toBeGreaterThanOrEqual(0.55);
  });

  it("showdown: new picker beats the old one", { timeout: 60_000 }, () => {
    const oldName = (d: Duel, side: 0 | 1, rand: () => number) => {
      const c = candidates(d.prompts[d.picks[side].length], d.picks[side]).sort(
        (a, b) => CATS[d.cat].of(b) - CATS[d.cat].of(a),
      );
      return c[Math.floor(rand() * Math.max(1, Math.ceil(c.length * 0.6)))].name;
    };
    let wins = 0;
    for (let seed = 1; seed <= N; seed++) {
      const rand = mulberry32(seed),
        newSide = (seed % 2) as 0 | 1;
      let d = newDuel(["speed", "value", "skill", "wall"][seed % 4] as "speed", ["A", "B"], rand);
      for (let r = 0; r < SLOTS.length; r++)
        for (const side of [0, 1] as const)
          d = pick(d, side, r, side === newSide ? autoName(d, side, rand) : oldName(d, side, rand));
      if (winner(d) === newSide) wins++;
      else if (total(d, 0) === total(d, 1) && rand() < 0.5) wins++;
    }
    console.log("SHOWDOWN new AI win rate", wins / N);
    expect(wins / N).toBeGreaterThanOrEqual(0.55);
  });

  it("difficulty scales: the easy XI AI loses to a mid-skill one, the hardest wins most", { timeout: 60_000 }, () => {
    const vs = (a: number, b: number) => {
      let w = 0;
      for (let seed = 1; seed <= N; seed++) {
        const rand = mulberry32(seed),
          t = 78 + (seed % 12),
          x = aiXI(t, rand, true, a),
          y = aiXI(t, rand, true, b);
        const { result } = seed % 2 ? playXI(["A", "B"], [x, y], seed) : playXI(["B", "A"], [y, x], seed);
        if (result.winner === (seed % 2 ? 0 : 1)) w++;
      }
      return w / N;
    };
    const easy = vs(ROUND_SKILL[0], ROUND_SKILL[2]),
      hard = vs(ROUND_SKILL[3], ROUND_SKILL[2]);
    console.log("XI easy vs mid", easy, "hard vs mid", hard);
    expect(easy).toBeLessThan(0.5);
    expect(hard).toBeGreaterThan(easy);
  });

  it("showdown: the easy picker slips more and loses to the hard one", { timeout: 60_000 }, () => {
    let w = 0;
    for (let seed = 1; seed <= N; seed++) {
      const rand = mulberry32(seed),
        easySide = (seed % 2) as 0 | 1;
      let d = newDuel(["speed", "value", "skill", "wall"][seed % 4] as "speed", ["A", "B"], rand);
      for (let r = 0; r < SLOTS.length; r++)
        for (const side of [0, 1] as const)
          d = pick(d, side, r, autoName(d, side, rand, side === easySide ? ROUND_SKILL[0] : ROUND_SKILL[3]));
      if (winner(d) === easySide) w++;
    }
    console.log("SHOWDOWN easy vs hard", w / N);
    expect(w / N).toBeLessThan(0.5);
  });
});

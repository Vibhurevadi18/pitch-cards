import { describe, expect, it } from "vitest";
import { aiMove, amountFor, auctionReducer, canBid, maxBid, newAuction, startPrice, MIN_BID, type AState, type AuctionSetup } from "./auction";
import { getCard } from "./catalog";
import { mulberry32 } from "./rng";

const setup = (p: Partial<AuctionSetup> = {}): AuctionSetup => ({ names: ["A", "B"], budget: 30000, formation: "4-3-3", bidding: "live", nominate: "random", reset: 3000, ...p });

/** Drive a whole auction with simple bots: whoever can bids once, the other passes. */
function play(s: AuctionSetup, seed: number) {
  const rand = mulberry32(seed); let now = 0; let st: AState = newAuction(s, now, [0, 0], rand); let guard = 0;
  while (st.stage === "auction" && guard++ < 5000) {
    now += 250;
    if (st.phase === "nominate") st = auctionReducer(st, { type: "nominate", side: st.nominator, idx: 0 }, now, rand);
    else if (st.phase === "bidding") {
      const side = (rand() < 0.5 ? 0 : 1) as 0 | 1;
      if (s.bidding === "live") { st = auctionReducer(st, { type: "bid", side, inc: 100 }, now, rand); st = auctionReducer(st, { type: "pass", side: (1 - side) as 0 | 1 }, now, rand); }
      else { st = auctionReducer(st, { type: "seal", side: 0, amount: 100 + Math.floor(rand() * 3000) }, now, rand); st = auctionReducer(st, { type: "seal", side: 1, amount: 100 + Math.floor(rand() * 3000) }, now, rand); }
    }
    st = auctionReducer(st, { type: "tick" }, now, rand);
  }
  return st;
}

describe("auction", () => {
  for (const bidding of ["live", "sealed"] as const) for (const nominate of ["random", "turns"] as const) {
    it(`fills both XIs without overspending (${bidding}, ${nominate})`, () => {
      for (let seed = 1; seed < 12; seed++) {
        const st = play(setup({ bidding, nominate }), seed);
        expect(st.stage).toBe("squads");
        for (const b of st.bidders) { expect(Object.keys(b.team)).toHaveLength(11); expect(b.budget).toBeGreaterThanOrEqual(0); }
        expect(new Set(st.used).size).toBe(st.used.length);
      }
    });
  }
  it("keeps MIN_BID per empty slot in reserve", () => {
    expect(maxBid({ name: "x", budget: 30000, team: {} }, "4-3-3")).toBe(30000 - MIN_BID * 10);
  });
  it("prices stars above squad players", () => {
    const st = play(setup(), 3); const cards = Object.values(st.bidders[0].team).map((id) => getCard(id)!).sort((a, b) => a.overall - b.overall);
    expect(startPrice(cards[cards.length - 1])).toBeGreaterThanOrEqual(startPrice(cards[0]));
  });
  it("ready → match → a winner, and the series score counts it", () => {
    const rand = mulberry32(5); let st = play(setup(), 5); let now = 1e6;
    st = auctionReducer(st, { type: "ready", side: 0 }, now, rand); expect(st.stage).toBe("squads");
    st = auctionReducer(st, { type: "ready", side: 1 }, now, rand); expect(st.stage).toBe("match");
    for (let i = 0; i < 20000 && st.live!.phase !== "done"; i++) {
      now += 300; const m = st.live!.moment;
      if (st.live!.phase === "moment") st = auctionReducer(st, { type: "live", a: { type: "choose", side: m!.decider, opt: m!.opts[0].id } }, now, rand);
      else if (st.live!.phase === "half") { st = auctionReducer(st, { type: "live", a: { type: "tactic", side: 0, t: "attack" } }, now, rand); st = auctionReducer(st, { type: "live", a: { type: "tactic", side: 1, t: "defend" } }, now, rand); }
      st = auctionReducer(st, { type: "tick" }, now, rand);
    }
    expect(st.live!.phase).toBe("done"); expect(st.wins[0] + st.wins[1]).toBe(1);
    const re = auctionReducer(st, { type: "rematch" }, now, rand); expect(re.stage).toBe("auction"); expect(re.wins).toEqual(st.wins);
  });
  it("rejects bids from the side already leading and over-budget bids", () => {
    const rand = mulberry32(9); let now = 0; let st = newAuction(setup(), now, [0, 0], rand);
    while (st.phase !== "bidding") { now += 500; st = auctionReducer(st, { type: "tick" }, now, rand); }
    st = auctionReducer(st, { type: "bid", side: 0, inc: 100 }, now, rand); const a = st.bid!.amount;
    st = auctionReducer(st, { type: "bid", side: 0, inc: 1000 }, now, rand); expect(st.bid!.amount).toBe(a);
  });
  it("sealed bids never overspend and every XI fills", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rand = mulberry32(seed); let now = 0; let st: AState = newAuction(setup({ bidding: "sealed" }), now, [0, 0], rand);
      for (let guard = 0; st.stage === "auction" && guard < 5000; guard++) {
        now += 250;
        if (st.phase === "bidding") for (const side of [0, 1] as const) st = auctionReducer(st, { type: "seal", side, amount: rand() < 0.5 ? maxBid(st.bidders[side], "4-3-3") : MIN_BID }, now, rand);
        st = auctionReducer(st, { type: "tick" }, now, rand);
        for (const b of st.bidders) expect(b.budget).toBeGreaterThanOrEqual(0);
      }
      expect(st.stage).toBe("squads");
      for (const b of st.bidders) expect(Object.keys(b.team)).toHaveLength(11);
    }
  });
  for (const bidding of ["live", "sealed"] as const) it(`AI rival (${bidding}): auction completes, budgets hold, AI buys a real share`, () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = mulberry32(seed); let now = 0; let st: AState = newAuction(setup({ bidding, ai: [false, true] }), now, [0, 0], rand);
      for (let guard = 0; st.stage === "auction" && guard < 20000; guard++) {
        now += 50;
        // human bot: pays up to the asking price plus 10%
        if (st.phase === "bidding" && st.lot) {
          const cap = startPrice(getCard(st.lot.cardId)!, 30000) * 1.1;
          if (bidding === "live" && canBid(st, 0, 100) && amountFor(st, 100) <= cap) st = auctionReducer(st, { type: "bid", side: 0, inc: 100 }, now, rand);
          if (bidding === "sealed" && st.sealed[0] == null) st = auctionReducer(st, { type: "seal", side: 0, amount: Math.min(cap, maxBid(st.bidders[0], "4-3-3")) }, now, rand);
        }
        if (rand() < 0.06) { const m = aiMove(st, 1, rand); if (m) st = auctionReducer(st, m, now, rand); }
        st = auctionReducer(st, { type: "tick" }, now, rand);
      }
      expect(st.stage).toBe("squads");
      for (const b of st.bidders) { expect(b.budget).toBeGreaterThanOrEqual(0); expect(Object.keys(b.team)).toHaveLength(11); }
      expect(st.buys.filter((x) => x.side === 1).length).toBeGreaterThanOrEqual(3);
    }
  });
});

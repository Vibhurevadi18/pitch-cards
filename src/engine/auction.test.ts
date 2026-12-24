import { describe, expect, it } from "vitest";
import {
  aiMove,
  amountFor,
  auctionReducer,
  canBid,
  maxBid,
  newAuction,
  needsDip,
  nextLot,
  recentAfter,
  simulate,
  squadOf,
  startPrice,
  validAction,
  validAuction,
  MIN_BID,
  type AState,
  type AuctionSetup,
} from "./auction";
import { getCard } from "./catalog";
import { mulberry32 } from "./rng";

const setup = (p: Partial<AuctionSetup> = {}): AuctionSetup => ({
  names: ["A", "B"],
  budget: 30000,
  formation: "4-3-3",
  bidding: "live",
  nominate: "random",
  reset: 3000,
  ...p,
});

/** Drive a whole auction with simple bots: whoever can bids once, the other passes. */
function play(s: AuctionSetup, seed: number) {
  const rand = mulberry32(seed);
  let now = 0;
  let st: AState = newAuction(s, now, [0, 0], rand);
  let guard = 0;
  while (st.stage === "auction" && guard++ < 5000) {
    now += 250;
    if (st.phase === "nominate") st = auctionReducer(st, { type: "nominate", side: st.nominator, idx: 0 }, now, rand);
    else if (st.phase === "bidding") {
      const side = (rand() < 0.5 ? 0 : 1) as 0 | 1;
      if (s.bidding === "live") {
        st = auctionReducer(st, { type: "bid", side, inc: 100 }, now, rand);
        st = auctionReducer(st, { type: "pass", side: (1 - side) as 0 | 1 }, now, rand);
      } else {
        st = auctionReducer(st, { type: "seal", side: 0, amount: 100 + Math.floor(rand() * 3000) }, now, rand);
        st = auctionReducer(st, { type: "seal", side: 1, amount: 100 + Math.floor(rand() * 3000) }, now, rand);
      }
    }
    st = auctionReducer(st, { type: "tick" }, now, rand);
  }
  return st;
}

describe("auction", () => {
  for (const bidding of ["live", "sealed"] as const)
    for (const nominate of ["random", "turns"] as const) {
      it(`fills both XIs without overspending (${bidding}, ${nominate})`, () => {
        for (let seed = 1; seed < 12; seed++) {
          const st = play(setup({ bidding, nominate }), seed);
          expect(st.stage).toBe("squads");
          for (const b of st.bidders) {
            expect(Object.keys(b.team)).toHaveLength(11);
            expect(b.budget).toBeGreaterThanOrEqual(0);
          }
          expect(new Set(st.used).size).toBe(st.used.length);
        }
      });
    }
  it("keeps MIN_BID per empty slot in reserve", () => {
    expect(maxBid({ name: "x", budget: 30000, team: {} }, "4-3-3")).toBe(30000 - MIN_BID * 10);
  });
  it("prices stars above squad players", () => {
    const st = play(setup(), 3);
    const cards = Object.values(st.bidders[0].team)
      .map((id) => getCard(id)!)
      .sort((a, b) => a.overall - b.overall);
    expect(startPrice(cards[cards.length - 1])).toBeGreaterThanOrEqual(startPrice(cards[0]));
  });
  it("simulates the match the moment the auction ends: score, scorers and winner agree, series counts it", () => {
    const rand = mulberry32(5);
    const st = play(setup(), 5);
    const r = st.result!;
    expect(r.goals.filter((g) => g.side === 0).length).toBe(r.score[0]);
    expect(r.goals.filter((g) => g.side === 1).length).toBe(r.score[1]);
    if (r.score[0] === r.score[1]) expect(r.pens![r.winner]).toBeGreaterThan(r.pens![1 - r.winner]);
    else expect(r.score[r.winner]).toBeGreaterThan(r.score[1 - r.winner]);
    expect(st.wins[r.winner]).toBe(1);
    const re = auctionReducer(st, { type: "rematch" }, 1e6, rand);
    expect(re.stage).toBe("auction");
    expect(re.wins).toEqual(st.wins);
    expect(re.result).toBeUndefined();
  });
  it("the stronger XI wins most simulated matches", () => {
    // many auctions: one alone can draft two near-equal teams, and that is a coin flip
    let w = 0,
      n = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const st = play(setup(), seed),
        rand = mulberry32(seed),
        [a, b] = st.bidders.map((x) => squadOf(x, "4-3-3").strength);
      for (let i = 0; i < 100; i++, n++) if (simulate(st.bidders, "4-3-3", rand).winner === (a >= b ? 0 : 1)) w++;
    }
    expect(w / n).toBeGreaterThan(0.58);
  });
  it("rejects bids from the side already leading and over-budget bids", () => {
    const rand = mulberry32(9);
    let now = 0;
    let st = newAuction(setup(), now, [0, 0], rand);
    while (st.phase !== "bidding") {
      now += 500;
      st = auctionReducer(st, { type: "tick" }, now, rand);
    }
    st = auctionReducer(st, { type: "bid", side: 0, inc: 100 }, now, rand);
    const a = st.bid!.amount;
    st = auctionReducer(st, { type: "bid", side: 0, inc: 1000 }, now, rand);
    expect(st.bid!.amount).toBe(a);
  });
  it("sealed bids never overspend and every XI fills", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rand = mulberry32(seed);
      let now = 0;
      let st: AState = newAuction(setup({ bidding: "sealed" }), now, [0, 0], rand);
      for (let guard = 0; st.stage === "auction" && guard < 5000; guard++) {
        now += 250;
        if (st.phase === "bidding")
          for (const side of [0, 1] as const)
            st = auctionReducer(
              st,
              { type: "seal", side, amount: rand() < 0.5 ? maxBid(st.bidders[side], "4-3-3") : MIN_BID },
              now,
              rand,
            );
        st = auctionReducer(st, { type: "tick" }, now, rand);
        for (const b of st.bidders) expect(b.budget).toBeGreaterThanOrEqual(0);
      }
      expect(st.stage).toBe("squads");
      for (const b of st.bidders) expect(Object.keys(b.team)).toHaveLength(11);
    }
  });
  for (const bidding of ["live", "sealed"] as const)
    it(`AI rival (${bidding}): auction completes, budgets hold, AI buys a real share`, () => {
      for (let seed = 1; seed <= 20; seed++) {
        const rand = mulberry32(seed);
        let now = 0;
        let st: AState = newAuction(setup({ bidding, ai: [false, true] }), now, [0, 0], rand);
        for (let guard = 0; st.stage === "auction" && guard < 20000; guard++) {
          now += 50;
          // human bot: pays up to the asking price plus 10%
          if (st.phase === "bidding" && st.lot) {
            const cap = startPrice(getCard(st.lot.cardId)!, 30000) * 1.1;
            if (bidding === "live" && canBid(st, 0, 100) && amountFor(st, 100) <= cap)
              st = auctionReducer(st, { type: "bid", side: 0, inc: 100 }, now, rand);
            if (bidding === "sealed" && st.sealed[0] == null)
              st = auctionReducer(
                st,
                { type: "seal", side: 0, amount: Math.min(cap, maxBid(st.bidders[0], "4-3-3")) },
                now,
                rand,
              );
          }
          if (rand() < 0.06) {
            const m = aiMove(st, 1, rand);
            if (m) st = auctionReducer(st, m, now, rand);
          }
          st = auctionReducer(st, { type: "tick" }, now, rand);
        }
        expect(st.stage).toBe("squads");
        for (const b of st.bidders) {
          expect(b.budget).toBeGreaterThanOrEqual(0);
          expect(Object.keys(b.team)).toHaveLength(11);
        }
        expect(st.buys.filter((x) => x.side === 1).length).toBeGreaterThanOrEqual(3);
      }
    });
  it("spreads lots across the whole pool and avoids recent players", () => {
    const empty = { name: "x", budget: 30000, team: {} };
    const rand = mulberry32(3);
    const seen = new Map<string, number>();
    for (let i = 0; i < 2000; i++) {
      const l = nextLot([empty, empty], "4-3-3", new Set(), rand)!;
      const id = getCard(l.cardId)!.baseId;
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    expect(seen.size).toBeGreaterThan(300); // most of the ~530 players turn up
    expect(Math.max(...seen.values())).toBeLessThan(60); // nobody dominates (3% max; famous names lead on purpose)
    const recent = new Set([...seen.keys()].slice(0, 150));
    let hits = 0;
    for (let i = 0; i < 2000; i++)
      if (recent.has(getCard(nextLot([empty, empty], "4-3-3", new Set(), rand, recent)!.cardId)!.baseId)) hits++;
    expect(hits / 2000).toBeLessThan(0.2); // 150 recent names are about 30% of the ~500 players with a photo
    const st = play(setup({ recent: ["a"] }), 2);
    expect(recentAfter(st)[0]).toBe("a");
    expect(recentAfter(st).length).toBe(Math.min(150, 1 + st.used.length));
  });
  it("lucky dip: a nearly broke bidder gets the rest at random for the minimum, never overspending", () => {
    const rand = mulberry32(11);
    let st = newAuction(setup(), 0, [0, 0], rand);
    st = { ...st, bidders: [{ ...st.bidders[0], budget: 1100 }, st.bidders[1]] }; // 11 slots, 1,100 left: broke
    expect(needsDip(st, 0)).toBe(true);
    expect(needsDip(st, 1)).toBe(false);
    let now = 0;
    for (let i = 0; i < 40 && Object.keys(st.bidders[0].team).length < 11; i++) {
      now += 2500;
      st = auctionReducer(st, { type: "tick" }, now, rand);
    }
    expect(Object.keys(st.bidders[0].team)).toHaveLength(11);
    expect(st.bidders[0].budget).toBe(0);
    expect(st.buys.filter((b) => b.dip)).toHaveLength(11);
    expect(st.dip?.side).toBe(0);
    expect(new Set(st.used).size).toBe(st.used.length);
  });
  it("online: every state the host can send is accepted, and junk is not", () => {
    for (const bidding of ["live", "sealed"] as const)
      for (const nominate of ["random", "turns"] as const) {
        const rand = mulberry32(4);
        let now = 0,
          st: AState = newAuction(setup({ bidding, nominate }), now, [0, 0], rand);
        for (let i = 0; st.stage === "auction" && i < 5000; i++) {
          now += 250;
          expect(validAuction(JSON.parse(JSON.stringify(st))), `${st.phase}`).toBe(true);
          const side = (i % 2) as 0 | 1;
          if (st.phase === "bidding")
            st = auctionReducer(
              st,
              bidding === "live"
                ? i % 3
                  ? { type: "bid", side, inc: 100 }
                  : { type: "pass", side }
                : { type: "seal", side, amount: 500 },
              now,
              rand,
            );
          st = auctionReducer(st, { type: "tick" }, now, rand);
        }
        expect(validAuction(JSON.parse(JSON.stringify(st)))).toBe(true);
        for (const bad of [
          null,
          {},
          { ...st, lot: { cardId: "nobody", pos: "ST" } },
          { ...st, bidders: [st.bidders[0]] },
          { ...st, deadline: "soon" },
          { ...st, result: undefined },
          { ...st, result: { ...st.result, strength: undefined } },
          { ...st, result: { ...st.result, shots: 5 } },
        ])
          expect(validAuction(bad)).toBe(false);
      }
  });
  it("online: a guest can only send well-formed moves", () => {
    for (const ok of [
      { type: "bid", side: 1, inc: 100 },
      { type: "seal", side: 1, amount: 0 },
      { type: "pass", side: 1 },
      { type: "nominate", side: 1, idx: 0 },
    ])
      expect(validAction(ok)).toBe(true);
    for (const bad of [
      null,
      "bid",
      {},
      { type: "rematch" },
      { type: "tick" },
      { type: "seal", amount: "lots" },
      { type: "seal", amount: NaN },
      { type: "bid", inc: 100, amount: "900" },
      { type: "nominate", idx: "0" },
    ])
      expect(validAction(bad)).toBe(false);
  });
});

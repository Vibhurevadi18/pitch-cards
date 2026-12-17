import { expect, it } from "vitest";
import { auctionReducer, maxBid, minNext, newAuction, type AState } from "./auction";
import { mulberry32 } from "./rng";

it("typed bids: exact amount goes in; too low, too high and junk are ignored", () => {
  const rand = mulberry32(3);
  let now = 0;
  let st: AState = newAuction(
    { names: ["A", "B"], budget: 30000, formation: "4-3-3", bidding: "live", nominate: "random", reset: 3000 },
    now,
    [0, 0],
    rand,
  );
  while (st.phase !== "bidding" && now < 60000) {
    now += 250;
    st = auctionReducer(st, { type: "tick" }, now, rand);
  }
  const bid = (side: 0 | 1, amount: number) => auctionReducer(st, { type: "bid", side, inc: 0, amount }, now, rand);
  const first = minNext(st) + 37;
  for (const bad of [minNext(st) - 1, maxBid(st.bidders[0], "4-3-3") + 1, NaN, first + 0.5])
    expect(bid(0, bad).bid).toEqual(st.bid);
  st = bid(0, first);
  expect(st.bid).toMatchObject({ side: 0, amount: first });
  expect(bid(1, first + 99).bid?.amount).toBe(first);
  expect(bid(1, first + 100).bid).toMatchObject({ side: 1, amount: first + 100 });
});

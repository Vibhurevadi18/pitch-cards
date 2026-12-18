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
  openSlots,
  canUse,
  startPrice,
  INCS,
  type AAction,
  type AState,
} from "./auction";
import { getCard } from "./catalog";
import { POOL } from "./draft";
import { fit } from "./squad";
import { hash, mulberry32 } from "./rng";
import { aiXI, playXI, XI_SLOTS, xiSquad, type Team } from "./xi";
import { makeRival } from "./draft";
import { MANAGERS } from "../data/managers";
import {
  aiActions,
  makeClashTeam,
  newClash,
  resolveTurn,
  ballFor,
  lanePowers,
  tempoOf,
  capOf,
  type ClashState,
} from "./clash";
import { CATS, SLOTS, candidates, newDuel, pick, total, winner, type Duel } from "./showdown";
import { autoName } from "./showdown";

const N = 200;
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
  it("auction: new bidder beats the old one", { timeout: 60_000 }, () => {
    let wins = 0,
      sg = 0,
      left = 0;
    for (let seed = 1; seed <= N; seed++) {
      const rand = mulberry32(seed),
        newSide = (seed % 2) as 0 | 1;
      let now = 0,
        st = newAuction(
          { names: ["A", "B"], budget: 30000, formation: "4-3-3", bidding: "live", nominate: "random", reset: 3000 },
          now,
          [0, 0],
          rand,
        );
      for (let g = 0; st.stage === "auction" && g < 20000; g++) {
        now += 250;
        st = auctionReducer(st, { type: "tick" }, now, rand);
        for (const side of [0, 1] as const) {
          const a = side === newSide ? aiMove(st, side, rand) : oldMove(st, side, rand);
          if (a) st = auctionReducer(st, a, now, rand);
        }
      }
      expect(st.stage).toBe("squads");
      sg += st.result!.strength[newSide] - st.result!.strength[1 - newSide];
      left += st.bidders[newSide].budget - st.bidders[1 - newSide].budget;
      if (st.result!.winner === newSide) wins++;
    }
    console.log("AUCTION new AI win rate", wins / N, "strength gap", sg / N, "extra cash left", left / N);
    expect(wins / N).toBeGreaterThan(0.6);
  });

  it("XI vs XI: new AI squad beats the old one at the same target rating", () => {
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
    expect(wins / N).toBeGreaterThan(0.6);
  });

  it("clash: new play-picking beats the old one", { timeout: 60_000 }, () => {
    /* OLD aiActions board scoring (verbatim) */
    const oldActions = (st: ClashState, side: 0 | 1, rand: () => number, noise = 0.35) => {
      const s = st.sides[side],
        hand = s.hand,
        tempo = tempoOf(st, side),
        expectOpp = (tempoOf(st, (1 - side) as 0 | 1) * 4) / 3;
      let best: { uid: string; lane: number }[] = [],
        bestScore = -Infinity;
      const cur: { uid: string; lane: number }[] = [];
      const evalBoard = () => {
        let sc = 0;
        st.lanes.forEach((L, li) => {
          const { total } = lanePowers(st, li);
          const d = total[side] - total[1 - side] - expectOpp;
          const bf = ballFor(L.ball, side);
          const weight = 1 + (bf >= 1 ? 1.6 : 0) + (bf <= -1 ? 1.6 : 0) + (L.cond === "golden" ? 0.5 : 0);
          sc += (1 / (1 + Math.exp(-d / 5)) - 0.5) * weight;
        });
        return sc + noise * (rand() - 0.5);
      };
      const rec = (i: number, spent: number) => {
        if (i === hand.length) {
          const sc = evalBoard();
          if (sc > bestScore) {
            bestScore = sc;
            best = [...cur];
          }
          return;
        }
        rec(i + 1, spent);
        const c = hand[i];
        if (spent + c.cost > tempo) return;
        for (let lane = 0; lane < 3; lane++) {
          const L = st.lanes[lane];
          if (L.cards[side].length >= capOf(L)) continue;
          L.cards[side].push({ c, turn: st.turn });
          cur.push({ uid: c.uid, lane });
          rec(i + 1, spent + c.cost);
          cur.pop();
          L.cards[side].pop();
        }
      };
      rec(0, 0);
      return best;
    };
    let wins = 0,
      decided = 0;
    for (let seed = 1; seed <= N; seed++) {
      const rand = mulberry32(seed),
        newSide = (seed % 2) as 0 | 1,
        r1 = makeRival(2, rand),
        r2 = makeRival(2, rand);
      const st = newClash(makeClashTeam("A", r1.formation, r1.team), makeClashTeam("B", r2.formation, r2.team), rand);
      for (let t = 0; !st.over && t < 20; t++) {
        const acts = [0, 1].map((s) =>
          s === newSide ? aiActions(st, s as 0 | 1, rand) : oldActions(st, s as 0 | 1, rand),
        );
        resolveTurn(st, acts[0], acts[1], rand);
      }
      const [a, b] = [st.sides[newSide].goals, st.sides[1 - newSide].goals];
      if (a !== b) decided++;
      if (a > b) wins++;
      else if (a === b && rand() < 0.5) wins++; // draws go to a coin-flip shootout
    }
    console.log("CLASH new AI win rate", wins / N, "decided", decided);
    expect(wins / N).toBeGreaterThan(0.6);
  });

  it("showdown: new picker beats the old one", () => {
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
    expect(wins / N).toBeGreaterThan(0.6);
  });
});

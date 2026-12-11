/* Auction Draft: two players, one budget each, one formation. Players come up one at a
   time and go to the higher bidder. Then the two XIs play a live match.
   Everything is one serialisable reducer (card ids, timestamps), so a local game and an
   online game (only the host reduces; the guest renders the state it is sent) share code. */
import { getCard, type Card } from "./catalog";
import { draftOptions } from "./draft";
import { FORMATIONS, chemistry, teamRating } from "./squad";
import { liveReducer, newLive, type LiveAction, type LiveInput, type LiveState } from "./live";
import { hash } from "./rng";

export const MIN_BID = 100;
export const BUDGETS = [30000, 50000, 100000];
export const INCS = [100, 500, 1000];
export const RESETS = [{ ms: 3000, label: "Fast 3s" }, { ms: 4500, label: "Normal 4.5s" }, { ms: 7000, label: "Chill 7s" }];
const REVEAL = 1400, FIRST = 8000, SEAL_WINDOW = 15000, NOM_WINDOW = 15000, SOLD_MS = 2300, UNSOLD_MS = 1300, SEAL_SHOW = 2600;

export interface AuctionSetup { names: [string, string]; budget: number; formation: string; bidding: "live" | "sealed"; nominate: "random" | "turns"; reset: number; ai?: [boolean, boolean] }
export interface Bidder { name: string; budget: number; team: Record<string, string> }   // slot id → card id
export interface Lot { cardId: string; pos: string }
export interface Buy { side: 0 | 1; cardId: string; price: number }
export interface AState {
  setup: AuctionSetup; bidders: [Bidder, Bidder]; buys: Buy[]; used: string[];
  stage: "auction" | "squads" | "match";
  phase: "nominate" | "reveal" | "bidding" | "sealreveal" | "sold";
  lot?: Lot; nomOpts?: Lot[]; nominator: 0 | 1;
  bid?: { side: 0 | 1; amount: number; pending?: number }; passed: [boolean, boolean]; sealed: [number | null, number | null];
  deadline: number; until: number; now: number;
  sold?: { side: 0 | 1 | null; price: number; tie?: boolean };
  lotNo: number; ready: [boolean, boolean]; live?: LiveState; wins: [number, number];
}
export type AAction =
  | { type: "tick" } | { type: "bid"; side: 0 | 1; inc: number } | { type: "pass"; side: 0 | 1 }
  | { type: "seal"; side: 0 | 1; amount: number } | { type: "nominate"; side: 0 | 1; idx: number }
  | { type: "ready"; side: 0 | 1 | "both" } | { type: "live"; a: LiveInput } | { type: "rematch" };

const card = (id: string) => getCard(id)!;
export const openSlots = (b: Bidder, formation: string) => FORMATIONS[formation].filter((s) => !b.team[s.id]);
/** Most a bidder may offer and still afford MIN_BID for every other empty slot. */
export function maxBid(b: Bidder, formation: string) {
  const n = openSlots(b, formation).length;
  return n ? b.budget - MIN_BID * (n - 1) : 0;
}
export const canUse = (b: Bidder, formation: string, pos: string) => openSlots(b, formation).some((s) => s.pos === pos);

/** Opening price, scaled so a 30k budget buys roughly one superstar and a solid XI. */
export function startPrice(c: Card, budget = 30000) {
  const raw = Math.max(1, c.overall - 72) ** 2 * 5.5 * (c.tier === "icon" || c.tier === "toty" ? 1.4 : 1);
  return Math.max(MIN_BID, Math.round((raw * budget) / 30000 / 100) * 100);
}

/** Next player up: a position at least one bidder still needs (shared needs come up more). */
export function nextLot(bs: [Bidder, Bidder], formation: string, used: Set<string>, rand: () => number = Math.random, only?: string): Lot | null {
  const a = openSlots(bs[0], formation).map((s) => s.pos), b = openSlots(bs[1], formation).map((s) => s.pos);
  const all = [...new Set([...a, ...b])]; if (!all.length) return null;
  const weighted = all.flatMap((p) => (a.includes(p) && b.includes(p) ? [p, p, p] : [p]));
  const pos = only ?? weighted[Math.floor(rand() * weighted.length)];
  const opts = draftOptions(pos, used, rand, new Set(), 3);
  if (!opts.length) return null;
  const r = rand(); const c = opts[Math.min(opts.length - 1, r < 0.45 ? 0 : r < 0.8 ? 1 : 2)];
  return { cardId: c.id, pos };
}

/** Put the card into the winner's first empty slot for that position. */
export function award(b: Bidder, formation: string, lot: Lot, price: number): Bidder {
  const slot = openSlots(b, formation).find((s) => s.pos === lot.pos)!;
  return { ...b, budget: b.budget - price, team: { ...b.team, [slot.id]: lot.cardId } };
}

export function squadOf(b: Bidder, formation: string) {
  const slots = FORMATIONS[formation]; const cards = slots.map((s) => (b.team[s.id] ? card(b.team[s.id]) : undefined));
  const chem = chemistry(slots, cards);
  return { slots, cards, chem, rating: teamRating(cards.filter(Boolean).map((c) => c!.overall)) };
}

/* ── the reducer ── */
export function newAuction(setup: AuctionSetup, now: number, wins: [number, number] = [0, 0], rand: () => number = Math.random): AState {
  const st: AState = {
    setup, bidders: [{ name: setup.names[0], budget: setup.budget, team: {} }, { name: setup.names[1], budget: setup.budget, team: {} }],
    buys: [], used: [], stage: "auction", phase: "reveal", nominator: rand() < 0.5 ? 0 : 1, passed: [false, false], sealed: [null, null],
    deadline: 0, until: 0, now, lotNo: 0, ready: [false, false], wins,
  };
  return draw(st, now, rand);
}

export const eligible = (st: AState, side: 0 | 1) => !!st.lot && canUse(st.bidders[side], st.setup.formation, st.lot.pos) && maxBid(st.bidders[side], st.setup.formation) >= MIN_BID;
export function opening(st: AState) {
  if (!st.lot) return 0;
  const f = st.setup.formation;
  const cap = Math.max(MIN_BID, ...([0, 1] as const).map((s) => (eligible(st, s) ? maxBid(st.bidders[s], f) : 0)));
  return Math.min(startPrice(card(st.lot.cardId), st.setup.budget), cap);
}
export const amountFor = (st: AState, inc: number) => (st.bid ? st.bid.amount + inc : opening(st) + (inc === INCS[0] ? 0 : inc));
export const canBid = (st: AState, side: 0 | 1, inc: number) =>
  st.stage === "auction" && st.phase === "bidding" && st.setup.bidding === "live" && eligible(st, side) && st.bid?.side !== side && amountFor(st, inc) <= maxBid(st.bidders[side], st.setup.formation);
export const canSeal = (st: AState, side: 0 | 1) => st.stage === "auction" && st.phase === "bidding" && st.setup.bidding === "sealed" && eligible(st, side) && st.sealed[side] == null;

function draw(st: AState, now: number, rand: () => number): AState {
  const used = new Set(st.used); const f = st.setup.formation;
  const full = openSlots(st.bidders[0], f).length + openSlots(st.bidders[1], f).length === 0;
  if (full) return { ...st, stage: "squads", lot: undefined, phase: "sold" };
  const base = { ...st, bid: undefined, passed: [false, false] as [boolean, boolean], sealed: [null, null] as [number | null, number | null], sold: undefined, lotNo: st.lotNo + 1 };
  if (st.setup.nominate === "turns") {
    const nominator = (st.lotNo === 0 ? st.nominator : 1 - st.nominator) as 0 | 1;
    const opts: Lot[] = []; const u = new Set(used);
    for (let i = 0; i < 12 && opts.length < 3; i++) { const l = nextLot(st.bidders, f, u, rand); if (l) { opts.push(l); u.add(card(l.cardId).baseId); } }
    if (!opts.length) return { ...st, stage: "squads", phase: "sold" };
    return { ...base, phase: "nominate", nominator, nomOpts: opts, lot: undefined, deadline: now + NOM_WINDOW };
  }
  const lot = nextLot(st.bidders, f, used, rand);
  if (!lot) return { ...st, stage: "squads", phase: "sold" };
  return { ...base, lot, used: [...st.used, card(lot.cardId).baseId], phase: "reveal", until: now + REVEAL };
}

function settle(st: AState, win: { side: 0 | 1; amount: number } | undefined, now: number, tie = false): AState {
  if (!win || !st.lot) return { ...st, phase: "sold", sold: { side: null, price: 0 }, until: now + UNSOLD_MS };
  const bidders = [...st.bidders] as [Bidder, Bidder];
  bidders[win.side] = award(bidders[win.side], st.setup.formation, st.lot, win.amount);
  return { ...st, bidders, buys: [...st.buys, { side: win.side, cardId: st.lot.cardId, price: win.amount }], phase: "sold", sold: { side: win.side, price: win.amount, tie }, until: now + SOLD_MS };
}

function sealedResult(st: AState, now: number, rand: () => number): AState {
  const [a, b] = st.sealed.map((x) => x ?? 0);
  if (!a && !b) return settle(st, undefined, now);
  const tie = a === b; const side = (a > b ? 0 : b > a ? 1 : rand() < 0.5 ? 0 : 1) as 0 | 1;
  return { ...settle(st, { side, amount: side === 0 ? a : b }, now, tie), phase: "sealreveal", until: now + SEAL_SHOW };
}

export function auctionReducer(st: AState, act: AAction, now: number, rand: () => number = Math.random): AState {
  const f = st.setup.formation;
  if (act.type === "rematch") return newAuction(st.setup, now, st.wins, rand);
  if (act.type === "ready") {
    if (st.stage !== "squads") return st;
    const ready = [...st.ready] as [boolean, boolean];
    if (act.side === "both") { ready[0] = ready[1] = true; } else ready[act.side] = true;
    if (!(ready[0] && ready[1])) return { ...st, ready };
    const live = liveReducer(newLive([{ name: st.bidders[0].name, formation: f, team: st.bidders[0].team }, { name: st.bidders[1].name, formation: f, team: st.bidders[1].team }], st.setup.ai ?? [false, false], true, rand), { type: "start", now }, rand);
    return { ...st, ready, stage: "match", live };
  }
  if (act.type === "live") {
    if (st.stage !== "match" || !st.live) return st;
    const live = liveReducer(st.live, { ...act.a, now } as LiveAction, rand);
    return withResult(st, live);
  }
  if (act.type === "tick") {
    st = { ...st, now };
    if (st.stage === "match" && st.live) return withResult(st, liveReducer(st.live, { type: "tick", now }, rand));
    if (st.stage !== "auction") return st;
    if (st.phase === "nominate" && now >= st.deadline) return auctionReducer(st, { type: "nominate", side: st.nominator, idx: Math.floor(rand() * (st.nomOpts?.length ?? 1)) }, now, rand);
    if (st.phase === "reveal" && now >= st.until) {
      if (!eligible(st, 0) && !eligible(st, 1)) return draw(st, now, rand);
      const sealed: [number | null, number | null] = [eligible(st, 0) ? null : 0, eligible(st, 1) ? null : 0];
      return { ...st, phase: "bidding", sealed, deadline: now + (st.setup.bidding === "sealed" ? SEAL_WINDOW : FIRST) };
    }
    if (st.phase === "bidding" && now >= st.deadline) return st.setup.bidding === "sealed" ? sealedResult(st, now, rand) : settle(st, st.bid, now);
    if (st.phase === "bidding" && st.bid?.pending && now >= st.bid.pending) return settle(st, st.bid, now);
    if ((st.phase === "sold" || st.phase === "sealreveal") && now >= st.until) {
      if (st.phase === "sealreveal") return { ...st, phase: "sold", until: now + 600 };
      return draw(st, now, rand);
    }
    return st;
  }
  if (st.stage !== "auction") return st;
  if (act.type === "nominate") {
    if (st.phase !== "nominate" || act.side !== st.nominator || !st.nomOpts?.[act.idx]) return st;
    const lot = st.nomOpts[act.idx];
    return { ...st, lot, nomOpts: undefined, used: [...st.used, card(lot.cardId).baseId], phase: "reveal", until: now + REVEAL };
  }
  if (act.type === "bid") {
    if (!canBid(st, act.side, act.inc)) return st;
    const amount = amountFor(st, act.inc); const other = (1 - act.side) as 0 | 1;
    const passed = [...st.passed] as [boolean, boolean]; passed[act.side] = false;
    const otherCant = !eligible(st, other) || maxBid(st.bidders[other], f) < amount + INCS[0] || st.passed[other];
    return { ...st, passed, bid: { side: act.side, amount, pending: otherCant ? now + 800 : undefined }, deadline: Math.max(st.deadline, now + st.setup.reset) };
  }
  if (act.type === "pass") {
    if (st.phase !== "bidding" || !eligible(st, act.side) || st.bid?.side === act.side) return st;
    const passed = [...st.passed] as [boolean, boolean]; passed[act.side] = true;
    const other = (1 - act.side) as 0 | 1;
    const n = { ...st, passed };
    if (st.setup.bidding === "sealed") return auctionReducer(n, { type: "seal", side: act.side, amount: 0 }, now, rand);
    return st.bid || !eligible(st, other) || passed[other] ? settle(n, st.bid, now) : n;
  }
  if (act.type === "seal") {
    if (!canSeal(st, act.side)) return st;
    // cap at maxBid last: the opening price can exceed a poorer bidder's limit
    const amount = act.amount <= 0 ? 0 : Math.min(maxBid(st.bidders[act.side], f), Math.max(opening(st), Math.round(act.amount / 100) * 100));
    const sealed = [...st.sealed] as [number | null, number | null]; sealed[act.side] = amount;
    const n = { ...st, sealed };
    return sealed[0] != null && sealed[1] != null ? sealedResult(n, now, rand) : n;
  }
  return st;
}

function withResult(st: AState, live: LiveState): AState {
  const justDone = live.phase === "done" && st.live?.phase !== "done" && live.winner != null;
  const wins = [...st.wins] as [number, number]; if (justDone) wins[live.winner!]++;
  return { ...st, live, wins };
}

/* ── AI bidder ── */
/** What a lot is worth to the AI: its fair share of the money left, if the budget were split across
    the empty slots by asking price (a typical 83 rated player filling each other slot), times a stable
    per-lot mood. So it fights hard for stars, saves on fillers, and spends everything by the end. */
export function aiValue(st: AState, side: 0 | 1): number {
  if (!st.lot) return 0;
  const b = st.bidders[side], f = st.setup.formation, n = openSlots(b, f).length;
  const ask = startPrice(card(st.lot.cardId), st.setup.budget), typical = (11 ** 2 * 5.5 * st.setup.budget) / 30000;
  const fair = (b.budget * ask) / (ask + (n - 1) * typical);
  const mood = 0.7 + ((hash(`${st.lot.cardId}:${st.lotNo}:${side}`) % 1000) / 1000) * 0.6;
  return Math.min(maxBid(b, f), Math.round((fair * mood) / 100) * 100);
}

/** The AI's next action for `side`, or null to wait. Call it now and then, not every tick, so it feels human. */
export function aiMove(st: AState, side: 0 | 1, rand: () => number = Math.random): AAction | null {
  if (st.stage === "squads") return st.ready[side] ? null : { type: "ready", side };
  if (st.stage !== "auction") return null;
  if (st.phase === "nominate") return st.nominator === side && st.nomOpts?.length ? { type: "nominate", side, idx: Math.floor(rand() * st.nomOpts.length) } : null;
  if (st.phase !== "bidding" || !eligible(st, side)) return null;
  const v = aiValue(st, side);
  if (st.setup.bidding === "sealed") return st.sealed[side] != null ? null : v >= opening(st) ? { type: "seal", side, amount: v } : { type: "pass", side };
  if (st.bid?.side === side || st.passed[side]) return null;
  // jump bid now and then when the price is still far below what it is willing to pay
  const jump = [...INCS].reverse().find((i) => v - amountFor(st, i) > i * 4 && rand() < 0.4);
  const inc = jump ?? INCS[0];
  return canBid(st, side, inc) && amountFor(st, inc) <= v ? { type: "bid", side, inc } : { type: "pass", side };
}

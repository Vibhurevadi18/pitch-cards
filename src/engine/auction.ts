/* Auction Draft: two players, one budget each, one formation. Players come up one at a
   time and go to the higher bidder. When both XIs are full, the match is simulated at once: the stronger XI usually wins.
   Everything is one serialisable reducer (card ids, timestamps), so a local game and an
   online game (only the host reduces; the guest renders the state it is sent) share code. */
import { getCard, type Card } from "./catalog";
import { POOL, bandOf, type Band } from "./draft";
import { fit } from "./squad";
import { getManager } from "../data/managers";
import { FORMATIONS, chemistry, oopPenalty, teamRating } from "./squad";
import { hash } from "./rng";

export const MIN_BID = 100;
export const BUDGETS = [30000, 50000, 100000];
export const INCS = [100, 500, 1000];
export const RESETS = [
  { ms: 5000, label: "Fast 5s" },
  { ms: 8000, label: "Normal 8s" },
  { ms: 12000, label: "Chill 12s" },
];
export const STAR_REVEAL = 3600;
const revealFor = (cardId: string) => {
  const b = bandOf(card(cardId));
  return b === "legend" || b === "star" ? STAR_REVEAL : REVEAL;
};
export const FIRST = 12000,
  SEAL_WINDOW = 20000,
  NOM_WINDOW = 20000;
const REVEAL = 1400,
  SOLD_MS = 2300,
  UNSOLD_MS = 1300,
  SEAL_SHOW = 2600;

export interface AuctionSetup {
  names: [string, string];
  budget: number;
  formation: string;
  bidding: "live" | "sealed";
  nominate: "random" | "turns";
  reset: number;
  ai?: [boolean, boolean];
  recent?: string[];
} // recent: baseIds auctioned in earlier games, shown less
export interface Bidder {
  name: string;
  budget: number;
  team: Record<string, string>;
} // slot id → card id
export interface Lot {
  cardId: string;
  pos: string;
}
export interface Buy {
  side: 0 | 1;
  cardId: string;
  price: number;
  dip?: boolean;
} // dip: filled by the lucky dip, not won at auction
export interface Goal {
  side: 0 | 1;
  min: number;
  cardId: string;
}
export interface MatchResult {
  score: [number, number];
  goals: Goal[];
  pens?: [number, number];
  winner: 0 | 1;
  strength: [number, number];
  /** only when the match was played by hand */
  shots?: [number, number];
  onTarget?: [number, number];
}
export interface AState {
  setup: AuctionSetup;
  bidders: [Bidder, Bidder];
  buys: Buy[];
  used: string[];
  stage: "auction" | "squads";
  phase: "nominate" | "reveal" | "bidding" | "sealreveal" | "sold";
  lot?: Lot;
  nomOpts?: Lot[];
  nominator: 0 | 1;
  bid?: { side: 0 | 1; amount: number; pending?: number };
  passed: [boolean, boolean];
  sealed: [number | null, number | null];
  deadline: number;
  until: number;
  now: number;
  sold?: { side: 0 | 1 | null; price: number; tie?: boolean };
  lotNo: number;
  wins: [number, number];
  /** last lucky dip, for the on-screen announcement */
  dip?: { side: 0 | 1; at: number; n: number };
  /** simulated match, set when the auction ends */
  result?: MatchResult;
}
export type AAction =
  | { type: "tick" }
  | { type: "bid"; side: 0 | 1; inc: number; amount?: number }
  | { type: "pass"; side: 0 | 1 }
  | { type: "seal"; side: 0 | 1; amount: number }
  | { type: "nominate"; side: 0 | 1; idx: number }
  | { type: "rematch" }
  /** the match was played by hand (vs AI): its result replaces the simulated one. Never accepted from the network. */
  | { type: "played"; result: MatchResult };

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
  const raw =
    Math.max(1, c.overall - 72) ** 2 *
    5.5 *
    (c.tier === "goat" ? 1.8 : c.tier === "icon" || c.tier === "toty" || c.tier === "prime" ? 1.4 : 1);
  return Math.max(MIN_BID, Math.round((raw * budget) / 30000 / 100) * 100);
}

/** Per-player weight: every player at a position gets a real chance, a bit more for better ones;
    players from recent games come up far less, so each auction feels different. */
const BAND_W: Record<Band, number> = { solid: 1, good: 1.3, star: 1.6, legend: 0.5 }; // legends are a treat, not every other lot
const RECENT_W = 0.05; // players seen in recent games come up 20x less, so the whole ~530-player pool cycles before repeats

/** Fame: lots lean to names everyone knows. El Clásico and the Premier League's big six first, then Europe's giants. */
const FAME: Record<string, number> = {
  "Real Madrid": 2.6,
  "Barcelona": 2.6,
  "Manchester City": 2.2,
  "Manchester United": 2.2,
  "Liverpool": 2.2,
  "Arsenal": 2.2,
  "Chelsea": 2.2,
  "Tottenham Hotspur": 2,
  "Paris Saint-Germain": 2,
  "Bayern Munich": 2,
  "Juventus": 2,
  "AC Milan": 2,
  "Inter": 2,
  "Atlético Madrid": 1.8,
  "Borussia Dortmund": 1.6,
  "Napoli": 1.6,
  "Newcastle United": 1.5,
  "Inter Miami": 1.5,
  "Al Nassr": 1.5,
};
/** The only legends that come up: Clásico and Premier League legends plus the all-time greats. */
export const FAMOUS_LEGENDS = new Set([
  "Pelé",
  "Diego Maradona",
  "Johan Cruyff",
  "Zinedine Zidane",
  "Ronaldo Nazário",
  "Ronaldinho",
  "Lionel Messi",
  "Cristiano Ronaldo",
  "Neymar",
  "Xavi",
  "Andrés Iniesta",
  "Carles Puyol",
  "Rivaldo",
  "Samuel Eto'o",
  "Luís Figo",
  "Raúl",
  "Iker Casillas",
  "Roberto Carlos",
  "Kaká",
  "Sergio Ramos",
  "Luka Modrić",
  "Karim Benzema",
  "Thierry Henry",
  "Dennis Bergkamp",
  "Patrick Vieira",
  "Steven Gerrard",
  "Frank Lampard",
  "Didier Drogba",
  "John Terry",
  "Wayne Rooney",
  "David Beckham",
  "Paul Scholes",
  "Ryan Giggs",
  "Eric Cantona",
  "Roy Keane",
  "Rio Ferdinand",
  "Alan Shearer",
  "Robin van Persie",
  "Peter Schmeichel",
  "Michael Owen",
  "Paolo Maldini",
  "Andrea Pirlo",
  "Gianluigi Buffon",
  "Zlatan Ibrahimović",
  "Franz Beckenbauer",
  "Kevin De Bruyne",
  "Harry Kane",
  "Eden Hazard",
  "Gareth Bale",
  "Mesut Özil",
]);
export const fame = (c: Card) =>
  bandOf(c) === "legend" ? (FAMOUS_LEGENDS.has(c.name) ? 1.5 : 0) : (FAME[c.club] ?? 1) * (c.overall >= 85 ? 1.3 : 1);

/** Next player up: a position at least one bidder still needs (shared needs come up more). */
export function nextLot(
  bs: [Bidder, Bidder],
  formation: string,
  used: Set<string>,
  rand: () => number = Math.random,
  recent: Set<string> = new Set(),
): Lot | null {
  const a = openSlots(bs[0], formation).map((s) => s.pos),
    b = openSlots(bs[1], formation).map((s) => s.pos);
  const all = [...new Set([...a, ...b])];
  if (!all.length) return null;
  const weighted = all.flatMap((p) => (a.includes(p) && b.includes(p) ? [p, p, p] : [p]));
  const pos = weighted[Math.floor(rand() * weighted.length)];
  let cands = POOL.filter((c) => !used.has(c.baseId) && fit(c, pos) === "natural");
  if (cands.length < 12) cands = cands.concat(POOL.filter((c) => !used.has(c.baseId) && fit(c, pos) === "close"));
  if (!cands.length) return null;
  const w = cands.map((c) => BAND_W[bandOf(c)] * fame(c) * (recent.has(c.baseId) ? RECENT_W : 1));
  let u = rand() * w.reduce((x, y) => x + y, 0);
  const c = cands.find((_, i) => (u -= w[i]) <= 0) ?? cands[cands.length - 1];
  return { cardId: c.id, pos };
}

/** Put the card into the winner's first empty slot for that position. */
export function award(b: Bidder, formation: string, lot: Lot, price: number): Bidder {
  const slot = openSlots(b, formation).find((s) => s.pos === lot.pos)!;
  return { ...b, budget: b.budget - price, team: { ...b.team, [slot.id]: lot.cardId } };
}

export function squadOf(b: Bidder, formation: string) {
  const slots = FORMATIONS[formation];
  const cards = slots.map((s) => (b.team[s.id] ? card(b.team[s.id]) : undefined));
  const chem = chemistry(slots, cards);
  const rating = teamRating(cards.flatMap((c, i) => (c ? [c.overall - oopPenalty(c, slots[i].pos)] : [])));
  // same chemistry weight the old match engine used: full chem is worth 4 rating points
  // My XI only: the team's manager lives under the "mgr" key (auction teams never have one)
  const mgr = getManager(b.team.mgr),
    link = mgr ? Math.min(MGR_LINK_MAX, cards.filter((c) => c?.nation === mgr.nation).length * MGR_LINK) : 0;
  return { slots, cards, chem, rating, mgr, strength: Math.round((rating + (chem.total / 33) * 4 + link) * 10) / 10 };
}
/** Strength per player from the manager's country, and its cap. */
export const MGR_LINK = 0.3,
  MGR_LINK_MAX = 1.5;

const poisson = (l: number, rand: () => number) => {
  let k = 0,
    p = Math.exp(-l),
    c = p;
  const u = rand();
  while (u > c && k < 9) {
    k++;
    p *= l / k;
    c += p;
  }
  return k;
};
export const ATTACK: Record<string, number> = {
  ST: 5,
  LW: 4,
  RW: 4,
  CAM: 3,
  LM: 2,
  RM: 2,
  CM: 2,
  CDM: 1,
  LB: 0.6,
  RB: 0.6,
  CB: 0.4,
};
/** Auction over: simulate the match. Each 1 point of strength shifts expected goals by about 9%. */
export function simulate(bs: [Bidder, Bidder], formation: string, rand: () => number): MatchResult {
  const sq = bs.map((b) => squadOf(b, formation)),
    strength = [sq[0].strength, sq[1].strength] as [number, number];
  const goals: Goal[] = [];
  for (const side of [0, 1] as const) {
    const n = poisson(
      1.4 *
        Math.exp(
          (strength[side] - strength[1 - side]) * 0.09 + (sq[side].mgr?.atk ?? 0) - (sq[1 - side].mgr?.def ?? 0),
        ),
      rand,
    );
    const pool = sq[side].slots
      .flatMap((sl, i) => {
        const c = sq[side].cards[i];
        return c ? [{ c, w: (ATTACK[sl.pos] ?? 0) * c.overall }] : [];
      })
      .filter((x) => x.w > 0);
    const tot = pool.reduce((a, x) => a + x.w, 0);
    for (let g = 0; g < n; g++) {
      let u = rand() * tot;
      const who = pool.find((x) => (u -= x.w) <= 0) ?? pool[0];
      goals.push({ side, min: 1 + Math.floor(rand() * 90), cardId: who.c.id });
    }
  }
  goals.sort((a, b) => a.min - b.min);
  const score: [number, number] = [goals.filter((g) => g.side === 0).length, goals.filter((g) => g.side === 1).length];
  if (score[0] !== score[1]) return { score, goals, winner: score[0] > score[1] ? 0 : 1, strength };
  const p0 = 1 / (1 + Math.exp(-(strength[0] - strength[1]) * 0.15)); // shootout leans to the stronger XI
  const winner = (rand() < p0 ? 0 : 1) as 0 | 1,
    lose = 2 + Math.floor(rand() * 3);
  const pens: [number, number] = winner === 0 ? [lose + 1, lose] : [lose, lose + 1];
  return { score, goals, pens, winner, strength };
}
function finish(st: AState, rand: () => number): AState {
  const result = simulate(st.bidders, st.setup.formation, rand);
  const wins = [...st.wins] as [number, number];
  wins[result.winner]++;
  return { ...st, stage: "squads", lot: undefined, phase: "sold", result, wins };
}

/** Players to show less next game: this game's lots plus earlier ones, newest kept. */
export const recentAfter = (st: AState) => [...new Set([...(st.setup.recent ?? []), ...st.used])].slice(-400);

/* ── the reducer ── */
export function newAuction(
  setup: AuctionSetup,
  now: number,
  wins: [number, number] = [0, 0],
  rand: () => number = Math.random,
): AState {
  const st: AState = {
    setup,
    bidders: [
      { name: setup.names[0], budget: setup.budget, team: {} },
      { name: setup.names[1], budget: setup.budget, team: {} },
    ],
    buys: [],
    used: [],
    stage: "auction",
    phase: "reveal",
    nominator: rand() < 0.5 ? 0 : 1,
    passed: [false, false],
    sealed: [null, null],
    deadline: 0,
    until: 0,
    now,
    lotNo: 0,
    wins,
  };
  return draw(st, now, rand);
}

export const eligible = (st: AState, side: 0 | 1) =>
  !!st.lot &&
  canUse(st.bidders[side], st.setup.formation, st.lot.pos) &&
  maxBid(st.bidders[side], st.setup.formation) >= MIN_BID;
export function opening(st: AState) {
  if (!st.lot) return 0;
  const f = st.setup.formation;
  const cap = Math.max(MIN_BID, ...([0, 1] as const).map((s) => (eligible(st, s) ? maxBid(st.bidders[s], f) : 0)));
  return Math.min(startPrice(card(st.lot.cardId), st.setup.budget), cap);
}
export const amountFor = (st: AState, inc: number) =>
  st.bid ? st.bid.amount + inc : opening(st) + (inc === INCS[0] ? 0 : inc);
/** Lowest bid allowed right now (for typed bids). */
export const minNext = (st: AState) => amountFor(st, INCS[0]);
export const canBidAmount = (st: AState, side: 0 | 1, amount: number) =>
  st.stage === "auction" &&
  st.phase === "bidding" &&
  st.setup.bidding === "live" &&
  eligible(st, side) &&
  st.bid?.side !== side &&
  Number.isInteger(amount) &&
  amount >= minNext(st) &&
  amount <= maxBid(st.bidders[side], st.setup.formation);
export const canBid = (st: AState, side: 0 | 1, inc: number) => canBidAmount(st, side, amountFor(st, inc));
export const canSeal = (st: AState, side: 0 | 1) =>
  st.stage === "auction" &&
  st.phase === "bidding" &&
  st.setup.bidding === "sealed" &&
  eligible(st, side) &&
  st.sealed[side] == null;

/* Lucky dip: a bidder who is nearly out of money stops getting lots (they could only nick players for
   the minimum). Their empty slots are filled at once with random players
   at the minimum price: mostly ordinary, sometimes a star. Pure luck, no cherry-picking cheap stars. */
export const DIP_SHARE = 0.04; // "nearly out" = can't bid more than 4% of the starting budget
const DIP_ODDS: Record<Band, number> = { solid: 60, good: 28, star: 9, legend: 3 };
export const needsDip = (st: AState, side: 0 | 1) => {
  const f = st.setup.formation,
    b = st.bidders[side];
  if (!openSlots(b, f).length) return false;
  return maxBid(b, f) < st.setup.budget * DIP_SHARE;
};
export function luckyDip(st: AState, side: 0 | 1, now: number, rand: () => number): AState {
  const f = st.setup.formation;
  const used = new Set(st.used);
  let b = st.bidders[side];
  const buys = [...st.buys];
  for (const slot of openSlots(b, f)) {
    let cands = POOL.filter((c) => !used.has(c.baseId) && fit(c, slot.pos) === "natural");
    if (!cands.length) cands = POOL.filter((c) => !used.has(c.baseId) && fit(c, slot.pos) !== "off");
    const bands = (Object.keys(DIP_ODDS) as Band[]).filter((k) => cands.some((c) => bandOf(c) === k));
    let u = rand() * bands.reduce((a, k) => a + DIP_ODDS[k], 0);
    const band = bands.find((k) => (u -= DIP_ODDS[k]) <= 0) ?? bands[0];
    const pool = cands.filter((c) => bandOf(c) === band);
    const c = pool[Math.floor(rand() * pool.length)];
    const price = Math.min(MIN_BID, b.budget);
    b = award(b, f, { cardId: c.id, pos: slot.pos }, price);
    used.add(c.baseId);
    buys.push({ side, cardId: c.id, price, dip: true });
  }
  const bidders = [...st.bidders] as [Bidder, Bidder];
  bidders[side] = b;
  return { ...st, bidders, buys, used: [...used], dip: { side, at: now, n: buys.length - st.buys.length } };
}

function draw(st: AState, now: number, rand: () => number): AState {
  for (const side of [0, 1] as const) if (needsDip(st, side)) st = luckyDip(st, side, now, rand);
  const used = new Set(st.used);
  const f = st.setup.formation;
  const full = openSlots(st.bidders[0], f).length + openSlots(st.bidders[1], f).length === 0;
  if (full) return finish(st, rand);
  const base = {
    ...st,
    bid: undefined,
    passed: [false, false] as [boolean, boolean],
    sealed: [null, null] as [number | null, number | null],
    sold: undefined,
    lotNo: st.lotNo + 1,
  };
  if (st.setup.nominate === "turns") {
    const nominator = (st.lotNo === 0 ? st.nominator : 1 - st.nominator) as 0 | 1;
    const opts: Lot[] = [];
    const u = new Set(used);
    for (let i = 0; i < 12 && opts.length < 3; i++) {
      const l = nextLot(st.bidders, f, u, rand, new Set(st.setup.recent));
      if (l) {
        opts.push(l);
        u.add(card(l.cardId).baseId);
      }
    }
    if (!opts.length) return finish(st, rand);
    return { ...base, phase: "nominate", nominator, nomOpts: opts, lot: undefined, deadline: now + NOM_WINDOW };
  }
  const lot = nextLot(st.bidders, f, used, rand, new Set(st.setup.recent));
  if (!lot) return finish(st, rand);
  return {
    ...base,
    lot,
    used: [...st.used, card(lot.cardId).baseId],
    phase: "reveal",
    until: now + revealFor(lot.cardId),
  };
}

function settle(st: AState, win: { side: 0 | 1; amount: number } | undefined, now: number, tie = false): AState {
  if (!win || !st.lot) return { ...st, phase: "sold", sold: { side: null, price: 0 }, until: now + UNSOLD_MS };
  const bidders = [...st.bidders] as [Bidder, Bidder];
  bidders[win.side] = award(bidders[win.side], st.setup.formation, st.lot, win.amount);
  return {
    ...st,
    bidders,
    buys: [...st.buys, { side: win.side, cardId: st.lot.cardId, price: win.amount }],
    phase: "sold",
    sold: { side: win.side, price: win.amount, tie },
    until: now + SOLD_MS,
  };
}

function sealedResult(st: AState, now: number, rand: () => number): AState {
  const [a, b] = st.sealed.map((x) => x ?? 0);
  if (!a && !b) return settle(st, undefined, now);
  const tie = a === b;
  const side = (a > b ? 0 : b > a ? 1 : rand() < 0.5 ? 0 : 1) as 0 | 1;
  return { ...settle(st, { side, amount: side === 0 ? a : b }, now, tie), phase: "sealreveal", until: now + SEAL_SHOW };
}

export function auctionReducer(st: AState, act: AAction, now: number, rand: () => number = Math.random): AState {
  const f = st.setup.formation;
  if (act.type === "played") {
    if (!st.result) return st;
    const wins = [...st.wins] as [number, number];
    wins[st.result.winner]--;
    wins[act.result.winner]++;
    return { ...st, result: act.result, wins };
  }
  if (act.type === "rematch") return newAuction({ ...st.setup, recent: recentAfter(st) }, now, st.wins, rand);
  if (act.type === "tick") {
    st = { ...st, now };
    if (st.stage !== "auction") return st;
    if (st.phase === "nominate" && now >= st.deadline)
      return auctionReducer(
        st,
        { type: "nominate", side: st.nominator, idx: Math.floor(rand() * (st.nomOpts?.length ?? 1)) },
        now,
        rand,
      );
    if (st.phase === "reveal" && now >= st.until) {
      if (!eligible(st, 0) && !eligible(st, 1)) return draw(st, now, rand);
      const sealed: [number | null, number | null] = [eligible(st, 0) ? null : 0, eligible(st, 1) ? null : 0];
      return { ...st, phase: "bidding", sealed, deadline: now + (st.setup.bidding === "sealed" ? SEAL_WINDOW : FIRST) };
    }
    if (st.phase === "bidding" && now >= st.deadline)
      return st.setup.bidding === "sealed" ? sealedResult(st, now, rand) : settle(st, st.bid, now);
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
    return {
      ...st,
      lot,
      nomOpts: undefined,
      used: [...st.used, card(lot.cardId).baseId],
      phase: "reveal",
      until: now + revealFor(lot.cardId),
    };
  }
  if (act.type === "bid") {
    const amount = act.amount ?? amountFor(st, act.inc);
    if (!canBidAmount(st, act.side, amount)) return st;
    const other = (1 - act.side) as 0 | 1;
    const passed = [...st.passed] as [boolean, boolean];
    passed[act.side] = false;
    const otherCant = !eligible(st, other) || maxBid(st.bidders[other], f) < amount + INCS[0] || st.passed[other];
    return {
      ...st,
      passed,
      bid: { side: act.side, amount, pending: otherCant ? now + 800 : undefined },
      deadline: Math.max(st.deadline, now + st.setup.reset),
    };
  }
  if (act.type === "pass") {
    if (st.phase !== "bidding" || !eligible(st, act.side) || st.bid?.side === act.side) return st;
    const passed = [...st.passed] as [boolean, boolean];
    passed[act.side] = true;
    const other = (1 - act.side) as 0 | 1;
    const n = { ...st, passed };
    if (st.setup.bidding === "sealed") return auctionReducer(n, { type: "seal", side: act.side, amount: 0 }, now, rand);
    return st.bid || !eligible(st, other) || passed[other] ? settle(n, st.bid, now) : n;
  }
  if (act.type === "seal") {
    if (!canSeal(st, act.side)) return st;
    // cap at maxBid last: the opening price can exceed a poorer bidder's limit
    const amount =
      act.amount <= 0
        ? 0
        : Math.min(maxBid(st.bidders[act.side], f), Math.max(opening(st), Math.round(act.amount / 100) * 100));
    const sealed = [...st.sealed] as [number | null, number | null];
    sealed[act.side] = amount;
    const n = { ...st, sealed };
    return sealed[0] != null && sealed[1] != null ? sealedResult(n, now, rand) : n;
  }
  return st;
}

/* ── Online play: nothing from the other browser is used until it passes these ── */
const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const isSide = (n: unknown): n is 0 | 1 => n === 0 || n === 1;
/** A move the guest may send. Ticks and rematches belong to the host. */
export function validAction(x: unknown): x is AAction {
  const a = x as (Extract<AAction, { type: "bid" }> & { idx?: unknown }) | null;
  switch (a?.type as AAction["type"] | undefined) {
    case "bid":
      return isNum(a!.inc) && (a!.amount === undefined || isNum(a!.amount));
    case "seal":
      return isNum(a!.amount);
    case "nominate":
      return Number.isInteger(a!.idx);
    case "pass":
      return true;
    default:
      return false;
  }
}
/** A state the host may send: enough to know the auction screen can draw it. */
export function validAuction(x: unknown): x is AState {
  const s = x as AState | null;
  const pair = <T>(a: unknown, ok: (v: T) => boolean) =>
    Array.isArray(a) && a.length === 2 && a.every((v) => ok(v as T));
  const isCard = (id: unknown) => typeof id === "string" && !!getCard(id);
  const isLot = (l: Lot) => !!l && isCard(l.cardId) && typeof l.pos === "string";
  return (
    !!s &&
    Object.hasOwn(FORMATIONS, s.setup?.formation) &&
    (s.setup.bidding === "live" || s.setup.bidding === "sealed") &&
    [s.now, s.deadline, s.until, s.lotNo, s.setup.budget].every(isNum) &&
    isSide(s.nominator) &&
    Array.isArray(s.used) &&
    ["auction", "squads"].includes(s.stage) &&
    ["nominate", "reveal", "bidding", "sealreveal", "sold"].includes(s.phase) &&
    pair(
      s.bidders,
      (b: Bidder) =>
        !!b && typeof b.name === "string" && isNum(b.budget) && !!b.team && Object.values(b.team).every(isCard),
    ) &&
    Array.isArray(s.buys) &&
    s.buys.every((b) => !!b && isCard(b.cardId) && isSide(b.side) && isNum(b.price)) &&
    (s.lot == null ? s.phase === "nominate" || s.stage === "squads" : isLot(s.lot)) &&
    (s.nomOpts == null || (Array.isArray(s.nomOpts) && s.nomOpts.every(isLot))) &&
    (s.bid == null || (isSide(s.bid.side) && isNum(s.bid.amount))) &&
    pair(s.passed, (p) => typeof p === "boolean") &&
    pair(s.sealed, (n) => n === null || isNum(n)) &&
    pair(s.wins, isNum) &&
    (s.stage === "auction" ||
      (!!s.result &&
        pair(s.result.score, isNum) &&
        pair(s.result.strength, isNum) &&
        [s.result.pens, s.result.shots, s.result.onTarget].every((p) => p == null || pair(p, isNum)) &&
        isSide(s.result.winner) &&
        Array.isArray(s.result.goals) &&
        s.result.goals.every((g) => !!g && isCard(g.cardId) && isSide(g.side) && isNum(g.min))))
  );
}

/* ── AI bidder ── */
/** What a lot is worth to the AI. It starts from its fair share of the money left (budget split across the
    empty slots by asking price), then reasons like a manager:
    - quality: stars are worth a big premium, because team rating credits every player above the average
      and fillers add little (tested: this alone wins the rating gap against flat bidding)
    - chemistry: same club, league or nation as players it already owns
    - scarcity: few players this good left at the position means fight now
    - denial: the rival needs this position and can afford it, so pay a little more to block them
    - pacing: richer than the rival per empty slot means it can afford to be aggressive
    plus a small stable per-lot mood so it isn't predictable. */
export function aiValue(st: AState, side: 0 | 1): number {
  if (!st.lot) return 0;
  const b = st.bidders[side],
    rv = st.bidders[1 - side],
    f = st.setup.formation,
    n = openSlots(b, f).length;
  const c = card(st.lot.cardId);
  const ask = startPrice(c, st.setup.budget),
    typical = (11 ** 2 * 5.5 * st.setup.budget) / 30000;
  const fair = (b.budget * ask) / (ask + (n - 1) * typical);
  const quality = Math.max(0.35, 1 + (c.overall - 84) * 0.2);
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
  // blocking a rival who needs this exact spot and has the money is worth more the closer they are to done
  const deny = canUse(rv, f, st.lot.pos) && maxBid(rv, f) > ask ? (rn <= 3 ? 1.2 : 1.1) : 1;
  const pace = rn && n ? Math.min(1.15, Math.max(0.9, b.budget / n / (rv.budget / rn || 1))) : 1;
  // several open slots at this position: more of them are coming, so be patient on a so-so player
  const same = openSlots(b, f).filter((x) => x.pos === st.lot!.pos).length;
  const patience = same > 1 && c.overall < 84 ? 0.9 : 1;
  // money left over at the end is wasted: with few slots left and cash to spare, spend it
  const surplus = n <= 4 ? Math.min(1.4, Math.max(1, b.budget / n / typical / 1.2)) : 1;
  const mood = 0.95 + ((hash(`${st.lot.cardId}:${st.lotNo}:${side}`) % 1000) / 1000) * 0.1;
  // one star can't drain the budget: all the premiums together are capped at 2.5x the fair share
  const raw = fair * Math.min(2.5, quality * chem * scarce * deny * pace * patience * surplus) * mood;
  // last slot: spend the leftover cash, but only on a player at least average for the position (or the best left)
  const peers = POOL.filter((x) => !used.has(x.baseId) && fit(x, st.lot!.pos) === "natural"),
    avg = peers.length ? peers.reduce((t, x) => t + x.overall, 0) / peers.length : 0;
  const spend = n === 1 && (c.overall >= avg || better === 0);
  return Math.min(maxBid(b, f), Math.round((spend ? Math.max(raw, b.budget * 0.9) : raw) / 100) * 100);
}

/** The AI's next action for `side`, or null to wait. Call it now and then, not every tick, so it feels human. */
export function aiMove(st: AState, side: 0 | 1, rand: () => number = Math.random): AAction | null {
  if (st.stage !== "auction") return null;
  const f = st.setup.formation,
    rv = st.bidders[1 - side];
  if (st.phase === "nominate") {
    if (st.nominator !== side || !st.nomOpts?.length) return null;
    // nominate the priciest player the rival needs and it doesn't: drain their budget
    const score = (l: Lot) =>
      (canUse(rv, f, l.pos) ? 2 : 0) -
      (canUse(st.bidders[side], f, l.pos) ? 1 : 0) +
      startPrice(card(l.cardId), st.setup.budget) / 1e5;
    const best = st.nomOpts.map((l, i) => ({ i, s: score(l) })).sort((a, b) => b.s - a.s)[0];
    return { type: "nominate", side, idx: rand() < 0.8 ? best.i : Math.floor(rand() * st.nomOpts.length) };
  }
  if (st.phase !== "bidding" || !eligible(st, side)) return null;
  const v = aiValue(st, side);
  if (st.setup.bidding === "sealed") {
    if (st.sealed[side] != null) return null;
    // sealed: shade the bid down when the rival can't afford much (no need to overpay)
    const cap = eligible(st, (1 - side) as 0 | 1) ? maxBid(rv, f) + 100 : opening(st);
    const amt = Math.min(v, Math.max(opening(st), cap));
    return amt >= opening(st) ? { type: "seal", side, amount: amt } : { type: "pass", side };
  }
  if (st.bid?.side === side || st.passed[side]) return null;
  const left = st.deadline - st.now,
    price = amountFor(st, INCS[0]);
  if (price > v) return { type: "pass", side };
  // snipe: when it's comfortably under value, let the clock run and strike late ("going once…")
  if (st.bid && left > 2600 && v - price > INCS[1] && rand() < 0.75) return null;
  // jump bid now and then when the price is still far below what it is willing to pay, to scare the rival off
  const jump = [...INCS].reverse().find((i) => v - amountFor(st, i) > i * 4 && rand() < 0.35);
  const inc = jump ?? INCS[0];
  return canBid(st, side, inc) && amountFor(st, inc) <= v
    ? { type: "bid", side, inc }
    : canBid(st, side, INCS[0])
      ? { type: "bid", side, inc: INCS[0] }
      : { type: "pass", side };
}

/* Pitch Clash: the match. Three lanes (Left wing, Centre, Right wing), two halves of three turns.
   Each turn both sides secretly drop cards from their hand into lanes, paying tempo. Then everything flips.
   The stronger side in each lane pushes that lane's ball toward the other goal. Push it all the way and you score
   (unless the keeper has a save left). Cards stay in their lane for the half; at half-time the lanes clear.
   PlayStyles become card abilities, so placement and combos matter. Fully deterministic: no dice. */
import type { Card } from "./catalog";
import { FORMATIONS, chemistry } from "./squad";

export const LANES = ["Left wing", "Centre", "Right wing"] as const;
export const GOAL_AT = 3; // net lane pushes needed to score
export const BREAK = 10; // win a lane by this much: the ball moves 2
export const HAND_START = 5;
export const TURNS = 3; // per half
export const TEMPO = [2, 3, 4]; // cards you may play each turn
const HOME: Record<string, number> = { LB: 0, LWB: 0, LM: 0, LW: 0, RB: 2, RWB: 2, RM: 2, RW: 2 };
export const homeLane = (pos: string) => HOME[pos] ?? 1;
export const costOf = (_ovr: number) => 1;
export const basePower = (ovr: number) => Math.max(5, Math.round((ovr - 50) / 2));

export type AbilityId =
  "winger" | "finisher" | "playmaker" | "switch" | "engine" | "trickster" | "wall" | "target" | "setpiece";
export const ABILITY: Record<AbilityId, { name: string; icon: string; text: (plus: boolean) => string }> = {
  winger: { name: "Winger", icon: "💨", text: (p) => `+${p ? 5 : 3} on a wing` },
  finisher: {
    name: "Finisher",
    icon: "🎯",
    text: (p) => `Winning this lane pushes the ball 1 extra${p ? ". +2 power" : ""}`,
  },
  playmaker: { name: "Playmaker", icon: "🧠", text: (p) => `Your other cards here +${p ? 3 : 2}` },
  switch: { name: "Switch play", icon: "↔️", text: (p) => `Your cards in the other lanes +${p ? 2 : 1}` },
  engine: { name: "Engine", icon: "🔋", text: (p) => `Play ${p ? 2 : 1} extra card${p ? "s" : ""} next turn` },
  trickster: { name: "Trickster", icon: "🪄", text: (p) => `+${p ? 8 : 5} if you're losing this lane` },
  wall: { name: "Wall", icon: "🧱", text: (p) => `Each enemy card here −${p ? 3 : 2}` },
  target: { name: "Target man", icon: "💪", text: (p) => `+${p ? 3 : 2} for each other card of yours here` },
  setpiece: { name: "Set piece", icon: "🥅", text: (p) => `+${p ? 8 : 5} if the ball here is in their half` },
};
const STYLE_AB: Record<string, AbilityId> = {
  Rapid: "winger",
  "Quick Step": "winger",
  "Finesse Shot": "finisher",
  "Power Shot": "finisher",
  Acrobatic: "finisher",
  "Power Header": "finisher",
  Trivela: "finisher",
  "Incisive Pass": "playmaker",
  "Tiki Taka": "playmaker",
  "Whipped Pass": "playmaker",
  "First Touch": "playmaker",
  "Long Ball Pass": "switch",
  Relentless: "engine",
  "Press Proven": "engine",
  Technical: "trickster",
  Trickster: "trickster",
  Intercept: "wall",
  Anticipate: "wall",
  Block: "wall",
  Jockey: "wall",
  Aerial: "target",
  Bruiser: "target",
  "Dead Ball": "setpiece",
};
export function abilityOf(c: Card): { id: AbilityId; plus: boolean } | null {
  for (const s of c.stylesPlus) if (STYLE_AB[s]) return { id: STYLE_AB[s], plus: true };
  for (const s of c.styles) if (STYLE_AB[s]) return { id: STYLE_AB[s], plus: false };
  return null;
}

export type CondId = "normal" | "packed" | "golden" | "wide" | "muddy" | "spotlight";
export const COND: Record<CondId, { name: string; text: string }> = {
  normal: { name: "Open play", text: "No special rules" },
  packed: { name: "Packed", text: "Max 2 cards per side" },
  golden: { name: "Golden zone", text: "Winning here pushes the ball 1 extra" },
  wide: { name: "Wide open", text: "Home-lane bonus doubled (+6)" },
  muddy: { name: "Muddy", text: "Every card here −2" },
  spotlight: { name: "Big stage", text: "Rare, promo and icon cards +3" },
};
const isShiny = (c: Card) => !["bronze", "silver", "gold"].includes(c.tier);

export interface CCard {
  uid: string;
  card: Card;
  cost: number;
  base: number;
  ability: AbilityId | null;
  plus: boolean;
  captain: boolean;
  chem: number;
  home: number;
  pos: string;
}
export interface ClashTeam {
  name: string;
  cards: CCard[];
  keeper: Card;
}
export interface Placed {
  c: CCard;
  turn: number;
}
export interface LaneSt {
  cards: [Placed[], Placed[]];
  ball: number;
  cond: CondId;
}
export interface SideSt {
  name: string;
  all: CCard[];
  deck: CCard[];
  hand: CCard[];
  saves: number;
  goals: number;
  bonus: number;
  keeper: Card;
}
export interface ClashState {
  sides: [SideSt, SideSt];
  lanes: LaneSt[];
  half: 1 | 2;
  turn: number;
  over: boolean;
}
export interface Action {
  uid: string;
  lane: number;
}

export function makeClashTeam(
  name: string,
  formation: string,
  team: Record<string, Card>,
  captainSlot?: string,
): ClashTeam {
  const slots = FORMATIONS[formation];
  const cards = slots.map((s) => team[s.id]);
  const chem = chemistry(slots, cards).per;
  const outfield = slots.filter((s) => s.pos !== "GK");
  const cap =
    captainSlot ?? outfield.reduce((b, s) => (team[s.id].overall > team[b.id].overall ? s : b), outfield[0]).id;
  const out: CCard[] = [];
  let keeper = cards[0];
  slots.forEach((s, i) => {
    const c = cards[i];
    if (s.pos === "GK") {
      keeper = c;
      return;
    }
    const ab = abilityOf(c);
    out.push({
      uid: `${name}:${s.id}`,
      card: c,
      cost: costOf(c.overall),
      base: basePower(c.overall),
      ability: ab?.id ?? null,
      plus: !!ab?.plus,
      captain: s.id === cap,
      chem: chem[i],
      home: homeLane(s.pos),
      pos: s.pos,
    });
  });
  return { name, cards: out, keeper };
}
export const savesFor = (k: Card) =>
  k.overall >= 87 || k.stylesPlus.some((s) => ["Far Reach", "Footwork", "Cross Claimer"].includes(s)) ? 1 : 0;

const shuffle = <T>(xs: T[], rand: () => number) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
function rollConds(rand: () => number): CondId[] {
  const pool: CondId[] = ["packed", "golden", "wide", "muddy", "spotlight"];
  return [0, 1, 2].map((i) => {
    if (rand() < 0.45) return "normal";
    const c = pool[Math.floor(rand() * pool.length)];
    return c === "wide" && i === 1 ? "golden" : c;
  });
}
function freshHalf(st: ClashState, rand: () => number) {
  const conds = rollConds(rand);
  st.lanes = conds.map((cond) => ({ cards: [[], []], ball: 0, cond }));
  for (const s of st.sides) {
    s.deck = shuffle(s.all, rand);
    s.hand = s.deck.splice(0, HAND_START);
    s.bonus = 0;
  }
}
export function newClash(a: ClashTeam, b: ClashTeam, rand: () => number = Math.random): ClashState {
  const side = (t: ClashTeam): SideSt => ({
    name: t.name,
    all: t.cards,
    deck: [],
    hand: [],
    saves: savesFor(t.keeper),
    goals: 0,
    bonus: 0,
    keeper: t.keeper,
  });
  const st: ClashState = { sides: [side(a), side(b)], lanes: [], half: 1, turn: 1, over: false };
  freshHalf(st, rand);
  return st;
}

export const capOf = (l: LaneSt) => (l.cond === "packed" ? 2 : 3);
export const tempoOf = (st: ClashState, side: 0 | 1) => TEMPO[st.turn - 1] + st.sides[side].bonus;
export const ballFor = (ball: number, side: 0 | 1) => (side === 0 ? ball : -ball);

/** Power of every card in a lane for both sides, plus totals. */
export function lanePowers(st: ClashState, lane: number) {
  const L = st.lanes[lane];
  const pre = ([0, 1] as const).map((side) =>
    L.cards[side].map((pl, i) => {
      const p = pl.c,
        mine = L.cards[side],
        theirs = L.cards[1 - side];
      let v = p.base + p.chem;
      if (p.home === lane) v += L.cond === "wide" ? 6 : 3;
      if (L.cond === "muddy") v -= 2;
      if (L.cond === "spotlight" && isShiny(p.card)) v += 3;
      if (p.ability === "winger" && lane !== 1) v += p.plus ? 5 : 3;
      if (p.ability === "finisher" && p.plus) v += 2;
      if (p.ability === "target") v += (p.plus ? 3 : 2) * (mine.length - 1);
      if (p.ability === "setpiece" && ballFor(L.ball, side) > 0) v += p.plus ? 8 : 5;
      mine.forEach((o, j) => {
        if (j === i) return;
        if (o.c.ability === "playmaker") v += o.c.plus ? 3 : 2;
        if (o.c.captain) v += 2;
      });
      st.lanes.forEach((l2, li) => {
        if (li !== lane)
          l2.cards[side].forEach((o) => {
            if (o.c.ability === "switch") v += o.c.plus ? 2 : 1;
          });
      });
      theirs.forEach((o) => {
        if (o.c.ability === "wall") v -= o.c.plus ? 3 : 2;
      });
      return Math.max(0, v);
    }),
  );
  const preTot = pre.map((xs) => xs.reduce((a, b) => a + b, 0));
  const per = ([0, 1] as const).map((side) =>
    pre[side].map((v, i) => {
      const p = L.cards[side][i].c;
      return p.ability === "trickster" && preTot[1 - side] > preTot[side] ? v + (p.plus ? 8 : 5) : v;
    }),
  );
  return { per, total: per.map((xs) => xs.reduce((a, b) => a + b, 0)) as [number, number] };
}

export function canPlace(st: ClashState, side: 0 | 1, pending: Action[], uid: string, lane: number) {
  const c = st.sides[side].hand.find((x) => x.uid === uid);
  if (!c) return false;
  const spent = pending.reduce((s, a) => s + (st.sides[side].hand.find((x) => x.uid === a.uid)?.cost ?? 0), 0);
  if (spent + c.cost > tempoOf(st, side)) return false;
  return st.lanes[lane].cards[side].length + pending.filter((a) => a.lane === lane).length < capOf(st.lanes[lane]);
}

export interface LaneResult {
  cards: [Placed[], Placed[]];
  per: number[][];
  cond: CondId;
  p: [number, number];
  winner: 0 | 1 | null;
  steps: number;
  from: number;
  to: number;
  goal: 0 | 1 | null;
  saved: boolean;
  why: string[];
}
export interface TurnReport {
  lanes: LaneResult[];
  halftime: boolean;
  over: boolean;
  half: number;
  turn: number;
}

function place(st: ClashState, side: 0 | 1, acts: Action[]) {
  const s = st.sides[side];
  let bonus = 0;
  for (const a of acts) {
    const i = s.hand.findIndex((x) => x.uid === a.uid);
    if (i < 0) continue;
    const L = st.lanes[a.lane];
    if (L.cards[side].length >= capOf(L)) continue;
    const [c] = s.hand.splice(i, 1);
    L.cards[side].push({ c, turn: st.turn });
    if (c.ability === "engine") bonus += c.plus ? 2 : 1;
  }
  return bonus;
}

/** Resolve a turn. Mutates the state and returns what happened, for the reveal animation. */
export function resolveTurn(st: ClashState, a0: Action[], a1: Action[], rand: () => number = Math.random): TurnReport {
  const b0 = place(st, 0, a0),
    b1 = place(st, 1, a1);
  st.sides[0].bonus = b0;
  st.sides[1].bonus = b1;
  const lanes: LaneResult[] = st.lanes.map((L, li) => {
    const { total, per } = lanePowers(st, li);
    const d = total[0] - total[1];
    const from = L.ball;
    const why: string[] = [];
    const snap = { cards: [L.cards[0].slice(), L.cards[1].slice()] as [Placed[], Placed[]], per, cond: L.cond };
    if (d === 0) return { ...snap, p: total, winner: null, steps: 0, from, to: from, goal: null, saved: false, why };
    const w: 0 | 1 = d > 0 ? 0 : 1;
    let steps = 1;
    if (Math.abs(d) >= BREAK) {
      steps++;
      why.push("Breakaway");
    }
    if (L.cards[w].some((p) => p.c.ability === "finisher")) {
      steps++;
      why.push("Finisher");
    }
    if (L.cond === "golden") {
      steps++;
      why.push("Golden zone");
    }
    L.ball += w === 0 ? steps : -steps;
    let goal: 0 | 1 | null = null,
      saved = false;
    if (ballFor(L.ball, w) >= GOAL_AT) {
      const def = st.sides[1 - w];
      if (def.saves > 0) {
        def.saves--;
        saved = true;
      } else {
        st.sides[w].goals++;
        goal = w;
      }
      L.ball = 0;
    }
    return { ...snap, p: total, winner: w, steps, from, to: L.ball, goal, saved, why };
  });
  const rep: TurnReport = { lanes, halftime: false, over: false, half: st.half, turn: st.turn };
  st.turn++;
  if (st.turn > TURNS) {
    if (st.half === 1) {
      st.half = 2;
      st.turn = 1;
      freshHalf(st, rand);
      rep.halftime = true;
    } else {
      st.over = true;
      rep.over = true;
    }
  } else for (const s of st.sides) if (s.deck.length) s.hand.push(s.deck.shift()!);
  return rep;
}

/** AI: tries every way to play its hand and scores the board it would leave. It can't see the rival's hand, but it
    knows their squad and what they've already played, so it guesses a few likely replies (their unplayed
    players, mostly in their home lanes) and picks the play that holds up best against them. */
export function aiActions(st: ClashState, side: 0 | 1, rand: () => number = Math.random, noise = 0.35): Action[] {
  const s = st.sides[side],
    hand = s.hand,
    tempo = tempoOf(st, side),
    foe = (1 - side) as 0 | 1;
  // value of the ball sitting at b (from my side): convex, so a push near goal is worth far more than one at midfield
  const pot = (b: number) => b * (1 + 1.5 * Math.abs(b)) + (b >= GOAL_AT - 1 ? 1.5 : b <= -(GOAL_AT - 1) ? -1.5 : 0);
  const onPitch = new Set(st.lanes.flatMap((L) => L.cards[foe].map((p) => p.c.uid)));
  const unseen = st.sides[foe].all.filter((c) => !onPitch.has(c.uid));
  const guesses: Action[][] = Array.from({ length: 6 }, () => {
    const pool = [...unseen].sort(() => rand() - 0.5),
      load = st.lanes.map((L) => L.cards[foe].length),
      out: Action[] = [];
    for (const c of pool.slice(0, Math.min(tempoOf(st, foe), pool.length))) {
      const want = rand() < 0.7 ? c.home : Math.floor(rand() * 3);
      const lane = [want, 0, 1, 2].find((l) => load[l] < capOf(st.lanes[l]));
      if (lane == null) continue;
      load[lane]++;
      out.push({ uid: c.uid, lane });
    }
    return out;
  });
  let best: Action[] = [],
    bestScore = -Infinity;
  const cur: Action[] = [];
  const evalBoard = () => {
    let sc = 0;
    for (const g of guesses) {
      const placed = g.map((a) => {
        const p = { c: st.sides[foe].all.find((c) => c.uid === a.uid)!, turn: st.turn };
        st.lanes[a.lane].cards[foe].push(p);
        return a.lane;
      });
      st.lanes.forEach((L, li) => {
        const { total } = lanePowers(st, li);
        const d = total[side] - total[foe];
        const bf = ballFor(L.ball, side);
        const win = 1 / (1 + Math.exp(-d / 5)),
          brk = 1 / (1 + Math.exp(-(Math.abs(d) - BREAK) / 2)); // chance the margin is a breakaway (2 steps)
        const gold = L.cond === "golden" ? 1.5 : 1;
        const up = (1 + (d > 0 ? brk : 0)) * gold,
          dn = (1 + (d < 0 ? brk : 0)) * gold;
        sc +=
          (win * (pot(Math.min(bf + up, GOAL_AT)) - pot(bf)) +
            (1 - win) * (pot(Math.max(bf - dn, -GOAL_AT)) - pot(bf))) /
          guesses.length;
      });
      for (const l of placed.reverse()) st.lanes[l].cards[foe].pop();
    }
    return sc / 4 + noise * (rand() - 0.5);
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
}

/* Penalties, for draws */
export type Dir = "L" | "C" | "R";
export function penGoalP(shooter: Card, keeper: Card, sameDir: boolean) {
  if (sameDir) return Math.max(0.2, Math.min(0.55, 0.38 - (keeper.overall - 84) / 100));
  return Math.max(0.7, Math.min(0.96, 0.84 + (shooter.attrs.penalties - 78) / 150));
}
export const penTakers = (t: ClashTeam) =>
  [...t.cards]
    .sort(
      (a, b) =>
        b.card.attrs.penalties + b.card.attrs.composure / 2 - (a.card.attrs.penalties + a.card.attrs.composure / 2),
    )
    .map((c) => c.card);
export function aiPenDir(rand: () => number): Dir {
  const r = rand();
  return r < 0.42 ? "L" : r < 0.84 ? "R" : "C";
}
export function aiDive(hist: Record<Dir, number>, rand: () => number): Dir {
  if (hist.L + hist.C + hist.R >= 2 && rand() < 0.4)
    return (["L", "C", "R"] as Dir[]).reduce((b, d) => (hist[d] > hist[b] ? d : b), "L");
  return aiPenDir(rand);
}

/* Match highlights: a TV-style timeline built FROM the simulated result (simulate() stays the
   source of truth). Goals, scorers, minutes and the final score are exactly the result's; the rest
   (saves, misses, tackles, cards, colour) is deterministic dressing seeded by the result itself, so
   every device in an online game sees the same highlights. */
import { getCard, type Card } from "./catalog";
import { ATTACK, squadOf, type Bidder, type MatchResult } from "./auction";
import { POS_GROUP } from "./ratings";
import { hash, mulberry32 } from "./rng";
import type { Dir } from "./clash";

/** `side` is the side the moment belongs to (attacker, or the booked player's side); `by` credits the keeper/defender. */
export interface HEvent {
  min: number;
  side: 0 | 1;
  kind: "goal" | "save" | "miss" | "stop" | "card" | "info" | "pen";
  who: string;
  text: string;
  by?: string;
  pen?: "goal" | "saved";
}
interface P {
  c: Card;
  pos: string;
}

const card = (id: string) => getCard(id)!;
const pick = <T>(xs: T[], rand: () => number) => xs[Math.floor(rand() * xs.length)];
function weighted<T>(xs: T[], w: (x: T) => number, rand: () => number) {
  let u = rand() * xs.reduce((a, x) => a + w(x), 0);
  return xs.find((x) => (u -= w(x)) <= 0) ?? xs[0];
}

export function highlights(bs: [Bidder, Bidder], formation: string, r: MatchResult): HEvent[] {
  const rand = mulberry32(
    hash(
      `${bs.map((b) => Object.values(b.team).join()).join("|")}#${r.goals.map((g) => `${g.side}${g.min}${g.cardId}`).join()}#${r.score}`,
    ),
  );
  const sq = bs.map((b) => squadOf(b, formation));
  const XI: P[][] = sq.map((s) => s.slots.flatMap((sl, i) => (s.cards[i] ? [{ c: s.cards[i]!, pos: sl.pos }] : [])));
  const gk = (s: number) => (XI[s].find((x) => x.pos === "GK") ?? XI[s][0]).c;
  const shooter = (s: number) => weighted(XI[s], (x) => (ATTACK[x.pos] ?? 0) * x.c.overall + 1, rand).c;
  const defender = (s: number) => {
    const d = XI[s].filter((x) => POS_GROUP[x.pos] === "DEF");
    return pick(d.length ? d : XI[s], rand).c;
  };
  const mid = (s: number) => {
    const m = XI[s].filter((x) => POS_GROUP[x.pos] === "MID");
    return pick(m.length ? m : XI[s], rand).c;
  };
  const name = (s: number) => bs[s].name;
  // [event, order within a minute]: a penalty comes right before its own goal
  const ev: [HEvent, number][] = [];

  r.goals.forEach((g, gi) => {
    const s = card(g.cardId),
      keeper = gk(1 - g.side),
      pen = rand() < 0.18;
    if (pen)
      ev.push([
        {
          min: g.min,
          side: g.side,
          kind: "pen",
          who: s.id,
          by: keeper.id,
          pen: "goal",
          text: `PENALTY to ${name(g.side)}! ${s.short} steps up`,
        },
        gi * 2,
      ]);
    const a = mid(g.side);
    const lines = pen
      ? [`${s.short} scores from the spot!`]
      : [
          `${s.short} smashes it past ${keeper.short}!`,
          `${a.short} slides it through and ${s.short} finishes!`,
          `${s.short} curls it into the top corner!`,
          `${s.short} heads home from a corner!`,
          `${s.short} pounces on the rebound!`,
        ];
    ev.push([{ min: g.min, side: g.side, kind: "goal", who: s.id, text: pick(lines, rand) }, gi * 2 + 1]);
  });
  // chances that did not go in: better XIs make more of them
  for (const side of [0, 1] as const) {
    const n = Math.max(1, Math.min(6, Math.round(2.5 + rand() * 2 + (r.strength[side] - r.strength[1 - side]) * 0.15)));
    for (let i = 0; i < n; i++) {
      const min = 1 + Math.floor(rand() * 90),
        s = shooter(side),
        x = rand();
      if (x < 0.45) {
        const k = gk(1 - side);
        ev.push([
          {
            min,
            side,
            kind: "save",
            who: s.id,
            by: k.id,
            text: pick(
              [
                `${k.short} saves from ${s.short}!`,
                `${k.short} tips ${s.short}'s shot over`,
                `Big chance! ${s.short} is denied by ${k.short}`,
              ],
              rand,
            ),
          },
          99,
        ]);
      } else if (x < 0.75)
        ev.push([
          {
            min,
            side,
            kind: "miss",
            who: s.id,
            text: pick(
              [`${s.short} drags it wide`, `${s.short} hits the post!`, `${s.short} blazes over from close range`],
              rand,
            ),
          },
          99,
        ]);
      else {
        const d = defender(1 - side);
        ev.push([
          {
            min,
            side,
            kind: "stop",
            who: s.id,
            by: d.id,
            text: pick(
              [
                `${d.short} slides in to stop ${s.short}`,
                `${d.short} blocks ${s.short} on the line!`,
                `Last-ditch tackle by ${d.short}`,
              ],
              rand,
            ),
          },
          99,
        ]);
      }
    }
  }
  // now and then a penalty that is saved
  if (rand() < 0.25) {
    const side = (rand() < 0.5 ? 0 : 1) as 0 | 1,
      t = [...XI[side]].filter((x) => x.pos !== "GK").sort((a, b) => b.c.attrs.penalties - a.c.attrs.penalties)[0].c;
    ev.push([
      {
        min: 1 + Math.floor(rand() * 90),
        side,
        kind: "pen",
        who: t.id,
        by: gk(1 - side).id,
        pen: "saved",
        text: `PENALTY to ${name(side)}! ${t.short} steps up`,
      },
      -1,
    ]);
  }
  const nCards = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < nCards; i++) {
    const side = (rand() < 0.5 ? 0 : 1) as 0 | 1,
      who = rand() < 0.6 ? defender(side) : mid(side),
      victim = shooter(1 - side);
    if (ev.some(([e]) => e.kind === "card" && e.who === who.id)) continue;
    ev.push([
      {
        min: 1 + Math.floor(rand() * 90),
        side,
        kind: "card",
        who: who.id,
        text: `Yellow card. ${who.short} hauls down ${victim.short}`,
      },
      99,
    ]);
  }
  for (let i = 0; i < 6; i++) {
    const side = (rand() < 0.5 ? 0 : 1) as 0 | 1,
      x = mid(side),
      y = shooter(side);
    const [who, text] = pick<[Card, string]>(
      [
        [x, `${x.short} drives forward from midfield`],
        [x, `Lovely switch of play from ${x.short}`],
        [y, `${y.short} wins a corner. Cleared`],
        [x, `${x.short} threads it through, just too long`],
        [y, `${gk(1 - side).short} claims a dangerous cross from ${y.short}`],
      ],
      rand,
    );
    ev.push([{ min: 1 + Math.floor(rand() * 89), side, kind: "info", who: who.id, text }, 100]);
  }
  if (r.pens)
    ev.push([
      {
        min: 90,
        side: r.winner,
        kind: "info",
        who: gk(r.winner).id,
        text: `${name(r.winner)} win the shootout ${r.pens[r.winner]}–${r.pens[1 - r.winner]}!`,
      },
      999,
    ]);
  return ev.sort((a, b) => a[0].min - b[0].min || a[1] - b[1]).map(([e]) => e);
}

/** A penalty's outcome is fixed by the timeline; the player's pick decides the story: the corner (taker)
    or the dive (keeper). Saved: keeper guessed right. Scored: the other one went the other way. */
export function penStory(
  outcome: "goal" | "saved",
  pick: Dir,
  takerPicked: boolean,
  salt: number,
): { shot: Dir; dive: Dir } {
  if (outcome === "saved") return { shot: pick, dive: pick };
  const other = (["L", "C", "R"] as Dir[]).filter((d) => d !== pick)[salt % 2];
  return takerPicked ? { shot: pick, dive: other } : { shot: other, dive: pick };
}

/** Who has the upper hand: -1 (side 1 on top) … 1 (side 0 on top), from the last ~12 minutes. */
export function momentum(events: HEvent[], minute: number): number {
  const W: Record<HEvent["kind"], number> = {
    goal: 3,
    pen: 1.5,
    save: 1.2,
    miss: 0.8,
    stop: 0.6,
    info: 0.4,
    card: -0.4,
  };
  const sum = events
    .filter((e) => e.min > minute - 12 && e.min <= minute)
    .reduce((s, e) => s + W[e.kind] * (e.side === 0 ? 1 : -1) * (1 - (minute - e.min) / 12), 0);
  return Math.tanh(sum / 4);
}

export interface PRating {
  side: 0 | 1;
  slot: string;
  id: string;
  r: number;
  goals: number;
}
/** Ratings 3.0–10.0 from what each player did in the timeline; the best is man of the match. */
export function playerRatings(bs: [Bidder, Bidder], formation: string, r: MatchResult, events: HEvent[]): PRating[] {
  const out: PRating[] = [];
  for (const side of [0, 1] as const) {
    const sq = squadOf(bs[side], formation),
      conceded = r.score[1 - side];
    sq.slots.forEach((sl, i) => {
      const c = sq.cards[i];
      if (!c) return;
      const g = POS_GROUP[sl.pos];
      let v = 6.3 + Math.max(-0.4, Math.min(0.4, (c.overall - 82) * 0.03)) + (r.winner === side ? 0.3 : -0.2);
      if (g === "GK") v += conceded ? -0.35 * conceded : 0.7;
      else if (g === "DEF") v += conceded ? -0.15 * conceded : 0.4;
      let goals = 0;
      for (const e of events) {
        if (e.who === c.id) {
          if (e.kind === "goal") {
            v += 1.3;
            goals++;
          } else if (e.kind === "save") v += 0.1;
          else if (e.kind === "miss") v -= 0.2;
          else if (e.kind === "card") v -= 0.4;
          else if (e.kind === "info") v += 0.1;
          else if (e.kind === "pen" && e.pen === "saved") v -= 0.5;
        }
        if (e.by === c.id) v += e.kind === "pen" ? (e.pen === "saved" ? 1 : 0) : 0.6;
      }
      out.push({ side, slot: sl.pos, id: c.id, r: Math.round(Math.max(3, Math.min(10, v)) * 10) / 10, goals });
    });
  }
  return out;
}
export const manOfTheMatch = (rs: PRating[]) =>
  rs.reduce((b, x) => (x.r > b.r || (x.r === b.r && x.goals > b.goals) ? x : b));

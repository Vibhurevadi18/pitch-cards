/* Formations, chemistry and team rating. */
import type { Card } from "./catalog";

export interface Slot {
  id: string;
  pos: string;
  x: number;
  y: number;
}
export const FORMATIONS: Record<string, Slot[]> = {
  "4-3-3": [
    { id: "lw", pos: "LW", x: 17, y: 17 },
    { id: "st", pos: "ST", x: 50, y: 12 },
    { id: "rw", pos: "RW", x: 83, y: 17 },
    { id: "cm1", pos: "CM", x: 27, y: 42 },
    { id: "cm2", pos: "CM", x: 50, y: 48 },
    { id: "cm3", pos: "CM", x: 73, y: 42 },
    { id: "lb", pos: "LB", x: 12, y: 70 },
    { id: "cb1", pos: "CB", x: 36, y: 76 },
    { id: "cb2", pos: "CB", x: 64, y: 76 },
    { id: "rb", pos: "RB", x: 88, y: 70 },
    { id: "gk", pos: "GK", x: 50, y: 92 },
  ],
  "4-2-3-1": [
    { id: "st", pos: "ST", x: 50, y: 11 },
    { id: "lw", pos: "LW", x: 16, y: 30 },
    { id: "cam", pos: "CAM", x: 50, y: 32 },
    { id: "rw", pos: "RW", x: 84, y: 30 },
    { id: "cdm1", pos: "CDM", x: 35, y: 54 },
    { id: "cdm2", pos: "CDM", x: 65, y: 54 },
    { id: "lb", pos: "LB", x: 12, y: 72 },
    { id: "cb1", pos: "CB", x: 36, y: 77 },
    { id: "cb2", pos: "CB", x: 64, y: 77 },
    { id: "rb", pos: "RB", x: 88, y: 72 },
    { id: "gk", pos: "GK", x: 50, y: 92 },
  ],
  "4-4-2": [
    { id: "st1", pos: "ST", x: 36, y: 13 },
    { id: "st2", pos: "ST", x: 64, y: 13 },
    { id: "lm", pos: "LM", x: 12, y: 40 },
    { id: "cm1", pos: "CM", x: 37, y: 45 },
    { id: "cm2", pos: "CM", x: 63, y: 45 },
    { id: "rm", pos: "RM", x: 88, y: 40 },
    { id: "lb", pos: "LB", x: 12, y: 72 },
    { id: "cb1", pos: "CB", x: 36, y: 77 },
    { id: "cb2", pos: "CB", x: 64, y: 77 },
    { id: "rb", pos: "RB", x: 88, y: 72 },
    { id: "gk", pos: "GK", x: 50, y: 92 },
  ],
  "3-5-2": [
    { id: "st1", pos: "ST", x: 37, y: 13 },
    { id: "st2", pos: "ST", x: 63, y: 13 },
    { id: "lm", pos: "LM", x: 10, y: 40 },
    { id: "cm1", pos: "CM", x: 33, y: 46 },
    { id: "cam", pos: "CAM", x: 50, y: 33 },
    { id: "cm2", pos: "CM", x: 67, y: 46 },
    { id: "rm", pos: "RM", x: 90, y: 40 },
    { id: "cb1", pos: "CB", x: 27, y: 75 },
    { id: "cb2", pos: "CB", x: 50, y: 79 },
    { id: "cb3", pos: "CB", x: 73, y: 75 },
    { id: "gk", pos: "GK", x: 50, y: 92 },
  ],
};

const RELATED: Record<string, string[]> = {
  ST: ["CF"],
  CF: ["ST", "CAM"],
  LW: ["LM", "LWB"],
  RW: ["RM", "RWB"],
  LM: ["LW", "LWB"],
  RM: ["RW", "RWB"],
  CAM: ["CF", "CM"],
  CM: ["CAM", "CDM"],
  CDM: ["CM"],
  LB: ["LWB"],
  RB: ["RWB"],
  LWB: ["LB", "LM"],
  RWB: ["RB", "RM"],
  CB: [],
  GK: [],
};
export type Fit = "natural" | "close" | "off";
export function fit(c: Card, pos: string): Fit {
  if (c.positions.includes(pos)) return "natural";
  if (c.positions.some((p) => RELATED[pos]?.includes(p))) return "close";
  return "off";
}

/** Rating lost playing out of position (not even a related role): 10, or 25 when a keeper and an outfielder swap.
    Natural and related roles play at full rating, so the auction (which never places "off" cards) is unaffected. */
export const oopPenalty = (c: Card, pos: string) =>
  fit(c, pos) !== "off" ? 0 : pos === "GK" || c.positions.includes("GK") ? 25 : 10;

/** Chemistry: each player earns 0–3 from teammates sharing their club, league and nation. Icons always max. */
export function chemistry(slots: Slot[], cards: (Card | undefined)[]) {
  const on = cards.map((c, i) => (c && fit(c, slots[i].pos) !== "off" ? c : undefined));
  const count = (key: "club" | "league" | "nation") => {
    const m = new Map<string, number>();
    for (const c of on)
      if (c) {
        if (c.club === "Icons" && key !== "nation") continue;
        m.set(c[key], (m.get(c[key]) ?? 0) + 1);
      }
    return m;
  };
  const club = count("club"),
    league = count("league"),
    nation = count("nation");
  const icons = on.filter((c) => c?.club === "Icons").length;
  const per = on.map((c) => {
    if (!c) return 0;
    if (c.club === "Icons") return 3;
    const cl = club.get(c.club) ?? 0,
      lg = (league.get(c.league) ?? 0) + icons,
      na = nation.get(c.nation) ?? 0;
    const pts =
      (cl >= 8 ? 3 : cl >= 5 ? 2 : cl >= 2 ? 1 : 0) +
      (lg >= 8 ? 3 : lg >= 5 ? 2 : lg >= 3 ? 1 : 0) +
      (na >= 8 ? 3 : na >= 5 ? 2 : na >= 2 ? 1 : 0);
    return Math.min(3, pts);
  });
  return { per, total: per.reduce((a, b) => a + b, 0) };
}

/** Team rating: the average, plus credit for every player above it (rewards stars over depth). */
export function teamRating(ovrs: number[]) {
  if (!ovrs.length) return 0;
  const n = 11,
    sum = ovrs.reduce((a, b) => a + b, 0);
  const avg = sum / n;
  const extra = ovrs.reduce((s, o) => s + Math.max(0, o - avg), 0);
  return Math.min(99, Math.floor((sum + extra) / n + 0.04));
}

/** Pick the best XI for a formation from a pool (greedy, scarcest positions first). */
export function autoPick(slots: Slot[], pool: { uid: string; card: Card }[]) {
  const used = new Set<string>();
  const pick: Record<string, string> = {};
  const order = [...slots].sort(
    (a, b) =>
      pool.filter((p) => fit(p.card, a.pos) === "natural").length -
      pool.filter((p) => fit(p.card, b.pos) === "natural").length,
  );
  for (const s of order) {
    const best = pool
      .filter((p) => !used.has(p.uid) && !used.has(`c:${p.card.baseId}`))
      .map((p) => ({
        p,
        sc: p.card.overall + (fit(p.card, s.pos) === "natural" ? 12 : fit(p.card, s.pos) === "close" ? 4 : -40),
      }))
      .sort((a, b) => b.sc - a.sc)[0];
    if (best) {
      pick[s.id] = best.p.uid;
      used.add(best.p.uid);
      used.add(`c:${best.p.card.baseId}`);
    }
  }
  return pick;
}

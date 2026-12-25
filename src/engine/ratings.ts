/* The rating algorithm.
   Every player is an archetype + a level. The archetype says what they're good and bad at
   (offsets from their level); the level says how good. Age bends pace and stamina down and
   composure, vision and reactions up. A seeded jitter makes two players of the same archetype
   feel different, but the same player always gets the same numbers. Finally the attributes are
   shifted until the position-weighted overall lands exactly on the level. */
import { hash, jitter } from "./rng";

export const OUTFIELD = [
  "acceleration",
  "sprintSpeed",
  "finishing",
  "shotPower",
  "longShots",
  "volleys",
  "penalties",
  "attackingPositioning",
  "shortPassing",
  "longPassing",
  "vision",
  "crossing",
  "curve",
  "fkAccuracy",
  "dribbling",
  "ballControl",
  "agility",
  "balance",
  "reactions",
  "composure",
  "interceptions",
  "defensiveAwareness",
  "standingTackle",
  "slidingTackle",
  "heading",
  "strength",
  "stamina",
  "aggression",
  "jumping",
] as const;
export const GK_KEYS = ["gkDiving", "gkHandling", "gkKicking", "gkReflexes", "gkSpeed", "gkPositioning"] as const;
export type AttrKey = (typeof OUTFIELD)[number] | (typeof GK_KEYS)[number];
export type Attrs = Record<AttrKey, number>;
export type Face = Record<string, number>;

export const ATTR_LABEL: Record<AttrKey, string> = {
  acceleration: "Acceleration",
  sprintSpeed: "Sprint Speed",
  finishing: "Finishing",
  shotPower: "Shot Power",
  longShots: "Long Shots",
  volleys: "Volleys",
  penalties: "Penalties",
  attackingPositioning: "Positioning",
  shortPassing: "Short Passing",
  longPassing: "Long Passing",
  vision: "Vision",
  crossing: "Crossing",
  curve: "Curve",
  fkAccuracy: "FK Accuracy",
  dribbling: "Dribbling",
  ballControl: "Ball Control",
  agility: "Agility",
  balance: "Balance",
  reactions: "Reactions",
  composure: "Composure",
  interceptions: "Interceptions",
  defensiveAwareness: "Def. Awareness",
  standingTackle: "Standing Tackle",
  slidingTackle: "Sliding Tackle",
  heading: "Heading Acc.",
  strength: "Strength",
  stamina: "Stamina",
  aggression: "Aggression",
  jumping: "Jumping",
  gkDiving: "GK Diving",
  gkHandling: "GK Handling",
  gkKicking: "GK Kicking",
  gkReflexes: "GK Reflexes",
  gkSpeed: "GK Speed",
  gkPositioning: "GK Positioning",
};

export const FACE_GROUPS: Record<string, Partial<Record<AttrKey, number>>> = {
  PAC: { acceleration: 0.45, sprintSpeed: 0.55 },
  SHO: { finishing: 0.3, shotPower: 0.2, longShots: 0.15, volleys: 0.1, penalties: 0.05, attackingPositioning: 0.2 },
  PAS: { shortPassing: 0.3, longPassing: 0.2, vision: 0.2, crossing: 0.1, curve: 0.1, fkAccuracy: 0.1 },
  DRI: { dribbling: 0.3, ballControl: 0.25, agility: 0.15, balance: 0.1, reactions: 0.1, composure: 0.1 },
  DEF: { interceptions: 0.2, defensiveAwareness: 0.25, standingTackle: 0.25, slidingTackle: 0.15, heading: 0.15 },
  PHY: { strength: 0.4, stamina: 0.25, aggression: 0.2, jumping: 0.15 },
};

const OVR_WEIGHTS: Record<string, Record<string, number>> = {
  ST: { PAC: 0.1, SHO: 0.45, PAS: 0.05, DRI: 0.2, PHY: 0.2 },
  CF: { PAC: 0.12, SHO: 0.4, PAS: 0.08, DRI: 0.25, PHY: 0.15 },
  LW: { PAC: 0.2, SHO: 0.25, PAS: 0.1, DRI: 0.37, PHY: 0.08 },
  RW: { PAC: 0.2, SHO: 0.25, PAS: 0.1, DRI: 0.37, PHY: 0.08 },
  LM: { PAC: 0.2, SHO: 0.15, PAS: 0.22, DRI: 0.28, DEF: 0.05, PHY: 0.1 },
  RM: { PAC: 0.2, SHO: 0.15, PAS: 0.22, DRI: 0.28, DEF: 0.05, PHY: 0.1 },
  CAM: { PAC: 0.08, SHO: 0.2, PAS: 0.32, DRI: 0.35, PHY: 0.05 },
  CM: { PAC: 0.05, SHO: 0.1, PAS: 0.38, DRI: 0.22, DEF: 0.13, PHY: 0.12 },
  CDM: { PAC: 0.04, SHO: 0.02, PAS: 0.28, DRI: 0.12, DEF: 0.36, PHY: 0.18 },
  LB: { PAC: 0.2, PAS: 0.15, DRI: 0.15, DEF: 0.35, PHY: 0.15 },
  RB: { PAC: 0.2, PAS: 0.15, DRI: 0.15, DEF: 0.35, PHY: 0.15 },
  LWB: { PAC: 0.22, PAS: 0.18, DRI: 0.2, DEF: 0.27, PHY: 0.13 },
  RWB: { PAC: 0.22, PAS: 0.18, DRI: 0.2, DEF: 0.27, PHY: 0.13 },
  CB: { PAC: 0.05, PAS: 0.08, DRI: 0.04, DEF: 0.55, PHY: 0.28 },
  GK: { DIV: 0.23, HAN: 0.22, KIC: 0.05, REF: 0.26, SPD: 0.02, POS: 0.22 },
};

type Off = Partial<Record<AttrKey, number>>;
const NO_DEF: Off = { interceptions: -48, defensiveAwareness: -50, standingTackle: -48, slidingTackle: -52 };
const NO_GK: Off = {
  gkDiving: -70,
  gkHandling: -70,
  gkKicking: -70,
  gkReflexes: -70,
  gkSpeed: -70,
  gkPositioning: -70,
};

const ST_BASE: Off = {
  ...NO_DEF,
  finishing: 6,
  shotPower: 3,
  volleys: 0,
  penalties: -2,
  attackingPositioning: 6,
  shortPassing: -6,
  longPassing: -16,
  vision: -8,
  crossing: -16,
  curve: -8,
  fkAccuracy: -16,
  ballControl: 2,
  agility: -4,
  balance: -6,
  reactions: 4,
  composure: 2,
  heading: -2,
  stamina: -10,
  aggression: -12,
  jumping: -4,
};
const WING_BASE: Off = {
  ...NO_DEF,
  acceleration: 8,
  sprintSpeed: 8,
  dribbling: 6,
  ballControl: 4,
  agility: 7,
  balance: 5,
  finishing: -4,
  attackingPositioning: -1,
  crossing: -4,
  shortPassing: -5,
  vision: -6,
  longPassing: -15,
  curve: -2,
  fkAccuracy: -12,
  strength: -18,
  heading: -26,
  jumping: -14,
  aggression: -18,
  stamina: -4,
  volleys: -8,
  penalties: -6,
};
const MID_BASE: Off = {
  finishing: -12,
  attackingPositioning: -8,
  volleys: -14,
  penalties: -8,
  longShots: -4,
  shotPower: -2,
  crossing: -10,
  curve: -6,
  fkAccuracy: -10,
  acceleration: -8,
  sprintSpeed: -10,
  agility: -6,
  balance: -4,
  interceptions: -12,
  defensiveAwareness: -12,
  standingTackle: -10,
  slidingTackle: -16,
  heading: -14,
  jumping: -12,
  strength: -8,
  aggression: -6,
};
const CB_BASE: Off = {
  defensiveAwareness: 5,
  standingTackle: 5,
  slidingTackle: 3,
  interceptions: 2,
  heading: 4,
  strength: 6,
  jumping: 2,
  aggression: 4,
  shortPassing: -14,
  longPassing: -16,
  vision: -30,
  crossing: -36,
  curve: -32,
  fkAccuracy: -40,
  dribbling: -28,
  ballControl: -20,
  agility: -24,
  balance: -18,
  finishing: -50,
  attackingPositioning: -48,
  volleys: -48,
  shotPower: -28,
  longShots: -42,
  penalties: -40,
  acceleration: -12,
  sprintSpeed: -10,
  composure: -8,
  reactions: -4,
  stamina: -12,
};
const FB_BASE: Off = {
  acceleration: 6,
  sprintSpeed: 6,
  stamina: 4,
  crossing: 0,
  defensiveAwareness: -6,
  standingTackle: -4,
  interceptions: -6,
  slidingTackle: -4,
  dribbling: -6,
  ballControl: -6,
  shortPassing: -6,
  longPassing: -12,
  vision: -16,
  curve: -10,
  fkAccuracy: -24,
  finishing: -32,
  attackingPositioning: -24,
  volleys: -34,
  shotPower: -16,
  longShots: -24,
  penalties: -30,
  heading: -18,
  strength: -14,
  jumping: -10,
  composure: -8,
  agility: -2,
};
const GK_BASE: Off = {
  gkDiving: 2,
  gkHandling: 0,
  gkKicking: -12,
  gkReflexes: 3,
  gkSpeed: -30,
  gkPositioning: 2,
  acceleration: -38,
  sprintSpeed: -36,
  finishing: -75,
  shotPower: -40,
  longShots: -70,
  volleys: -75,
  penalties: -60,
  attackingPositioning: -78,
  shortPassing: -45,
  longPassing: -40,
  vision: -45,
  crossing: -70,
  curve: -70,
  fkAccuracy: -70,
  dribbling: -70,
  ballControl: -55,
  agility: -36,
  balance: -40,
  reactions: -8,
  composure: -30,
  interceptions: -70,
  defensiveAwareness: -70,
  standingTackle: -72,
  slidingTackle: -74,
  heading: -70,
  strength: -20,
  stamina: -45,
  aggression: -50,
  jumping: -22,
};

const mix = (...o: Off[]): Off => Object.assign({}, ...o);
export const ARCHETYPES: Record<string, { label: string; offs: Off }> = {
  STp: {
    label: "Poacher",
    offs: mix(NO_GK, ST_BASE, { finishing: 9, attackingPositioning: 9, strength: -4, dribbling: -3 }),
  },
  STt: {
    label: "Target Man",
    offs: mix(NO_GK, ST_BASE, {
      strength: 9,
      heading: 10,
      jumping: 8,
      shotPower: 6,
      acceleration: -12,
      sprintSpeed: -8,
      agility: -14,
      balance: -12,
      dribbling: -6,
    }),
  },
  STc: {
    label: "Complete Forward",
    offs: mix(NO_GK, ST_BASE, {
      shortPassing: 0,
      vision: 0,
      longPassing: -8,
      dribbling: 2,
      ballControl: 4,
      heading: 2,
    }),
  },
  STs: {
    label: "Speed Striker",
    offs: mix(NO_GK, ST_BASE, {
      acceleration: 10,
      sprintSpeed: 11,
      agility: 4,
      strength: -8,
      heading: -12,
      jumping: -6,
    }),
  },
  Wp: { label: "Pace Winger", offs: mix(NO_GK, WING_BASE, { acceleration: 13, sprintSpeed: 13, finishing: -6 }) },
  Wi: {
    label: "Inside Forward",
    offs: mix(NO_GK, WING_BASE, { finishing: 2, curve: 4, longShots: 2, vision: -2, shortPassing: -2 }),
  },
  AM: {
    label: "Creator",
    offs: mix(
      NO_GK,
      { ...NO_DEF, interceptions: -36, defensiveAwareness: -40, standingTackle: -36, slidingTackle: -44 },
      {
        vision: 6,
        shortPassing: 6,
        ballControl: 6,
        dribbling: 4,
        composure: 4,
        agility: 2,
        balance: 2,
        finishing: -3,
        attackingPositioning: -2,
        curve: 2,
        longShots: 1,
        longPassing: -4,
        crossing: -6,
        fkAccuracy: -4,
        volleys: -8,
        penalties: -4,
        acceleration: -6,
        sprintSpeed: -8,
        strength: -16,
        heading: -28,
        jumping: -18,
        aggression: -18,
        stamina: -6,
      },
    ),
  },
  CMp: {
    label: "Playmaker",
    offs: mix(NO_GK, MID_BASE, {
      shortPassing: 6,
      longPassing: 5,
      vision: 5,
      ballControl: 4,
      composure: 4,
      dribbling: 0,
      reactions: 2,
    }),
  },
  CMb: {
    label: "Box-to-Box",
    offs: mix(NO_GK, MID_BASE, {
      stamina: 9,
      shortPassing: 1,
      longPassing: -2,
      vision: -4,
      interceptions: -5,
      defensiveAwareness: -7,
      standingTackle: -5,
      slidingTackle: -9,
      finishing: -6,
      attackingPositioning: -3,
      shotPower: 3,
      longShots: 0,
      dribbling: -3,
      aggression: 4,
      strength: 0,
    }),
  },
  DMd: {
    label: "Destroyer",
    offs: mix(NO_GK, MID_BASE, {
      interceptions: 6,
      defensiveAwareness: 3,
      standingTackle: 6,
      slidingTackle: 2,
      aggression: 8,
      strength: 2,
      stamina: 5,
      heading: -4,
      jumping: -4,
      shortPassing: -5,
      longPassing: -8,
      vision: -14,
      dribbling: -12,
      ballControl: -8,
      finishing: -34,
      attackingPositioning: -28,
      volleys: -32,
      longShots: -18,
      curve: -20,
    }),
  },
  DMp: {
    label: "Deep Playmaker",
    offs: mix(NO_GK, MID_BASE, {
      shortPassing: 4,
      longPassing: 6,
      vision: 1,
      interceptions: 2,
      defensiveAwareness: 0,
      standingTackle: -2,
      slidingTackle: -6,
      composure: 4,
      dribbling: -8,
      finishing: -26,
      attackingPositioning: -24,
      volleys: -28,
      acceleration: -14,
      sprintSpeed: -14,
    }),
  },
  CBs: { label: "Stopper", offs: mix(NO_GK, CB_BASE) },
  CBb: {
    label: "Ball-Playing CB",
    offs: mix(NO_GK, CB_BASE, {
      shortPassing: -6,
      longPassing: -4,
      vision: -20,
      ballControl: -12,
      composure: -2,
      strength: 2,
      dribbling: -22,
    }),
  },
  FBa: {
    label: "Attacking Full-Back",
    offs: mix(NO_GK, FB_BASE, {
      crossing: 4,
      acceleration: 8,
      sprintSpeed: 8,
      dribbling: -2,
      defensiveAwareness: -8,
      standingTackle: -6,
    }),
  },
  FBp: {
    label: "Playmaking Full-Back",
    offs: mix(NO_GK, FB_BASE, {
      acceleration: -4,
      sprintSpeed: -2,
      crossing: 10,
      longPassing: 12,
      vision: 12,
      shortPassing: 8,
      curve: 10,
      fkAccuracy: 8,
      defensiveAwareness: -4,
      standingTackle: -2,
    }),
  },
  FBd: {
    label: "Defensive Full-Back",
    offs: mix(NO_GK, FB_BASE, {
      defensiveAwareness: 2,
      standingTackle: 4,
      interceptions: 2,
      crossing: -8,
      dribbling: -10,
      acceleration: 2,
      sprintSpeed: 2,
      strength: -6,
    }),
  },
  GK: { label: "Shot Stopper", offs: GK_BASE },
  GKs: {
    label: "Sweeper Keeper",
    offs: mix(GK_BASE, {
      gkKicking: 2,
      gkSpeed: -20,
      shortPassing: -32,
      longPassing: -26,
      acceleration: -28,
      sprintSpeed: -26,
      reactions: -4,
    }),
  },
};

const clamp = (n: number, lo = 1, hi = 99) => Math.max(lo, Math.min(hi, Math.round(n)));

function weighted(a: Attrs, w: Partial<Record<AttrKey, number>>) {
  let s = 0,
    t = 0;
  for (const [k, v] of Object.entries(w)) {
    s += a[k as AttrKey] * (v as number);
    t += v as number;
  }
  return s / t;
}

export function faceOf(a: Attrs, isGK: boolean): Face {
  if (isGK)
    return {
      DIV: a.gkDiving,
      HAN: a.gkHandling,
      KIC: a.gkKicking,
      REF: a.gkReflexes,
      SPD: clamp(weighted(a, FACE_GROUPS.PAC)),
      POS: a.gkPositioning,
    };
  const f: Face = {};
  for (const [g, w] of Object.entries(FACE_GROUPS)) f[g] = clamp(weighted(a, w));
  return f;
}

export function overallOf(pos: string, face: Face): number {
  const w = OVR_WEIGHTS[pos] ?? OVR_WEIGHTS.CM;
  let s = 0,
    t = 0;
  for (const [k, v] of Object.entries(w)) {
    s += (face[k] ?? 50) * v;
    t += v;
  }
  return clamp(s / t);
}

/** Generate a full attribute sheet for a player. Deterministic: same input, same output. */
export function generateAttrs(name: string, arch: string, level: number, age: number, pos: string): Attrs {
  const A = ARCHETYPES[arch] ?? ARCHETYPES.CMb;
  const isGK = pos === "GK";
  const seed = hash(name);
  const keys = [...OUTFIELD, ...GK_KEYS] as AttrKey[];
  const raw = {} as Record<AttrKey, number>;
  keys.forEach((k, i) => {
    let v = level + (A.offs[k] ?? -3) + jitter(seed, i) * 3.2;
    if (age > 28 && (k === "acceleration" || k === "sprintSpeed" || k === "agility" || k === "gkSpeed"))
      v -= (age - 28) * 1.3;
    if (age > 31 && k === "stamina") v -= (age - 31) * 1.4;
    if (k === "composure" || k === "vision" || k === "reactions" || k === "gkPositioning")
      v += Math.max(-4, Math.min(5, (age - 24) * 0.45));
    if (age < 21 && (k === "strength" || k === "composure")) v -= (21 - age) * 1.5;
    raw[k] = v;
  });
  // shift the sheet until the computed overall equals the level (the "anchor" step)
  // only the attributes that count for this position carry the full shift; the rest move half as much
  const w = OVR_WEIGHTS[pos] ?? OVR_WEIGHTS.CM;
  const counts = new Set<AttrKey>();
  for (const [g, gw] of Object.entries(w))
    if (gw >= 0.1) for (const k of Object.keys(FACE_GROUPS[g] ?? {})) counts.add(k as AttrKey);
  if (isGK) GK_KEYS.forEach((k) => counts.add(k));
  const movable = keys.filter((k) => (A.offs[k] ?? 0) > -30);
  let attrs = {} as Attrs;
  for (let pass = 0; pass < 6; pass++) {
    attrs = Object.fromEntries(keys.map((k) => [k, clamp(raw[k], 10, 99)])) as Attrs;
    const ovr = overallOf(pos, faceOf(attrs, isGK));
    const d = level - ovr;
    if (d === 0) break;
    for (const k of movable) raw[k] += counts.has(k) ? d : d / 2;
  }
  return attrs;
}

export const POS_GROUP: Record<string, "GK" | "DEF" | "MID" | "ATT"> = {
  GK: "GK",
  CB: "DEF",
  LB: "DEF",
  RB: "DEF",
  LWB: "DEF",
  RWB: "DEF",
  CDM: "MID",
  CM: "MID",
  CAM: "MID",
  LM: "MID",
  RM: "MID",
  LW: "ATT",
  RW: "ATT",
  ST: "ATT",
  CF: "ATT",
};

/** What a card sells for. Far below its market price, and flatter: a pack gives back less than it cost on average, yet a big pull pays. */
export const resale = (price: number) => Math.round(3 * price ** 0.6);
export function priceOf(overall: number, tierMult: number) {
  const o = overall;
  const curve =
    o < 70
      ? 150 + o * 6
      : o < 80
        ? 600 + (o - 70) * 260
        : o < 86
          ? 3200 + (o - 80) ** 2 * 900 + (o - 80) * 1800
          : 46000 + (o - 86) ** 2 * 11000;
  return Math.round((curve * tierMult) / 50) * 50;
}
export { clamp };

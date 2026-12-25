/* Builds the card catalogue once at startup: base cards from the roster, then promo cards
   chosen by algorithm (Team of the Year, Team of the Week, Future Stars). */
import FORM from "../data/form.json";
import { ROSTER, ICONS, GOATS, PRIMES } from "../data/roster";
import { BIO, ageOn } from "../data/bio";
import { CLUBS } from "../data/clubs";
import {
  generateAttrs,
  faceOf,
  overallOf,
  priceOf,
  POS_GROUP,
  clamp,
  type Attrs,
  type Face,
  type AttrKey,
} from "./ratings";
import { mulberry32, slug } from "./rng";

export type Tier =
  | "bronze"
  | "silver"
  | "gold"
  | "rare_gold"
  | "totw"
  | "future"
  | "toty"
  | "icon"
  | "goat"
  | "prime"
  | "flashback"
  | "evo";
export const TIER_INFO: Record<Tier, { label: string; mult: number }> = {
  bronze: { label: "Bronze", mult: 0.5 },
  silver: { label: "Silver", mult: 0.75 },
  gold: { label: "Gold", mult: 1 },
  rare_gold: { label: "Rare Gold", mult: 1.25 },
  totw: { label: "Team of the Week", mult: 1.7 },
  future: { label: "Future Stars", mult: 2 },
  toty: { label: "Team of the Year", mult: 3.2 },
  icon: { label: "Icon", mult: 2.6 },
  goat: { label: "GOAT · Prime", mult: 4 },
  prime: { label: "Prime", mult: 3 },
  flashback: { label: "Flashback", mult: 2.2 },
  evo: { label: "Evolution", mult: 1.4 },
};

export interface Card {
  form?: number; // rating points from live form (current cards only)
  id: string;
  baseId: string;
  name: string;
  short: string;
  club: string;
  league: string;
  nation: string;
  positions: string[];
  arch: string;
  tier: Tier;
  overall: number;
  face: Face;
  attrs: Attrs;
  age: number;
  foot: "R" | "L";
  wf: number;
  sm: number;
  styles: string[];
  stylesPlus: string[];
  height: number;
  price: number;
}

const SHORT: Record<string, string> = {
  "Jobe Bellingham": "Jobe",
  "Vinícius Júnior": "Vini Jr.",
  "Lamine Yamal": "Lamine Yamal",
  "Cristiano Ronaldo": "Ronaldo",
  "Son Heung-min": "Son",
  "Kim Min-jae": "Kim",
  "Lee Kang-in": "Lee",
  "Ronaldo Nazário": "R9",
  "Luis Suárez Charris": "Luis Suárez",
  "André-Frank Zambo Anguissa": "Anguissa",
  "Trent Alexander-Arnold": "Alexander-Arnold",
  "Alexis Mac Allister": "Mac Allister",
  "João Pedro": "João Pedro",
  "Randal Kolo Muani": "Kolo Muani",
  "Emile Smith Rowe": "Smith Rowe",
  "Jørgen Strand Larsen": "Strand Larsen",
  "Luiz Júnior": "Luiz Júnior",
  "Giovani Lo Celso": "Lo Celso",
  "Amad Diallo": "Amad",
  "Roberto Carlos": "Roberto Carlos",
  "Alessandro Del Piero": "Del Piero",
  "Roque Santa Cruz": "Santa Cruz",
  "Abedi Pelé": "Abedi Pelé",
  "Rui Costa": "Rui Costa",
  "Park Ji-sung": "Park",
  "Juninho Pernambucano": "Juninho",
};
const shortName = (n: string) => {
  if (SHORT[n]) return SHORT[n];
  const parts = n.split(" ");
  if (parts.length === 1) return n;
  const particles = ["van", "de", "di", "da", "dos", "der", "ter", "el", "le", "la"];
  const i = parts.findIndex((p, k) => k > 0 && particles.includes(p.toLowerCase()));
  return i > 0 ? parts.slice(i).join(" ") : parts[parts.length - 1];
};

/** Spelling corrected later: the attributes stay seeded by the old one, so nobody's numbers change. */
const SEED: Record<string, string> = {
  "Péter Gulácsi": "Peter Gulácsi",
  "Fábio Silva": "Fabio Silva",
  "Hugo Ekitike": "Hugo Ekitiké",
};

function build(line: string, isIcon: boolean): Card | null {
  const f = line.split("|").map((s) => s.trim());
  if (f.length < 10) return null;
  const [name, club, nation, posStr, arch, lvl, age, foot, wf, sm, styleStr = ""] = f;
  const level = +lvl;
  if (!level) return null;
  const positions = posStr.split("/");
  const attrs = generateAttrs(SEED[name] ?? name, arch, level, +age, positions[0]);
  const isGK = positions[0] === "GK";
  const face = faceOf(attrs, isGK);
  const overall = overallOf(positions[0], face);
  const styles: string[] = [],
    stylesPlus: string[] = [];
  for (const s of styleStr
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean))
    (s.endsWith("+") ? stylesPlus : styles).push(s.replace(/\+$/, ""));
  const info = CLUBS[club];
  const tier: Tier = isIcon
    ? "icon"
    : overall >= 75
      ? overall >= 84 || (overall >= 80 && stylesPlus.length)
        ? "rare_gold"
        : "gold"
      : overall >= 65
        ? "silver"
        : "bronze";
  const bio = BIO.get(name);
  const id = slug(name);
  return {
    id,
    baseId: id,
    name,
    short: shortName(name),
    club,
    league: info?.league ?? "Rest of World",
    nation,
    positions,
    arch,
    tier,
    overall,
    face,
    attrs,
    age: isIcon || !bio ? +age : ageOn(bio.born),
    foot: foot as "R" | "L",
    wf: +wf,
    sm: +sm,
    styles,
    stylesPlus,
    height: bio?.height ?? 180,
    price: priceOf(overall, TIER_INFO[tier].mult),
  };
}

/** Boost a card into a promo version: raises the attributes that matter for its position.
    `cap` is the highest rating a promo may reach: the boost shrinks until the overall fits. */
export function boost(c: Card, tier: Tier, by: number, suffix: string, cap = 99): Card {
  for (let b = by; b > 0; b--) {
    const x = boostBy(c, tier, b, suffix);
    if (x.overall <= Math.max(cap, c.overall)) return x;
  }
  return boostBy(c, tier, 0, suffix);
}
function boostBy(c: Card, tier: Tier, by: number, suffix: string): Card {
  const a = { ...c.attrs };
  const g = POS_GROUP[c.positions[0]];
  const focus: AttrKey[] =
    g === "GK"
      ? ["gkDiving", "gkHandling", "gkReflexes", "gkPositioning", "gkKicking"]
      : (Object.keys(a) as AttrKey[]).filter((k) => !k.startsWith("gk") && a[k] >= c.overall - 22);
  for (const k of focus) a[k] = clamp(a[k] + by + (a[k] > 90 ? -Math.floor(by / 3) : 0));
  const face = faceOf(a, g === "GK");
  const overall = overallOf(c.positions[0], face);
  return {
    ...c,
    id: `${c.baseId}-${suffix}`,
    tier,
    attrs: a,
    face,
    overall,
    price: priceOf(overall, TIER_INFO[tier].mult),
  };
}

const FORM_433 = ["GK", "LB", "CB", "CB", "RB", "CM", "CM", "CM", "LW", "ST", "RW"];
const fits = (c: Card, pos: string) =>
  c.positions.includes(pos) ||
  (pos === "CM" && (c.positions.includes("CAM") || c.positions.includes("CDM"))) ||
  (pos === "LB" && c.positions.includes("LWB")) ||
  (pos === "RB" && c.positions.includes("RWB"));

/** Greedy best XI for a 4-3-3. */
export function bestXI(pool: Card[], used = new Set<string>()) {
  const out: Card[] = [];
  for (const pos of FORM_433) {
    const c = pool.filter((p) => !used.has(p.baseId) && fits(p, pos)).sort((a, b) => b.overall - a.overall)[0];
    if (c) {
      out.push(c);
      used.add(c.baseId);
    }
  }
  return out;
}

export function weekNumber(d = new Date()) {
  return Math.floor((d.getTime() - new Date(2026, 0, 5).getTime()) / (7 * 864e5));
}

/** Live form: goals in the last 30 days (src/data/form.json, refreshed daily) lift a current card by 1 to 3. */
export const formBoost = (name: string) => {
  const g = (FORM as Record<string, number>)[name] ?? 0;
  return g >= 7 ? 3 : g >= 5 ? 2 : g >= 3 ? 1 : 0;
};
const FORM_CAP = 92; // form never lifts a current player into legend territory
const ICON_BONUS = 2;
// Evolution: standout 2025/26 seasons, upgraded by how good the form was (+2..+4)
const EVOS: [string, number][] = [
  ["Nico O'Reilly", 4],
  ["Elliot Anderson", 3],
  ["Matheus Nunes", 3],
  ["Senne Lammens", 4],
  ["Eric García", 3],
  ["Marcos Llorente", 3],
  ["Yan Diomande", 4],
  ["Endrick", 4],
  ["Hugo Ekitike", 3],
  ["Morgan Rogers", 3],
  ["Rayan Cherki", 2],
  ["Lennart Karl", 4],
  ["Kenan Yıldız", 3],
  ["Nico Paz", 3],
  ["João Pedro", 2],
];
// Flashback: current veterans at a famous past peak: [name, club that season, peak level, age then]
const FLASHBACKS: [string, string, number, number][] = [
  ["Mohamed Salah", "Liverpool", 93, 25],
  ["Jan Oblak", "Atlético Madrid", 92, 27],
  ["Alisson", "Liverpool", 91, 26],
  ["Joshua Kimmich", "Bayern Munich", 91, 25],
  ["Victor Osimhen", "Napoli", 91, 24],
  ["Bruno Fernandes", "Manchester United", 90, 26],
  ["Bernardo Silva", "Manchester City", 89, 24],
  ["Marquinhos", "Paris Saint-Germain", 89, 26],
  ["Granit Xhaka", "Bayer Leverkusen", 88, 31],
  ["Yassine Bounou", "Sevilla", 88, 31],
  ["Theo Hernández", "AC Milan", 88, 24],
];
// Prime cards of current players, at their best season: [name, club then, peak level, age then]
const PEAKS: [string, string, number, number][] = [
  ["Hakan Çalhanoğlu", "Inter", 88, 30],
  ["Antonio Rüdiger", "Real Madrid", 88, 31],
  ["Emiliano Martínez", "Aston Villa", 89, 30],
  ["Mike Maignan", "AC Milan", 89, 26],
  ["Yann Sommer", "Inter", 88, 34],
  ["Andy Robertson", "Liverpool", 88, 25],
  ["João Cancelo", "Manchester City", 88, 28],
  ["John Stones", "Manchester City", 87, 29],
  ["Jack Grealish", "Manchester City", 87, 27],
  ["Serge Gnabry", "Bayern Munich", 88, 25],
  ["Leon Goretzka", "Bayern Munich", 87, 25],
  ["Milan Škriniar", "Inter", 87, 26],
  ["Mateo Kovačić", "Manchester City", 86, 29],
  ["Giovanni Di Lorenzo", "Napoli", 86, 29],
  ["Stanislav Lobotka", "Napoli", 86, 28],
  ["Rodrigo De Paul", "Atlético Madrid", 86, 28],
  ["José María Giménez", "Atlético Madrid", 86, 26],
  ["Gerard Moreno", "Villarreal", 86, 29],
  ["Dani Parejo", "Villarreal", 86, 32],
  ["Harry Maguire", "Manchester United", 85, 26],
  ["Édouard Mendy", "Al Ahli", 86, 30],
  ["Olivier Giroud", "AC Milan", 85, 35],
  ["Leandro Trossard", "Arsenal", 85, 29],
  ["Ollie Watkins", "Aston Villa", 86, 28],
  ["Francesco Acerbi", "Inter", 85, 35],
  ["João Palhinha", "Bayern Munich", 85, 28],
  ["Nathan Aké", "Manchester City", 85, 28],
  ["Kevin Trapp", "Eintracht Frankfurt", 85, 31],
];
const CATALOG_BASE = (base: Card[], id: string) => base.find((c) => c.baseId === id)!;

function buildCatalog() {
  const seen = new Set<string>();
  const base = (
    ROSTER.trim()
      .split("\n")
      .map((l) => build(l, false))
      .filter(Boolean) as Card[]
  ).map((c) => {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      return c;
    }
    const id = `${c.id}-${slug(c.club)}`;
    seen.add(id);
    return { ...c, id, baseId: id };
  });
  // in-form players: same card, higher rating, always below their own prime
  const peakOf = new Map(
    [...GOATS.trim().split("\n"), ...PRIMES.trim().split("\n")]
      .map((l) => l.split("|"))
      .map((f) => [f[0].trim(), +f[5]])
      .concat(PEAKS.map((p) => [p[0], p[2]])) as [string, number][],
  );
  base.forEach((c, i) => {
    const by = formBoost(c.name);
    if (!by) return;
    for (let want = Math.min(c.overall + by, FORM_CAP, (peakOf.get(c.name) ?? 99) - 1); want > c.overall; want--)
      for (let k = 1; k <= 8; k++) {
        const x = boostBy(c, c.tier, k, "form");
        if (x.overall === want) {
          base[i] = { ...x, id: c.id, form: want - c.overall };
          return;
        }
      }
  });
  // legends get +2 on their roster level
  const icons = ICONS.trim()
    .split("\n")
    .map((l) =>
      build(
        l.replace(/^((?:[^|]*\|){5})(\d+)/, (_, pre, lv) => pre + Math.min(99, +lv + ICON_BONUS)),
        true,
      ),
    )
    .filter(Boolean) as Card[];
  // GOAT prime cards: same baseId as the player's other card, so one version per auction
  const special = (list: string, tier: Tier) =>
    (
      list
        .trim()
        .split("\n")
        .map((l) => build(l, true))
        .filter(Boolean) as Card[]
    ).map((c) => ({ ...c, id: `${c.baseId}-${tier}`, tier, price: priceOf(c.overall, TIER_INFO[tier].mult) }));
  const goats = special(GOATS, "goat"),
    primes = special(PRIMES, "prime");
  const byName = (n: string) => base.find((c) => c.name === n)!;
  // Team of the Year: the algorithm's best XI
  const toty = bestXI(base).map((c) => boost(c, "toty", 4, "toty", 98));
  // Future Stars: best 8 players aged 21 or under
  const future = base
    .filter((c) => c.age <= 21 && c.overall >= 74)
    .sort((a, b) => b.overall - a.overall)
    .filter((c) => c.overall < 88)
    .slice(0, 8)
    .map((c) => boost(c, "future", 3, "fs", 88));
  // Team of the Week: a seeded weekly pick of in-form golds
  const rand = mulberry32(weekNumber() * 7919 + 13);
  const form = base.filter((c) => c.overall >= 76 && c.overall <= 85).map((c) => ({ c, k: c.overall + rand() * 18 }));
  const totw = bestXI(
    form
      .sort((a, b) => b.k - a.k)
      .map((x) => x.c)
      .map((c, i) => ({ ...c, overall: 1000 - i })),
  ).map((c) => boost(CATALOG_BASE(base, c.baseId), "totw", 2, "totw", 88));
  const evo = EVOS.map(([n, by]) => boost(byName(n), "evo", by, "evo", 93));
  const peaks = PEAKS.map(([n, club, lvl, age]) => {
    const c = boost(byName(n), "prime", lvl - byName(n).overall + 3, "prime", lvl);
    return { ...c, club, league: CLUBS[club]?.league ?? c.league, age };
  });
  const flashback = FLASHBACKS.map(([n, club, lvl, age]) => {
    const c = boost(byName(n), "flashback", lvl - byName(n).overall + 2, "flashback", Math.min(94, lvl));
    return { ...c, club, league: CLUBS[club]?.league ?? c.league, age };
  });
  // a player can have both a current card and a peak (Prime/GOAT) one; they share a baseId, so an auction deals only one of them
  const all = [...base, ...icons, ...goats, ...primes, ...peaks, ...toty, ...future, ...totw, ...evo, ...flashback];
  // promo line-ups change (weekly, or with ratings): cards people already own must keep existing, they just aren't dealt any more
  const past = base.flatMap((c) => [
    boost(c, "totw", 2, "totw", 88),
    boost(c, "future", 3, "fs", 88),
    boost(c, "toty", 4, "toty", 98),
  ]);
  const byId = new Map([...past, ...base, ...all].map((c) => [c.id, c]));
  return { all, base, icons, toty, future, totw, evo, flashback, byId };
}

export const CATALOG = buildCatalog();
export const getCard = (id: string) => CATALOG.byId.get(id);

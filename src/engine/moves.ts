/* One word for what a player does best, printed on the card. */
import { CATALOG, type Card } from "./catalog";
import type { AttrKey } from "./ratings";

/** What each move is made of. The ball skills carry the names of the match's own tricks and strikes (kick.ts). */
const MOVE = {
  BURST: ["acceleration"],
  JET: ["sprintSpeed"],
  SNIPER: ["finishing"],
  ROCKET: ["shotPower"],
  THUNDER: ["longShots"],
  VOLLEY: ["volleys"],
  GHOST: ["attackingPositioning"],
  ICE: ["penalties", "composure"],
  TEMPO: ["shortPassing"],
  PINPOINT: ["longPassing"],
  RADAR: ["vision"],
  WHIP: ["crossing"],
  CURLER: ["curve", "finishing"],
  KNUCKLE: ["fkAccuracy", "shotPower"],
  TRIVELA: ["curve", "shortPassing"],
  SILK: ["dribbling"],
  GLUE: ["ballControl"],
  TWIST: ["agility"],
  ELASTICO: ["dribbling", "acceleration"],
  ROULETTE: ["ballControl", "balance"],
  NUTMEG: ["dribbling", "composure"],
  THIEF: ["interceptions"],
  WALL: ["defensiveAwareness"],
  CRUNCH: ["standingTackle", "slidingTackle"],
  HAMMER: ["heading"],
  TANK: ["strength"],
  ENGINE: ["stamina"],
  BEAST: ["aggression"],
  SPRING: ["jumping"],
  CAT: ["gkDiving"],
  GLOVES: ["gkHandling"],
  REFLEX: ["gkReflexes"],
  SHUTTER: ["gkPositioning"],
  CANNON: ["gkKicking"],
  // only ever given by name, below
  PANENKA: [],
  RABONA: [],
  RAINBOW: [],
  SCORPION: [],
  BICYCLE: [],
} satisfies Record<string, AttrKey[]>;
export type Move = keyof typeof MOVE;
export const MOVES = Object.keys(MOVE) as Move[];

/** The moves that suit a job, so no striker is sold on his tackling. */
const JOB: Record<string, Move[]> = {
  keeper: ["CAT", "GLOVES", "REFLEX", "SHUTTER", "CANNON"],
  centre: ["WALL", "THIEF", "CRUNCH", "HAMMER", "TANK", "BEAST", "SPRING", "PINPOINT", "JET"],
  full: ["JET", "BURST", "WHIP", "ENGINE", "THIEF", "CRUNCH", "BEAST", "TEMPO", "TRIVELA"],
  holder: ["THIEF", "CRUNCH", "ENGINE", "BEAST", "TEMPO", "PINPOINT", "THUNDER", "TANK", "GLUE", "WALL"],
  middle: [
    "TEMPO",
    "PINPOINT",
    "RADAR",
    "ENGINE",
    "GLUE",
    "THUNDER",
    "TRIVELA",
    "ROULETTE",
    "KNUCKLE",
    "THIEF",
    "GHOST",
  ],
  maker: ["RADAR", "TRIVELA", "CURLER", "NUTMEG", "ROULETTE", "GLUE", "TWIST", "KNUCKLE", "THUNDER", "GHOST", "BURST"],
  wing: ["BURST", "JET", "SILK", "ELASTICO", "NUTMEG", "TWIST", "WHIP", "CURLER", "TRIVELA", "ROCKET", "GHOST"],
  striker: ["SNIPER", "ROCKET", "VOLLEY", "GHOST", "HAMMER", "TANK", "ICE", "JET", "BURST", "CURLER", "SILK", "SPRING"],
};
const JOB_OF: Record<string, string> = {
  GK: "keeper",
  CB: "centre",
  LB: "full",
  RB: "full",
  LWB: "full",
  RWB: "full",
  CDM: "holder",
  CM: "middle",
  CAM: "maker",
  LM: "wing",
  RM: "wing",
  LW: "wing",
  RW: "wing",
};
const jobOf = (pos: string) => JOB_OF[pos] ?? "striker";

/** Moves people remember them for, whatever the numbers say. */
export const FAMOUS: Record<string, Move> = {
  "Luka Modrić": "TRIVELA",
  "Lamine Yamal": "TRIVELA",
  "Zinedine Zidane": "ROULETTE",
  "Ronaldinho": "ELASTICO",
  "Jay-Jay Okocha": "RAINBOW",
  "Neymar": "RAINBOW",
  "Andrea Pirlo": "PANENKA",
  "Francesco Totti": "PANENKA",
  "Ángel Di María": "RABONA",
  "Rayan Cherki": "RABONA",
  "Olivier Giroud": "SCORPION",
  "Henrikh Mkhitaryan": "SCORPION",
  "Zlatan Ibrahimović": "BICYCLE",
  "Wayne Rooney": "BICYCLE",
  "Gareth Bale": "BICYCLE",
  "Rivaldo": "BICYCLE",
  "Pelé": "BICYCLE",
  "Hugo Sánchez": "BICYCLE",
  "Cristiano Ronaldo": "KNUCKLE",
  "Juninho Pernambucano": "KNUCKLE",
  "David Beckham": "CURLER",
  "Arjen Robben": "CURLER",
  "Alessandro Del Piero": "CURLER",
  "Thierry Henry": "CURLER",
  "Luis Suárez": "NUTMEG",
  "Juan Román Riquelme": "NUTMEG",
  "Johan Cruyff": "TWIST",
  "Lionel Messi": "GLUE",
  "Dennis Bergkamp": "GLUE",
  "Diego Maradona": "SILK",
  "Marco van Basten": "VOLLEY",
  "Roberto Carlos": "ROCKET",
  "Steven Gerrard": "THUNDER",
  "Frank Lampard": "GHOST",
  "Kylian Mbappé": "JET",
  "Erling Haaland": "SNIPER",
  "Kevin De Bruyne": "RADAR",
  "Mesut Özil": "RADAR",
  "N'Golo Kanté": "ENGINE",
  "Sergio Ramos": "HAMMER",
  "Virgil van Dijk": "WALL",
  "Paolo Maldini": "WALL",
  "Franz Beckenbauer": "PINPOINT",
  "Alessandro Nesta": "CRUNCH",
  "Cafu": "JET",
  "Xavi": "TEMPO",
  "Garrincha": "SILK",
  "Ronaldo Nazário": "ELASTICO",
  "Alan Shearer": "ROCKET",
  "Paulo Dybala": "CURLER",
  "Antoine Griezmann": "GHOST",
};

type Who = Pick<Card, "attrs" | "positions"> & { name?: string };
const rate = (c: Who, m: Move) => MOVE[m].reduce((n, k) => n + c.attrs[k], 0) / MOVE[m].length;

/** Average and spread of every move among players with the same job. */
let norms: Map<string, [mean: number, spread: number]> | undefined;
function norm(job: string, m: Move) {
  if (!norms) {
    norms = new Map();
    for (const [j, moves] of Object.entries(JOB)) {
      const same = CATALOG.all.filter((c) => jobOf(c.positions[0]) === j);
      for (const mv of moves) {
        const v = same.map((c) => rate(c, mv)),
          mean = v.reduce((a, b) => a + b, 0) / v.length;
        norms.set(j + mv, [mean, Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1]);
      }
    }
  }
  return norms.get(job + m)!;
}

/** The famous one, or else what he does best compared with others in his job (nearly all of them are quick). */
export function moveOf(card: Who): Move {
  const known = card.name && FAMOUS[card.name];
  if (known) return known;
  const job = jobOf(card.positions[0]);
  let best = JOB[job][0],
    top = -Infinity;
  for (const m of JOB[job]) {
    const [mean, spread] = norm(job, m),
      z = (rate(card, m) - mean) / spread;
    if (z > top) {
      top = z;
      best = m;
    }
  }
  return best;
}

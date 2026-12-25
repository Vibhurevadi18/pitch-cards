/* Snow Goals: name a footballer (or a club), the rarer the better, and he takes the shot himself.
   Questions are made from data/players.json (scripts/quiz-players.py), so every answer is checked against the same list. */
import { CLUBS, NATIONS } from "../data/clubs";
import { norm } from "../data/careers";
import { CATALOG, type Card } from "./catalog";
import { slug } from "./art";
import type { Act } from "./kick";
import { hash, mulberry32 } from "./rng";

export interface Raw {
  clubs: string[];
  counts: number[];
  lands: string[];
  players: string[];
}
export interface Star {
  name: string;
  /** Wikipedia editions with a page on him: how famous he is */
  fame: number;
  lands: string[];
  pos: string;
  born: number;
  clubs: string[];
  flags: string;
}
export interface Question {
  text: string;
  hint: string;
  kind: "player" | "club";
  /** the club question's man: he takes the shot */
  about?: Star;
  /** every right answer, best known first */
  answers: string[];
}
export interface Answer {
  name: string;
  points: number;
}

export const ROUND = 7,
  SECONDS = 25,
  /** goals that earn the day's present */
  PRESENT = 5;

export const read = (raw: Raw): Star[] =>
  raw.players.map((l) => {
    const [name, fame, lands, pos, born, clubs, flags] = l.split("|"),
      pick = (s: string, from: string[]) => (s ? s.split(",").map((i) => from[+i]) : []);
    return { name, fame: +fame, lands: pick(lands, raw.lands), pos, born: +born, clubs: pick(clubs, raw.clubs), flags };
  });

const LINE = { G: "goalkeeper", D: "defender", M: "midfielder", F: "forward" } as const;
const THE = new Set(["Netherlands", "USA", "DR Congo", "Gambia"]);
const land = (l: string) => (THE.has(l) ? `the ${l}` : l);

/** Seven questions, easy ones first. The same seed gives everybody the same seven. */
export function questions(raw: Raw, stars: Star[], seed: string): Question[] {
  const rand = mulberry32(hash(seed)),
    used = new Set<string>(),
    clubs = raw.clubs.filter((c, i) => CLUBS[c] && raw.counts[i] >= 70),
    lands = Object.keys(NATIONS).filter((l) => stars.filter((s) => s.lands.includes(l)).length >= 40),
    // each club and country comes up once a round
    one = <T>(xs: T[], key: (x: T) => string = String) => {
      const free = xs.filter((x) => !used.has(key(x))),
        x = free[Math.floor(rand() * free.length)];
      used.add(key(x));
      return x;
    },
    q = (text: string, ok: (s: Star) => boolean, hint = "Any era. Men's and women's game."): Question => ({
      text,
      hint,
      kind: "player",
      answers: stars.filter(ok).map((s) => s.name),
    }),
    /** tries until there are enough right answers to be fair */
    fair = (make: () => Question, least: number) => {
      for (let n = 0; ; n++) {
        const was = new Set(used),
          x = make();
        if (x.answers.length >= least || n > 60) return x;
        used.clear();
        for (const u of was) used.add(u);
      }
    };
  const club = () => {
      const c = one(clubs);
      return q(`Name a player who has played for ${c}`, (s) => s.clubs.includes(c), "Any era. Loans count.");
    },
    line = () => {
      const l = one(lands),
        p = one(["G", "D", "M", "F"] as const, (x) => `pos ${x}`);
      return q(`Name a ${LINE[p]} from ${land(l)}`, (s) => s.lands.includes(l) && s.pos.includes(p));
    },
    career = (): Question => {
      const s = one(
        stars.filter((x) => x.flags.includes("s") && x.fame >= 75 && x.clubs.length > 3),
        (x) => x.name,
      );
      return {
        text: `Name a club ${s.name} has played for`,
        hint: "Youth and senior. Loans count.",
        kind: "club",
        about: s,
        answers: [...s.clubs].sort((a, b) => raw.counts[raw.clubs.indexOf(b)] - raw.counts[raw.clubs.indexOf(a)]),
      };
    },
    both = () => {
      const l = one(lands),
        c = one(clubs);
      return q(
        `Name a player from ${land(l)} who has played for ${c}`,
        (s) => s.lands.includes(l) && s.clubs.includes(c),
        "Any era. Loans count.",
      );
    },
    era = () => {
      const l = one(lands);
      return rand() < 0.5
        ? q(`Name a player from ${land(l)} born before 1960`, (s) => s.lands.includes(l) && s.born > 0 && s.born < 1960)
        : q(`Name a player from ${land(l)} born in 2000 or later`, (s) => s.lands.includes(l) && s.born >= 2000);
    },
    two = () => {
      const a = one(clubs),
        b = one(clubs);
      return q(
        `Name a player who has played for ${a} and ${b}`,
        (s) => s.clubs.includes(a) && s.clubs.includes(b),
        "Any order, any era. Loans count.",
      );
    },
    ballon = () =>
      q("Name a Ballon d'Or winner", (s) => s.flags.includes("b") && s.born < 2005, "Up to 2025. Men's and women's.");
  return [
    fair(club, 40),
    fair(line, 15),
    career(),
    fair(both, 8),
    fair(era, 10),
    fair(two, 8),
    rand() < 0.3 ? ballon() : fair(both, 6),
  ];
}

/** Short names people type for clubs. */
const NICK: Record<string, string> = {
  psg: "Paris Saint-Germain",
  "man utd": "Manchester United",
  "man united": "Manchester United",
  "man u": "Manchester United",
  "man city": "Manchester City",
  city: "Manchester City",
  spurs: "Tottenham Hotspur",
  barca: "Barcelona",
  juve: "Juventus",
  milan: "AC Milan",
  "inter milan": "Inter",
  atleti: "Atlético Madrid",
  madrid: "Real Madrid",
  bvb: "Borussia Dortmund",
  gladbach: "Borussia Mönchengladbach",
  sporting: "Sporting CP",
  "sporting lisbon": "Sporting CP",
  "psv eindhoven": "PSV",
  cologne: "1. FC Köln",
  "west brom": "West Bromwich Albion",
};
const VAGUE = new Set([
  "real",
  "united",
  "city",
  "club",
  "town",
  "athletic",
  "atletico",
  "sporting",
  "saint",
  "borussia",
]);
/** 10 for the name everybody says, 100 for the one nobody does. */
const worth = (q: Question, i: number) => 10 + Math.round((90 * i) / Math.max(1, q.answers.length - 1));
/** Full name, or the surname alone. Two of one name: the better known, if he fits. */
export function check(q: Question, guess: string): Answer | null {
  const g = norm(guess),
    plain = (n: string) => norm(n.replace(/ \(\d{4}\)$/, ""));
  if (g.length < 2) return null;
  const nick = q.kind === "club" && NICK[g] ? norm(NICK[g]) : g,
    fits = [
      (n: string) => norm(n) === nick,
      (n: string) => plain(n) === nick,
      (n: string) =>
        q.kind === "player"
          ? g.length > 2 && plain(n).endsWith(` ${g}`)
          : g.length > 3 && !VAGUE.has(g) && ` ${norm(n)} `.includes(` ${g} `),
    ];
  for (const fit of fits) {
    const i = q.answers.findIndex(fit);
    if (i >= 0) return { name: q.answers[i], points: worth(q, i) };
  }
  return null;
}
/** The best answer nobody would think of, for afterwards. */
export const rarest = (q: Question) => q.answers[q.answers.length - 1];

/** The finish an answer earns: undefined is a tap-in. */
export const finish = (points: number): Act | undefined =>
  points < 35 ? undefined : points < 60 ? "curler" : points < 82 ? "volley" : "bicycle";

/** His card, or a plain one for a man we have no card of. */
export function shooter(name: string, nation = ""): Card {
  const own = CATALOG.all.find((c) => c.name === name);
  if (own) return own;
  const as = CATALOG.base.find((c) => c.positions[0] === "ST" && c.overall === 82)!,
    id = slug(name);
  return {
    ...as,
    id,
    baseId: id,
    name,
    short: name
      .replace(/ \(\d{4}\)$/, "")
      .split(" ")
      .at(-1)!,
    nation,
    height: 181,
  };
}

/* Snow Goals: name a footballer (or a club), the rarer the better, and he takes the shot himself.
   Questions are made from data/players.json (scripts/quiz-players.py), so every answer is checked against the same list. */
import { CLUBS, NATIONS } from "../data/clubs";
import { norm } from "../data/careers";
import { CATALOG, type Card } from "./catalog";
import { slug } from "./art";
import { GOLD, Kick, LX, SIZE, type Act } from "./kick";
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

const POP = 0.42; // seconds an overhead ball hangs before he hits it
/** One shot: he runs on to it, you hold the button and let go. Power goes up and down, the aim swings across the goal. */
export class Shot {
  k: Kick;
  /** 0 waiting, then running once let go; `done` when the ball is dead */
  charge = 0;
  aim = 0;
  gold = false;
  done = false;
  goal = false;
  private t = 0;
  private held = 0;
  private since = -1;
  private pop = -1;
  private struck = false;
  private phase: number;
  constructor(
    man: Card,
    keeper: Card,
    private act: Act | undefined,
    score: [number, number],
    rand: () => number = Math.random,
  ) {
    const extra = CATALOG.base.slice(0, SIZE - 1);
    this.k = new Kick(
      [
        [...extra, man],
        [keeper, ...extra],
      ],
      rand,
      [0.5, 0.05],
    );
    this.phase = rand() * 6;
    const { k } = this;
    k.drill = true;
    k.phase = "play";
    k.score = [...score];
    // only he and the keeper play; the rest wait at the far end, out of the picture
    for (const [i, m] of k.men.entries())
      if (i !== 4 && i !== SIZE) Object.assign(m, { x: -LX + 2, z: i * 2 - 9, stun: 1e9 });
    const him = k.men[4];
    him.x = this.spot - 4;
    him.z = (rand() - 0.5) * 4;
    k.men[SIZE].x = LX - 0.7;
    k.owner = 4;
    k.active = [4, SIZE + 4];
    k.ball.x = him.x + 0.5;
    k.ball.z = him.z;
  }
  private get spot() {
    return LX - (this.act === "curler" ? 9 : this.act ? 8 : 7);
  }
  get flying() {
    return this.pop >= 0 || this.struck;
  }
  step(dt: number, hold: boolean) {
    const { k } = this,
      him = k.men[4];
    this.t += dt;
    if (this.done) return void (k.beats = []);
    if (!this.flying) {
      this.aim = Math.sin(this.t * 2.1 + this.phase);
      // nobody waits for ever
      if (this.held && (!hold || this.held > 6)) this.strike();
      else if (hold) {
        this.held += dt;
        const c = (this.held / 0.95) % 2;
        this.charge = c > 1 ? 2 - c : c;
        this.gold = this.charge >= GOLD[0] && this.charge <= GOLD[1];
      }
    }
    if (this.pop >= 0) {
      // flicked up off his own boot, then hit
      this.pop += dt;
      k.beats = [];
      const u = Math.min(1, this.pop / POP);
      k.ball.y = 0.14 + Math.sin(u * 2.2) * 1.35;
      k.ball.x = him.x + 0.45 - u * 0.2;
      if (this.act === "bicycle") him.dir = Math.PI * u;
      if (u === 1) {
        this.pop = -1;
        this.hit();
      }
      return;
    }
    k.charge[0] = 0; // the engine would let go for us
    const run = !this.struck && him.x < this.spot ? 0.7 : 0;
    k.time = 1; // no clock in the snow
    k.step(dt, [{ x: run, z: 0, sprint: false, pass: false, shoot: false }, null]);
    if (!this.struck) {
      k.charge[0] = this.held ? Math.max(0.02, this.charge) : 0;
      k.aim[0] = this.aim;
      return;
    }
    this.since += dt;
    if (k.phase === "goal") {
      this.goal = true;
      this.done = k.t > 2.3;
    } else this.done = this.since > 1.7;
  }
  private strike() {
    if (this.act === "volley" || this.act === "bicycle") this.pop = 0;
    else this.hit();
  }
  private hit() {
    this.struck = true;
    this.since = 0;
    this.k.shoot(4, Math.max(0.15, this.charge), this.aim, this.gold, this.act);
  }
}

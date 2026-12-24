/* Bots with thumbs: they decide a few times a second, act on what they saw a moment ago, and miss a little. */
import { expect, it } from "vitest";
import { CATALOG, type Card } from "./catalog";
import { GOLD, Kick, LX, LZ, rival, SIZE, type Stick } from "./kick";
import { mulberry32 } from "./rng";

type Move = "slide" | "gold" | "burst" | "through" | "lob" | "arm" | "star" | "poke" | "press" | "call";
interface Bot {
  /** frames between decisions, and how late each one lands */
  every: number;
  lag: number;
  /** how far off the stick and the shot timing are; no `sd` means he just holds Shoot for any old time */
  wob: number;
  sd?: number;
  /** how often he thinks of a move he knows */
  use: number;
  has: Move[];
}
const BOTS = {
  first: { every: 20, lag: 0, wob: 0.35, use: 0, has: [] },
  soso: { every: 13, lag: 6, wob: 0.2, sd: 0.13, use: 0.35, has: ["slide", "gold", "burst", "star", "through"] },
  good: {
    every: 10,
    lag: 6,
    wob: 0.08,
    sd: 0.06,
    use: 0.75,
    has: ["slide", "gold", "burst", "through", "lob", "arm", "star", "poke", "press", "call"],
  },
} satisfies Record<string, Bot>;
type Hands = (k: Kick) => Stick;
const blank = (): Stick => ({ x: 0, z: 0, sprint: false, pass: false, shoot: false });
const mean = (GOLD[0] + GOLD[1]) / 2;
/** Nobody's thumbs act on the frame they see. */
const late = (frames: number, h: Hands): Hands => {
  const q: Stick[] = [];
  return (k) => {
    q.push({ ...h(k) });
    return q.length > frames ? q.shift()! : blank();
  };
};

function human(b: Bot, r: () => number): Hands {
  const st = blank(),
    can = (m: Move) => b.has.includes(m) && r() < b.use,
    sharp = b.every < 15;
  let wait = 0,
    hold = 0;
  const go = (x: number, z: number) => {
    const a = Math.atan2(z, x) + (r() - 0.5) * 2 * b.wob;
    st.x = Math.cos(a);
    st.z = Math.sin(a);
  };
  const attack = (k: Kick) => {
    const m = k.men[k.owner],
      d = Math.hypot(LX - m.x, m.z),
      foes = k.men.slice(SIZE + 1),
      gap = (o: { x: number; z: number }) => Math.min(...foes.map((f) => Math.hypot(f.x - o.x, f.z - o.z))),
      crowd = gap(m),
      foe = foes.find((f) => Math.hypot(f.x - m.x, f.z - m.z) === crowd)!,
      ahead = foe.x > m.x - 0.5,
      mate = k.men[m.role === 4 ? (m.z > 0 ? 2 : 3) : 4],
      gx = LX - m.x,
      dodge = sharp && ahead && crowd < 3.5 ? (3.5 - crowd) * 2.2 * (LZ - Math.abs(m.z) < 2 ? -1 : 1) : 0,
      gz = -m.z * (d > 9 ? 0.6 : 1) + (Math.sign(m.z - foe.z) || 1) * dodge;
    st.sprint = !sharp || crowd > 1.8 || d > 12;
    go(gx, gz);
    if (k.star[0] >= 1 && d < 16 && can("star")) st.star = true;
    const beat = crowd < 1.9 && ahead && m.cool <= 0;
    if (d < (k.fire[0] > 0 ? 14 : 10.5) && gx > 0.8 && !(beat && crowd < 1.2 && can("burst"))) {
      st.x = 1;
      if (sharp) st.z = 0;
      if (LX - k.men[SIZE].x > 1.7 && d > 3.5 && can("lob")) {
        st.lob = true;
        return;
      }
      const c = b.sd ? mean + (r() + r() + r() - 1.5) * 1.6 * b.sd : 0.15 + r() * 0.95;
      hold = Math.max(3, Math.round(c * 51));
      st.shoot = true;
    } else if (beat && can("burst")) {
      st.burst = true;
      go(gx, gz * 1.5);
    } else {
      if (can("call")) st.press = true;
      const wide = m.x > 8 && Math.abs(m.z) > 4 && mate.x > 11;
      if (wide && can("lob")) st.lob = true;
      else if (mate.x > m.x + 2 && mate.x < 15 && gap(mate) > 2 && crowd < 4 && can("through")) st.through = true;
      else if (crowd < 1.8 && r() < 0.5) st.pass = true;
      if (st.lob || st.through || (st.pass && sharp)) go(mate.x - m.x, mate.z - m.z);
    }
  };
  const defend = (k: Kick) => {
    const m = k.men[k.active[0]],
      { ball } = k,
      own = k.men[k.owner],
      d = Math.hypot(ball.x - m.x, ball.z - m.z),
      lead = sharp ? 0.25 : 0;
    if (k.to === k.active[0] && sharp) {
      // a pass is coming: hands off, or line up the first-time hit
      st.x = st.z = 0;
      if (ball.y > 1 && m.x > 9 && can("arm")) {
        st.shoot = true;
        hold = 2;
      }
      return;
    }
    go(ball.x + ball.vx * lead - m.x, ball.z + ball.vz * lead - m.z);
    if (own?.side === 1 && own.role) {
      if (d < 1.4 && can("poke")) st.lob = true;
      else if (d < 1.9 && r() < 0.18 && can("slide")) {
        st.shoot = true;
        hold = 2;
      }
      if (can("press")) st.press = true;
    }
    if (sharp && d > 7 && r() < 0.3) st.pass = true;
  };
  const mind = (k: Kick) => {
    st.pass = st.through = st.lob = st.burst = st.star = false;
    if (hold > 0 && --hold > 0 && k.owner === k.active[0]) return;
    hold = 0;
    st.shoot = false;
    if (--wait > 0) return;
    wait = Math.max(3, Math.round(b.every * (0.7 + r() * 0.6)));
    st.press = false;
    st.sprint = true;
    if (k.phase !== "play") st.x = st.z = 0;
    else if (k.owner === k.active[0]) attack(k);
    else defend(k);
  };
  return late(b.lag, (k) => {
    mind(k);
    return st;
  });
}
/** One thing for ever: run at goal and let go in the gold, with a bit more pressed on the way. */
const only =
  (more: (k: Kick, st: Stick, d: number, foe: number) => void = () => {}) =>
  () =>
    late(10, (k) => {
      const m = k.men[k.active[0]],
        mine = k.owner === k.active[0],
        x = (mine ? LX : k.ball.x) - m.x,
        z = (mine ? 0 : k.ball.z) - m.z,
        l = Math.hypot(x, z) || 1,
        // the charge grows 0.2 while his thumb catches up
        st = { ...blank(), x: x / l, z: z / l, sprint: true, shoot: mine && l < 10 && k.charge[0] < mean - 0.2 };
      if (mine) more(k, st, l, Math.min(...k.men.slice(SIZE + 1).map((o) => Math.hypot(o.x - m.x, o.z - m.z))));
      return st;
    });
const SPAM = {
  gold: only(),
  far: only((k, st) => {
    st.shoot = k.charge[0] < mean - 0.2;
  }),
  burst: only((_, st, d, foe) => {
    st.burst = foe < 1.8 || d > 14;
  }),
  roulette: only((k, st, _, foe) => {
    const m = k.men[k.active[0]];
    if (foe > 1.8 || m.cool > 0) return;
    Object.assign(st, { burst: true, x: -Math.cos(m.dir), z: -Math.sin(m.dir) });
  }),
  rainbow: only((k, st, _, foe) => {
    st.jump = foe < 2.2 && k.men[k.active[0]].cool <= 0;
  }),
  panenka: only((k, st, d) => {
    st.shoot = d < 9;
    st.lob = k.charge[0] > 0.1;
  }),
  // once ahead, back to the keeper and round again
  keeper: only((k, st) => {
    if (k.score[0] <= k.score[1]) return;
    Object.assign(st, { x: -1, z: 0, shoot: false, pass: k.t % 0.5 < 0.02 });
  }),
};

const at = (p: string) =>
  CATALOG.all.filter((c) => c.positions[0] === p).sort((a, b) => b.overall - a.overall)[5] as Card;
const team = ["GK", "CB", "CM", "CAM", "ST"].map(at);
function season(hands: (r: () => number) => Hands, streak: number, n = 50) {
  const out = { won: 0, goals: 0, dull: 0, air: 0 };
  for (let seed = 0; seed < n; seed++) {
    const k = new Kick([team, team], mulberry32(seed * 7919 + 13), [0.55, rival(streak)]),
      h = hands(mulberry32(seed + 99991));
    let shots = 0,
      quiet = 0,
      worst = 0;
    for (let f = 0; k.phase !== "over"; f++) {
      if (f > 60 * 300) throw new Error("never ends");
      k.step(1 / 60, [h(k), null]);
      if (k.phase === "play") quiet++;
      if (k.shots[0] + k.shots[1] > shots) {
        shots = k.shots[0] + k.shots[1];
        quiet = 0;
      }
      worst = Math.max(worst, quiet / 60);
      if (k.beats.some((x) => ["volley", "header", "bicycle", "diving", "scorpion"].includes(x))) out.air++;
    }
    out.won += k.result([80, 80]).winner === 0 ? 1 / n : 0;
    out.goals += (k.score[0] + k.score[1]) / n;
    out.dull += worst / n;
  }
  return out;
}
const bot = (b: Bot) => (r: () => number) => human(b, r);

it("a first-timer usually wins his first match, and it is never dull for long", () => {
  const s = season(bot(BOTS.first), 0);
  console.log("first", s);
  expect(s.won).toBeGreaterThan(0.5);
  expect(s.won).toBeLessThan(0.92);
  expect(s.goals).toBeGreaterThan(3);
  expect(s.goals).toBeLessThan(8);
  expect(s.dull).toBeLessThan(19);
}, 30000);
it("good players still get a match", () => {
  const soso = season(bot(BOTS.soso), 0),
    early = season(bot(BOTS.good), 0),
    long = season(bot(BOTS.good), 12);
  console.log({ soso, early, long });
  expect(soso.won).toBeGreaterThan(0.6);
  expect(early.won).toBeGreaterThan(0.7);
  expect(early.won).toBeLessThan(0.93);
  for (const s of [soso, early, long]) expect(s.goals).toBeLessThan(7.5);
  expect(long.won).toBeGreaterThan(0.3);
  expect(long.won).toBeLessThan(0.8);
  expect(long.air).toBeGreaterThan(5);
}, 30000);
it("doing one thing over and over is not enough", () => {
  for (const [name, hands] of Object.entries(SPAM)) {
    const s = season(hands, 0);
    console.log(name, s.won.toFixed(2), s.goals.toFixed(1));
    expect(s.won, name).toBeLessThan(0.85);
  }
}, 60000);

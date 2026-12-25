/* The live match's commentator. Feed it the match after every frame, as matchSound.ts.
   `hear` turns what happened into asks, `Booth` picks the one line worth saying, `makeCommentary` plays it.
   Clips: public/voice/lines.bin, one small mp3 after another, found by index.json (from byte, bytes, seconds). */
import { FIRE, FULL, LX, SIZE, TRICKS, type Beat, type Kick, type Trick } from "../engine/kick";
import { RIVALS, venueOf } from "../engine/rivals";
import { useGame } from "../store";
import { audio } from "./kit";
import { justWide } from "./matchSound";

export type Index = Record<string, [from: number, bytes: number, secs: number]>;
/** prio 1: small talk; 2: ordinary; 3: big; 4: goals and full time, which cut in on anything less. */
export interface Ask {
  /** the group of lines, best first: the next is used when the one before has nothing fresh */
  kinds: string[];
  prio: 1 | 2 | 3 | 4;
  at: number;
  /** surname to say first, if there is a clip of it */
  who?: string;
  /** seconds it stays worth saying */
  keep?: number;
}
const LATE = 0.6,
  AGAIN = 60, // seconds before a line may come back
  REST = [0, 6, 4, 1.2, 0]; // seconds of quiet before each prio

/** "Vini Jr." is n-vinijr */
export const nameId = (short: string) =>
  `n-${short
    .normalize("NFD")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "")}`;
const SAME: Record<string, string> = { "n-r9": "n-ronaldo", "n-lamineyamal": "n-yamal" };

/** One mouth: what to say next, if anything. Knows nothing about sound. */
export class Booth {
  private asks: Ask[] = [];
  private busy = { until: -99, prio: 0 };
  constructor(
    private clips: Index,
    /** when each line was last said; hand the same one to the next match and nothing repeats there either */
    private used = new Map<string, number>(),
    private rand: () => number = Math.random,
  ) {}
  ask(a: Ask) {
    this.asks.push(a);
  }
  private fresh(id: string, now: number) {
    return now - (this.used.get(id) ?? -Infinity) >= AGAIN;
  }
  /** The clips to play now, one straight after the other. */
  next(now: number): string[] | undefined {
    this.asks = this.asks.filter((a) => now - a.at <= (a.keep ?? LATE)).sort((a, b) => b.prio - a.prio || b.at - a.at);
    const { until, prio } = this.busy;
    for (const a of this.asks) {
      const cutsIn = a.prio > 2 && a.prio > prio && (a.prio === 4 || prio === 1);
      if (!cutsIn && now < until + (prio === 4 && a.prio > 2 ? 0 : REST[a.prio])) continue;
      const line = a.kinds
        .map((k) =>
          Object.keys(this.clips)
            .filter((id) => id.replace(/\d+$/, "") === k && this.fresh(id, now))
            .sort((x, y) => (this.used.get(x) ?? -1e9) - (this.used.get(y) ?? -1e9)),
        )
        .find((ids) => ids.length);
      if (!line) continue;
      const id = line[Math.floor(this.rand() * Math.ceil(line.length / 2 + 0.5)) % line.length],
        name = a.who && (SAME[nameId(a.who)] ?? nameId(a.who)),
        // a hat-trick is worth his name three times; otherwise a name rests like any line
        said = name && this.clips[name] && (a.prio === 4 || this.fresh(name, now)) ? [name, id] : [id];
      for (const s of said) this.used.set(s, now);
      this.busy = { until: now + said.reduce((n, s) => n + this.clips[s][2], 0), prio: a.prio };
      // whatever else happened at the same time is old news by the time he has finished
      this.asks = this.asks.filter((x) => x !== a && (x.keep ?? 0) > LATE);
      return said;
    }
  }
}

/** Listens to one match. */
export function makeEar(rand: () => number = Math.random) {
  let was = 0,
    since = 9,
    shots = 0,
    how: Kick["how"],
    near = false,
    behind = false,
    begun = false,
    ten = false,
    golden = false,
    talk = 0;
  return (k: Kick, dt: number, now: number, rivalName: string): Ask[] => {
    const out: Ask[] = [],
      say = (prio: Ask["prio"], kinds: string | string[], more: Partial<Ask> = {}) =>
        out.push({ prio, kinds: [kinds].flat(), at: now, ...more }),
      beats = new Set<Beat>(k.beats),
      b = k.ball,
      [us, them] = k.score,
      own = k.men[k.owner],
      total = k.shots[0] + k.shots[1],
      shot = total > shots;
    shots = total;
    since = shot ? 0 : since + dt;
    const wide = justWide(k, was, since);
    was = b.vx;
    // played on since: a goal now is not that shot
    for (const x of k.beats)
      if (x === "kick") how = k.how;
      else if (x === "touch" || x === "pass" || x === "tackle") how = undefined;

    if (beats.has("whistle") && k.phase === "play" && !begun) {
      begun = true;
      talk = now + 3;
      say(3, "kickoff");
      const boss = RIVALS.findIndex((r) => r.name === rivalName);
      if (boss >= 0) say(2, `boss-${RIVALS[boss].name.split(" ").pop()!.toLowerCase()}`, { keep: 25 });
    }
    if (beats.has("goal")) {
      const m = k.men[k.scorer],
        level = us === them,
        turned = !m.side && behind && us === them + 1;
      if (m.side) say(4, "them");
      else say(4, how && how !== "gold" ? [how, "goal"] : "goal", { who: m.card.short });
      if (level) say(3, "level", { keep: 5 });
      else if (turned) say(3, "lead", { keep: 5 });
      else if (!m.side && us - them > 3) say(3, "thrash", { keep: 5 });
      behind = us < them || (behind && level);
      how = undefined;
    } else if (beats.has("save")) say(3, "save", { who: k.men[b.x > 0 ? SIZE : 0]?.card.short });
    else if (beats.has("post")) say(3, "post");
    else if (wide) say(3, "miss");
    else if (shot && rand() < 0.5) say(2, "shot");
    if (k.phase === "over" && beats.has("whistle"))
      say(4, us > them ? (us - them > 3 ? ["romp", "win"] : "win") : us < them ? "loss" : "pens", { keep: 2.3 });

    for (const t of Object.keys(TRICKS) as Trick[])
      if (beats.has(t)) say(2, t, { who: k.men.find((m) => m.trick === t)?.card.short });
    if (beats.has("tackle") && rand() < 0.5) say(2, "tackle");
    if (beats.has("power") && k.got) say(3, k.got.side ? "power" : k.got.kind);
    if (beats.has("star") && k.fire[0] > FIRE - 0.2) say(3, "lit");
    if (!ten && k.time > FULL - 10 && k.time < FULL && k.phase === "play") {
      ten = true;
      if (Math.abs(us - them) < 2) say(3, "ten", { keep: 2 });
    }
    if (!golden && k.time >= FULL && us === them && k.phase === "ready") {
      golden = true;
      say(3, "golden", { keep: 4 });
    }
    const close = !!own?.role && (own.side ? -1 : 1) * own.x > LX - 9 && Math.abs(own.z) < 6;
    if (close && !near && k.phase === "play") say(2, "chance", { who: own.card.short });
    near = close;

    // small talk only while somebody is just passing it about
    if (k.phase !== "play" || !begun || Math.abs(b.x) > 14 || out.length) talk = Math.max(talk, now + 2);
    else if (now > talk) {
      const r = rand();
      say(1, r < 0.55 ? "build" : r < 0.8 ? "chat" : venueOf(rivalName));
      talk = now + 1;
    }
    return out;
  };
}

const said = new Map<string, number>(); // for as long as the page is open
let pack: Promise<{ clips: Index; bytes: ArrayBuffer }> | undefined;
const load = () =>
  (pack ??= Promise.all([
    fetch("/voice/index.json").then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
    fetch("/voice/lines.bin").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
  ]).then(([clips, bytes]) => ({ clips, bytes })));

/** `duck`: called with true while he talks, so the crowd can make room. */
export function makeCommentary(rivalName: string, duck: (on: boolean) => void) {
  const ear = makeEar();
  let booth: Booth | undefined,
    clips: Index = {},
    bytes: ArrayBuffer | undefined,
    asked = false,
    dead = false,
    turn = 0, // goes up with every line, so one still being unpacked knows it is stale
    over = false,
    end = 0,
    talking = false,
    voice: { g: GainNode; src: AudioBufferSourceNode[] } | undefined;
  const hush = (ac?: BaseAudioContext) => {
    turn++;
    if (voice && ac) {
      voice.g.gain.setTargetAtTime(0, ac.currentTime, 0.025);
      for (const s of voice.src) s.stop(ac.currentTime + 0.15);
    }
    voice = undefined;
    if (talking) duck(false);
    talking = false;
  };
  const speak = async (ac: AudioContext, ids: string[]) => {
    hush(ac);
    const mine = turn,
      bufs = await Promise.all(
        ids.map((id) => ac.decodeAudioData(bytes!.slice(clips[id][0], clips[id][0] + clips[id][1]))),
      );
    if (mine !== turn || (dead && !over)) return;
    // straight to the speakers: kit's master is cut off at 1100 Hz, and speech is lost there
    const g = ac.createGain();
    g.gain.value = 0.55;
    g.connect(ac.destination);
    let at = ac.currentTime + 0.01;
    const src = bufs.map((buf, i) => {
      const s = ac.createBufferSource(),
        a = buf.getChannelData(0),
        // mp3 starts with a breath of nothing, longer in some browsers: skip it, or the name and the line come apart
        lead = Math.max(0, a.findIndex((v) => Math.abs(v) > 0.01) / buf.sampleRate - 0.01),
        secs = Math.min(clips[ids[i]][2], buf.duration - lead);
      s.buffer = buf;
      s.connect(g);
      s.start(at, lead, secs);
      at += secs;
      return s;
    });
    src[src.length - 1].onended = () => g.disconnect();
    voice = { g, src };
    end = at;
    talking = true;
    duck(true);
  };
  return {
    tick(dt: number, k: Kick) {
      const { sound, commentary } = useGame.getState(),
        now = performance.now() / 1000,
        asks = ear(k, dt, now, rivalName),
        on = sound && commentary,
        ac = on ? audio()?.ac : undefined;
      over = k.phase === "over";
      if (!on || !ac) {
        if (voice) hush(voice.g.context);
        return;
      }
      // the first tick comes when the pitch is up, so this never holds the match back
      if (!asked) {
        asked = true;
        load().then(
          (p) => {
            ({ clips, bytes } = p);
            booth = new Booth(clips, said);
          },
          () => {
            pack = undefined; // offline: a quiet match, and another go at the next one
          },
        );
      }
      if (talking && ac.currentTime >= end) {
        talking = false;
        voice = undefined;
        duck(false);
      }
      if (!booth || ac.state !== "running") return;
      for (const a of asks) booth.ask(a);
      const ids = booth.next(now);
      if (ids) speak(ac, ids).catch(() => {});
    },
    /** Walking off cuts him short; after the final whistle he finishes his sentence. */
    stop() {
      dead = true;
      if (!over) hush(voice?.g.context);
      else if (talking) duck(false);
    },
  };
}

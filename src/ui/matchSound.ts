/* The live match's sound: real recordings from public/sound (sources in public/credits.txt), mixed like a broadcast.
   Feed it the match after every frame. Files load once a match is on; whatever is not there yet is simply not heard. */
import { GOAL, LX, LZ, type Act, type Beat, type Kick, type Trick } from "../engine/kick";
import { useGame } from "../store";
import { audio } from "./kit";

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const HIT: Beat[] = ["kick", "volley", "header", "bicycle", "diving", "scorpion"];

/** The ball has just come back off the boards, and nobody touched it. `wx`, `wz`: its speed a frame ago. */
export function offBoards(k: Kick, wx: number, wz: number) {
  const b = k.ball;
  return (
    k.phase === "play" &&
    k.owner < 0 &&
    ((Math.abs(wx) > 3 && wx * b.vx < 0 && wx * b.x > 0 && Math.abs(b.x) > LX - 1.5) ||
      (Math.abs(wz) > 3 && wz * b.vz < 0 && wz * b.z > 0 && Math.abs(b.z) > LZ - 1.5)) &&
    !k.beats.some((x) => HIT.includes(x) || x === "pass" || x === "save" || x === "touch" || x === "tackle")
  );
}

/** A shot that has just come back off the boards beside or above the goal. */
export const justWide = (k: Kick, wx: number, sinceShot: number) =>
  offBoards(k, wx, 0) &&
  sinceShot < 1.5 &&
  Math.abs(wx) > 5 &&
  Math.abs(k.ball.z) < GOAL + 2 &&
  !k.beats.includes("post");

/** How many recordings there are of each thing. */
export const FILES = {
  soft: 3,
  hard: 3,
  post: 2,
  net: 2,
  boards: 2,
  whistle: 1,
  fulltime: 1,
  roar: 1,
  ooh: 2,
  groan: 1,
  applause: 1,
  calm: 1,
  hot: 1,
};
type Group = keyof typeof FILES;
/** Loops are this long, with their own ends copied on either side: no seam, whatever padding the decoder leaves. */
const LOOP = 20,
  LEAD = 0.3;

/** How a strike differs from a plain shot: which recording, pitch, loudness. */
const STRIKE: Partial<Record<Act, [Group, number, number]>> = {
  volley: ["hard", 1.05, 1.1],
  header: ["soft", 0.8, 1.1],
  diving: ["soft", 0.76, 1.2],
  scorpion: ["hard", 0.95, 0.9],
  trivela: ["hard", 1.08, 0.9],
  curler: ["hard", 1.04, 0.9],
  knuckle: ["hard", 0.88, 1.1],
  panenka: ["soft", 0.9, 1],
  rabona: ["hard", 1.1, 0.85],
  backheel: ["soft", 0.95, 1.1],
};
/** The stand likes these. */
const FLAIR: Beat[] = ["bicycle", "scorpion", "rabona", "panenka", "rainbow", "nutmeg"];

// everything designed is in G major pentatonic, on one soft mallet
const [G4, A4, B4, D5, E5, G5, B5] = [392, 440, 494, 587, 659, 784, 988];
const TRICK: Record<Trick, number[]> = {
  stepover: [B4, D5],
  roulette: [G4, B4, D5, B4],
  elastico: [E5, D5],
  rainbow: [G4, B4, D5, G5],
  nutmeg: [G5, D5],
};

// the commentator's switch: the crowd drops 5 dB under him, quick in, slow out
let ducked = false,
  under: GainNode | undefined;
export function duck(on: boolean) {
  ducked = on;
  under?.gain.setTargetAtTime(on ? 0.56 : 1, under.context.currentTime, on ? 0.06 : 0.7);
}

interface Opts {
  g?: number;
  /** pitch */
  rate?: number;
  /** -1 left to 1 right */
  pan?: number;
  /** seconds from now */
  wait?: number;
  attack?: number;
  /** a crowd sound: ducks under the commentator */
  crowd?: boolean;
}

function build(ac: AudioContext, out: AudioNode) {
  const quit = new AbortController(),
    bufs: Partial<Record<Group, { buf: AudioBuffer; from: number }[]>> = {},
    last: Partial<Record<Group, number>> = {},
    busy: Record<string, number> = {},
    gain = (v: number, to: AudioNode) => {
      const n = ac.createGain();
      n.gain.value = v;
      n.connect(to);
      return n;
    },
    bus = gain(0, out);

  // kit's master cuts everything above 1.1 kHz, right for its beeps, a blanket over a recording. These two shelves
  // undo it up to about 3 kHz and leave a soft top. If that filter ever goes, they must go too.
  let head: AudioNode = bus;
  for (let i = 0; i < 2; i++) {
    const s = ac.createBiquadFilter();
    s.type = "highshelf";
    s.frequency.value = 2200;
    s.gain.value = 10.4;
    s.connect(head);
    head = s;
  }
  // a gentle limiter, then a curve nothing can pass: straight up to 0.5, never over 0.9
  const cap = ac.createWaveShaper(),
    squeeze = ac.createDynamicsCompressor();
  cap.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1,
      o = Math.abs(x);
    return Math.sign(x) * (o < 0.5 ? o : 0.5 + 0.4 * Math.tanh((o - 0.5) / 0.4));
  });
  squeeze.threshold.value = -12;
  squeeze.knee.value = 10;
  squeeze.ratio.value = 6;
  squeeze.attack.value = 0.004;
  squeeze.release.value = 0.25;
  squeeze.connect(cap).connect(head);
  const stand = gain(ducked ? 0.56 : 1, squeeze),
    calm = gain(0, stand),
    hot = gain(0, stand);
  under = stand;

  const loop = (buf: AudioBuffer, to: AudioNode) => {
    const s = ac.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.loopStart = LEAD;
    s.loopEnd = LEAD + LOOP;
    s.connect(to);
    s.start(0, LEAD + Math.random() * LOOP);
  };
  const load = async (group: Group, name: string) => {
    const r = await fetch(`/sound/${name}.m4a`, { signal: quit.signal });
    if (!r.ok) return;
    const buf = await ac.decodeAudioData(await r.arrayBuffer());
    if (quit.signal.aborted) return;
    if (group === "calm") return loop(buf, calm);
    if (group === "hot") return loop(buf, hot);
    // some decoders leave the encoder's few hundredths of silence in front: a kick cannot wait for that
    const d = buf.getChannelData(0),
      from = Math.max(0, d.findIndex((v) => Math.abs(v) > 0.01) / buf.sampleRate - 0.002);
    (bufs[group] ??= []).push({ buf, from });
  };
  // the small ball sounds are asked for first, the crowd last: all of it in the background
  const jobs = Object.entries(FILES).flatMap(([group, n]) =>
    Array.from({ length: n }, (_, i) => [group as Group, `${group}${i + 1}`] as const),
  );
  for (const [group, name] of jobs) load(group, name).catch(() => {}); // a missing file is silence, never a broken match

  const wire = (o: Opts) => {
    const p = ac.createStereoPanner();
    p.pan.value = o.pan ?? 0;
    p.connect(o.crowd ? stand : squeeze);
    return gain(o.g ?? 1, p);
  };
  const play = (group: Group, o: Opts = {}) => {
    const all = bufs[group];
    if (!all) return;
    // any of them but the one we just heard
    let i = Math.floor(Math.random() * (all.length - 1));
    if (all.length < 2) i = 0;
    else if (i >= (last[group] ?? all.length)) i++;
    last[group] = i;
    const t = ac.currentTime + (o.wait ?? 0),
      g = (o.g ?? 1) * (o.crowd ? 1 : 0.88 + Math.random() * 0.24),
      e = wire({ ...o, g }),
      s = ac.createBufferSource();
    if (o.attack) {
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(g, t + o.attack);
    }
    s.buffer = all[i].buf;
    s.playbackRate.value = (o.rate ?? 1) * (o.crowd ? 1 : 0.96 + Math.random() * 0.08);
    s.connect(e);
    s.start(t, all[i].from);
  };
  /** a soft mallet on each note in turn */
  const notes = (fs: number[], g: number, gap: number, d = 0.5, attack = 0.01, pan = 0) =>
    fs.forEach((f, i) => {
      const t = ac.currentTime + i * gap;
      for (const [k, part, len] of [
        [1, 1, d],
        [2, 0.25, d * 0.6],
        [4, 0.07, d * 0.3],
      ]) {
        const o = ac.createOscillator(),
          e = wire({ pan });
        o.frequency.value = f * k;
        e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(g * part, t + attack);
        e.gain.exponentialRampToValueAtTime(0.0001, t + attack + len);
        o.connect(e);
        o.start(t);
        o.stop(t + attack + len);
      }
    });
  return {
    ac,
    bus,
    play,
    notes,
    /** a sound never overlaps itself */
    once: (kind: string, d: number, f: () => void) => {
      const t = ac.currentTime;
      if (t < (busy[kind] ?? 0)) return;
      busy[kind] = t + d;
      f();
    },
    /** 0 a quiet spell, 1 everybody up: equal power, so there is no dip on the way */
    crowd: (v: number) => {
      const t = ac.currentTime;
      calm.gain.setTargetAtTime(Math.cos((v * Math.PI) / 2) * 0.24, t, 0.5);
      hot.gain.setTargetAtTime(Math.sin((v * Math.PI) / 2) * 0.32, t, 0.5);
    },
    end: () => {
      const t = ac.currentTime;
      quit.abort();
      bus.gain.cancelScheduledValues(t);
      bus.gain.setTargetAtTime(0, t, 0.18);
      if (under === stand) under = undefined;
      setTimeout(() => bus.disconnect(), 1200);
    },
  };
}

export function makeMatchSound() {
  let s: ReturnType<typeof build> | undefined,
    wx = 0,
    wz = 0,
    since = 9,
    heat = 0, // what just happened, on top of the match's own hype
    due = 0,
    dead = false;
  ducked = false;
  const wake = () => {
    // iOS only starts, or restarts after a phone call, inside a touch or a key press
    const ac = s?.ac ?? audio()?.ac;
    if (ac && ac.state !== "running" && !document.hidden) ac.resume().catch(() => {});
  };
  const hide = () => {
    if (document.hidden) s?.ac.suspend().catch(() => {});
    else wake();
  };
  const touches = ["touchend", "pointerup", "click", "keydown"];
  for (const e of touches) addEventListener(e, wake, { passive: true });
  document.addEventListener("visibilitychange", hide);

  return {
    tick(dt: number, k: Kick, { hype }: { hype: number }) {
      const b = k.ball,
        beats = new Set(k.beats),
        on = useGame.getState().sound;
      since = HIT.some((x) => beats.has(x)) ? 0 : since + dt;
      const wide = justWide(k, wx, since),
        boards = offBoards(k, wx, wz),
        came = Math.hypot(wx, wz);
      wx = b.vx;
      wz = b.vz;
      heat = heat > 0 ? Math.max(0, heat - dt * 0.2) : Math.min(0, heat + dt * 0.2);
      if (!s && on && !dead) {
        const a = audio();
        if (a) s = build(a.ac, a.out);
      }
      // nothing is queued while the phone holds the sound back, or it would all land at once
      if (s?.ac.state !== "running") return;
      const { play, notes, once } = s,
        t = s.ac.currentTime;
      if (t >= due) {
        due = t + 0.1;
        const near = k.phase === "play" ? clamp((Math.abs(b.x) - LX * 0.45) / (LX * 0.5)) : 0;
        s.bus.gain.setTargetAtTime(on ? 0.6 : 0, t, 0.15);
        s.crowd(clamp(clamp(hype) * 0.55 + near * 0.25 + heat));
      }
      if (!on) return;

      const speed = Math.hypot(b.vx, b.vz),
        // held upright the pitch is turned: across the screen is z
        pan = Math.max(-1, Math.min(1, innerHeight > innerWidth ? b.z / LZ : b.x / LX)) * 0.6,
        // the stand is wider than the ball: it only leans that way
        lean = { pan: pan * 0.35, crowd: true };

      if (since === 0) {
        const act = (Object.keys(STRIKE) as Act[]).find((x) => beats.has(x)),
          [group, rate, g] = (act && STRIKE[act]) ?? ["hard", 1, 1];
        once("ball", 0.09, () => play(group, { rate, g: g * (0.85 + 0.5 * clamp((speed - 8) / 22)), pan }));
      } else if (beats.has("pass"))
        once("ball", 0.09, () =>
          play("soft", { rate: b.vy > 5 ? 0.9 : 1, g: 0.6 + 0.35 * clamp((speed - 8) / 20), pan }),
        );
      else if (beats.has("touch")) once("ball", 0.12, () => play("soft", { rate: 1.12, g: 0.2, pan }));
      if (boards && !beats.has("post"))
        once("boards", 0.15, () => play("boards", { g: 0.2 + 0.5 * clamp(came / 25), pan }));
      if (beats.has("post")) once("post", 0.4, () => play("post", { g: 1, pan }));
      if (beats.has("tackle")) once("tackle", 0.2, () => play("soft", { rate: 0.85, g: 0.6, pan }));

      if (beats.has("gold")) once("gold", 0.4, () => notes([G5, B5], 0.09, 0.06));
      if (beats.has("power"))
        once("power", 0.4, () => notes(k.got?.side === 1 ? [D5, B4, A4] : [G4, B4, D5, G5], 0.1, 0.075));
      if (beats.has("star"))
        once("star", 1, () => notes(k.fire[0] >= k.fire[1] ? [G4, B4, D5, G5] : [E5, B4, G4], 0.08, 0.1, 1.2, 0.12));
      for (const x of Object.keys(TRICK) as Trick[])
        if (beats.has(x)) once("trick", 0.3, () => notes(TRICK[x], 0.07, 0.07, 0.3, 0.01, pan));

      if (beats.has("whistle"))
        once("whistle", 1, () =>
          play(k.phase === "over" ? "fulltime" : "whistle", { g: k.phase === "over" ? 0.4 : 0.3 }),
        );
      if (beats.has("goal")) {
        const ours = k.men[k.scorer].side === 0;
        play("net", { g: 1, pan });
        // the bed swells first and the roar grows out of it
        if (ours) play("roar", { g: 0.75, attack: 0.25, ...lean });
        else play("groan", { g: 0.5, attack: 0.1, ...lean });
        heat = ours ? 1 : -0.6;
      } else if (k.phase === "over" && beats.has("whistle"))
        play("applause", { g: 0.5, attack: 1.2, wait: 0.6, crowd: true });
      else if (beats.has("save") && b.x < 0) {
        // our keeper: hands together for him
        once("clapping", 5, () => play("applause", { g: 0.4, attack: 0.3, ...lean }));
        heat = Math.max(heat, 0.4);
      } else if (wide || beats.has("save") || beats.has("post")) {
        once("ooh", 2, () => play("ooh", { g: 0.42, attack: 0.08, ...lean }));
        heat = Math.max(heat, 0.45);
      } else if (FLAIR.some((x) => beats.has(x))) {
        once("ooh", 2, () => play("ooh", { g: 0.2, attack: 0.2, ...lean }));
        heat = Math.max(heat, 0.35);
      } else if (beats.has("skill")) heat = Math.max(heat, 0.25);
    },
    stop() {
      dead = true;
      for (const e of touches) removeEventListener(e, wake);
      document.removeEventListener("visibilitychange", hide);
      s?.end();
      s = undefined;
    },
  };
}

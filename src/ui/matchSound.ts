/* The live match's sound: crowd, chant, ball and whistle, all synthesised. Feed it the match after every frame. It plays
   through kit's master (quiet, soft top) and keeps the voices between 300 and 1100 Hz, where phone speakers work. */
import { GOAL, LX, type Beat, type Kick } from "../engine/kick";
import { useGame } from "../store";
import { audio } from "./kit";

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const HIT: Beat[] = ["kick", "volley", "header", "bicycle"];

/** A shot that has just come back off the boards beside or above the goal. `was`: the ball's vx a frame ago. */
export function justWide(k: Kick, was: number, sinceShot: number) {
  const b = k.ball;
  return (
    k.phase === "play" &&
    k.owner < 0 &&
    sinceShot < 1.5 &&
    Math.abs(was) > 5 &&
    was * b.vx < 0 &&
    was * b.x > 0 &&
    Math.abs(b.x) > LX - 1.5 &&
    Math.abs(b.z) < GOAL + 2 &&
    !k.beats.some((x) => x === "save" || x === "post" || x === "touch" || x === "tackle")
  );
}

/** Six seconds of a few hundred people talking at once: short sliding voices, wrapped round so the loop has no seam. */
function murmur(ac: BaseAudioContext) {
  const rate = 22050,
    n = rate * 6,
    buf = ac.createBuffer(1, n, rate),
    a = buf.getChannelData(0);
  for (let v = 0; v < 260; v++) {
    const from = Math.floor(Math.random() * n),
      len = Math.floor(rate * (0.2 + Math.random() * 0.5)),
      f = 120 + Math.random() * 190,
      bend = (Math.random() - 0.4) * 0.35;
    let p = Math.random();
    for (let i = 0; i < len; i++) {
      p = (p + (f * (1 + (bend * i) / len)) / rate) % 1;
      const w = i / len;
      a[(from + i) % n] += (p * 2 - 1) * (4 * w * (1 - w)) ** 2 * 0.09;
    }
  }
  for (let i = 0; i < n; i++) a[i] += (Math.random() * 2 - 1) * 0.16;
  return buf;
}

function build(ac: AudioContext, out: AudioNode) {
  const bus = ac.createGain(),
    cap = ac.createWaveShaper(),
    crowd = murmur(ac),
    hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate),
    busy: Record<string, number> = {};
  hiss.getChannelData(0).forEach((_, i, a) => {
    a[i] = Math.random() * 2 - 1;
  });
  // straight up to 0.4, then bends over and can never pass 0.8, however much lands at once
  cap.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1,
      o = Math.abs(x);
    return Math.sign(x) * (o < 0.4 ? o : 0.4 + 0.4 * Math.tanh((o - 0.4) / 0.4));
  });
  bus.gain.value = 0;
  bus.connect(cap).connect(out);

  const band = (f: number, q: number) => {
    const b = ac.createBiquadFilter();
    b.type = "bandpass";
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  };
  /** starts a source, shaped by a soft attack and a fall to nothing, through any filters given */
  const play = (src: AudioScheduledSourceNode, at: number, d: number, g: number, attack: number, via: AudioNode[]) => {
    const e = ac.createGain();
    e.gain.setValueAtTime(0, at);
    e.gain.linearRampToValueAtTime(g, at + attack);
    e.gain.exponentialRampToValueAtTime(0.0001, at + d);
    for (const f of via.length ? via : [e]) {
      src.connect(f);
      if (f !== e) f.connect(e);
    }
    e.connect(bus);
    src.start(at);
    src.stop(at + d);
  };
  const tone = (f: number, to: number, d: number, g: number, at: number, attack = 0.008) => {
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(to, at + d);
    play(o, at, d, g, attack, []);
  };
  const air = (f: number, to: number, d: number, g: number, at: number, attack = 0.005, q = 0.9) => {
    const s = ac.createBufferSource(),
      b = band(f, q);
    s.buffer = hiss;
    s.loop = true;
    b.frequency.setValueAtTime(f, at);
    b.frequency.exponentialRampToValueAtTime(to, at + d);
    play(s, at, d, g, attack, [b]);
  };
  /** the whole stand on one vowel: `pitch` is where the voices start, peak and end */
  const sing = (pitch: number[], vowel: number[], d: number, g: number, at: number, attack: number) => {
    for (let i = 0; i < 9; i++) {
      const o = ac.createOscillator(),
        k = (i % 3 ? 1 : 1.5) * (0.93 + Math.random() * 0.14),
        late = Math.random() * 0.12;
      o.type = "sawtooth";
      o.frequency.setValueAtTime(pitch[0] * k, at + late);
      o.frequency.linearRampToValueAtTime(pitch[1] * k, at + late + d * 0.3);
      o.frequency.linearRampToValueAtTime(pitch[2] * k, at + late + d);
      play(
        o,
        at + late,
        d,
        g / 3,
        attack,
        vowel.map((f) => band(f, 3)),
      );
    }
  };
  const people = (f: number, d: number, g: number, at: number, attack: number, rate = 1) => {
    const s = ac.createBufferSource();
    s.buffer = crowd;
    s.loop = true;
    s.loopEnd = crowd.duration;
    s.playbackRate.value = rate;
    play(s, at, d, g, attack, [band(f, 0.7)]);
  };
  /** a sound never overlaps itself */
  const once = (kind: string, d: number, f: (t: number) => void) => {
    const t = ac.currentTime;
    if (t < (busy[kind] ?? 0)) return;
    busy[kind] = t + d;
    f(t);
  };

  // the bed: always there, two vowels wide, breathing on two slow waves that never line up
  const bed = ac.createBufferSource(),
    level = ac.createGain(),
    low = band(430, 0.8),
    high = band(850, 0.9),
    bright = ac.createGain();
  bed.buffer = crowd;
  bed.loop = true;
  level.gain.value = 0;
  bed.connect(low).connect(level);
  bed.connect(high).connect(bright).connect(level);
  level.connect(bus);
  bed.start();

  return {
    ac,
    bus,
    bed,
    crowd: (v: number) => {
      const t = ac.currentTime,
        breath = 1 + 0.16 * Math.sin(t * 0.8) + 0.1 * Math.sin(t * 2.1);
      level.gain.setTargetAtTime((0.07 + v * 0.22) * breath, t, 0.25);
      bright.gain.setTargetAtTime(0.4 + v * 0.9, t, 0.25);
    },
    thump: (p: number) =>
      once("ball", 0.09, (t) => {
        tone(380 + p * 60, 150, 0.12 + p * 0.12, 0.1 + p * 0.13, t);
        air(750, 380, 0.05 + p * 0.04, 0.08 + p * 0.18, t, 0.003);
      }),
    tackle: () => once("tackle", 0.25, (t) => air(520, 260, 0.2, 0.35, t, 0.02)),
    post: () =>
      once("post", 0.5, (t) => {
        for (const [f, g] of [
          [523, 0.13],
          [811, 0.09],
          [1130, 0.06],
        ])
          tone(f, f * 0.995, 0.6, g, t, 0.004);
      }),
    whoosh: () => once("whoosh", 0.3, (t) => air(380, 1050, 0.32, 0.4, t, 0.14, 1.6)),
    sparkle: () =>
      once("sparkle", 0.4, (t) => [784, 988, 1175].forEach((f, i) => tone(f, f, 0.32, 0.1, t + i * 0.055, 0.012))),
    pickup: (ours: boolean) =>
      once("pickup", 0.4, (t) =>
        (ours ? [440, 587, 880] : [494, 415, 330]).forEach((f, i) => tone(f, f, 0.22, 0.13, t + i * 0.08, 0.015)),
      ),
    star: (ours: boolean) =>
      once("star", 1, (t) => {
        (ours ? [392, 494, 587, 784] : [330, 392, 466]).forEach((f, i) =>
          tone(f * 0.94, f, 1.1, 0.08, t + i * 0.07, 0.2),
        );
        air(320, 1000, 0.7, 0.3, t, 0.4, 1.2);
      }),
    whistle: (blasts: number) =>
      once("whistle", blasts * 0.4, (t) => {
        for (let i = 0; i < blasts; i++) {
          const at = t + i * 0.36,
            d = i === blasts - 1 ? 0.5 : 0.24;
          // two close notes beat against each other: that is the pea
          for (const f of [1160, 1192]) tone(f, f, d, 0.1, at, 0.025);
          air(1175, 1175, d, 0.12, at, 0.025, 6);
        }
      }),
    ooh: () =>
      once("ooh", 1.6, (t) => {
        sing([190, 240, 150], [400, 820], 1.35, 0.3, t + 0.08, 0.22);
        people(520, 1.5, 0.3, t + 0.05, 0.3);
      }),
    roar: () =>
      once("goal", 3, (t) => {
        sing([220, 310, 250], [620, 1050], 2.4, 0.34, t, 0.16);
        people(700, 3.4, 0.85, t, 0.2, 1.2);
        people(1000, 2.6, 0.45, t + 0.25, 0.4, 1.35);
      }),
    groan: () =>
      once("goal", 3, (t) => {
        sing([210, 185, 115], [480, 760], 1.8, 0.3, t + 0.1, 0.25);
        people(430, 2, 0.3, t + 0.1, 0.3, 0.85);
      }),
    drum: (g: number, at: number) => {
      tone(330, 140, 0.22, g * 0.2, at);
      air(420, 260, 0.06, g * 0.12, at);
    },
    clap: (g: number, at: number) => {
      // a stand never claps quite together
      for (let i = 0; i < 4; i++) air(850 + i * 90, 800, 0.08, g * 0.16, at + Math.random() * 0.028, 0.003, 1.3);
    },
  };
}

// one bar of eighths: d drum, c clap
const BAR = "d.d.ccc.d.d.c.c.";
const EIGHTH = 60 / 116 / 2;

export function makeMatchSound() {
  let s: ReturnType<typeof build> | undefined,
    was = 0,
    since = 9,
    heat = 0, // what just happened, on top of the match's own hype
    due = 0,
    beat = 0,
    next = 0,
    dead = false;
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
      const wide = justWide(k, was, since);
      was = b.vx;
      heat = Math.max(0, heat - dt * 0.35);
      if (!s && on && !dead) {
        const a = audio();
        if (a) s = build(a.ac, a.out);
      }
      // nothing is queued while the phone holds the sound back, or it would all land at once
      if (s?.ac.state !== "running") return;
      const t = s.ac.currentTime;
      if (t >= due) {
        due = t + 0.1;
        const near = k.phase === "play" ? clamp((Math.abs(b.x) - LX * 0.45) / (LX * 0.5)) : 0,
          mood = clamp(clamp(hype) * 0.6 + near * 0.35 + heat);
        s.bus.gain.setTargetAtTime(on ? 1 : 0, t, 0.15);
        s.crowd(mood);
      }
      if (!on) return;

      const speed = Math.hypot(b.vx, b.vz);
      if (since === 0) s.thump(clamp((speed - 8) / 22));
      else if (beats.has("pass")) s.thump(clamp((speed - 8) / 40));
      if (beats.has("tackle")) s.tackle();
      if (beats.has("burst")) s.whoosh();
      if (beats.has("skill")) heat = Math.max(heat, 0.35);
      if (beats.has("gold")) s.sparkle();
      if (beats.has("power")) s.pickup(k.got?.side !== 1);
      if (beats.has("star")) s.star(k.fire[0] >= k.fire[1]);
      if (beats.has("post")) s.post();
      if (beats.has("whistle")) s.whistle(k.phase === "over" ? 3 : 1);
      if (beats.has("goal")) {
        const ours = k.men[k.scorer].side === 0;
        if (ours) s.roar();
        else s.groan();
        heat = ours ? 1 : 0;
      } else if (wide || beats.has("save") || beats.has("post")) {
        s.ooh();
        heat = Math.max(heat, 0.45);
      }

      // the chant: two bars on, two off, louder with the match; it stops for a goal
      if (next < t) next = t + 0.05;
      while (next < t + 0.12) {
        const what = BAR[beat % BAR.length],
          g = 0.45 + clamp(hype) * 0.55;
        if (k.phase === "play" && beat % (BAR.length * 4) < BAR.length * 2) {
          if (what === "d") s.drum(g, next);
          if (what === "c") s.clap(g, next);
        }
        beat++;
        next += EIGHTH;
      }
    },
    stop() {
      dead = true;
      for (const e of touches) removeEventListener(e, wake);
      document.removeEventListener("visibilitychange", hide);
      if (!s) return;
      const { ac, bus, bed } = s,
        t = ac.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setTargetAtTime(0, t, 0.18);
      bed.onended = () => bus.disconnect();
      bed.stop(t + 1.2);
      s = undefined;
    },
  };
}

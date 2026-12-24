/* Everything a footballer does, posed by hand from what the rules say he is doing: kicks, tackles, saves, jumps, dashes
   and goal celebrations. His running is run3d.ts. */
import * as THREE from "three";
import {
  hitOf,
  MARK,
  LX,
  SWING,
  TRICKS,
  type Act,
  type Air,
  type Kick,
  type Man,
  type Strike,
  type Trick,
} from "../engine/kick";
import { hash } from "../engine/rng";
import type { Footballer, Pose } from "./body3d";
import { air, angle, at, boot, clamp, ease, gait, mix, rests, rig, stride3d, track, turn, V, type Gait } from "./run3d";

const G = 14; // the match's own gravity
const LIMBS = ["spine", "armL", "foreL", "armR", "foreR", "thighL", "shinL", "thighR", "shinR"] as const;
/** Nine limb directions in that order: x to his left, y up, z forwards. */
const P = (s: string): Pose =>
  Object.fromEntries(s.split(",").map((d, i) => [LIMBS[i], V(...d.trim().split(" ").map(Number))]));
/** When, pose, how far the whole body is tipped (forwards is plus) and turned (to his left is plus). */
type Frame = [number, Pose, number, number?];
function play(t: number, frames: Frame[]): [Pose, number, number] {
  const i = frames.findIndex((f) => f[0] > t),
    b = frames.at(i)!, // -1, past the end, is the last one
    a = i > 0 ? frames[i - 1] : b,
    k = a === b ? 1 : ease((t - a[0]) / (b[0] - a[0])),
    [turnA, turnB] = [a[3] ?? 0, b[3] ?? 0];
  return [k === 1 ? b[1] : mix(a[1], b[1], k), a[2] + (b[2] - a[2]) * k, turnA + (turnB - turnA) * k];
}

const place = (f: Footballer, m: Man, dir: number, pitch = 0) => {
  f.root.rotation.set(pitch, Math.PI / 2 - dir, 0);
  f.root.position.set(m.x, 1 + (air(m).y ?? 0), m.z);
};
/** A pose whose boots follow the shins: a leg swung back trails its toe. */
function strike(f: Footballer, p: Pose, hands?: THREE.Vector3) {
  f.pose(p, hands);
  const q = f.root.getWorldQuaternion(new THREE.Quaternion());
  for (const j of ["L", "R"] as const) {
    const { x, y, z } = p[`shin${j}`]!,
      l = Math.hypot(x, y, z);
    boot(f, j, V((j === "L" ? 0.2 : -0.2) + (x / l) * 0.4, (z + y * 0.4) / l, (z * 0.4 - y) / l), q);
  }
}
/** Lowest part on the grass, or as far above it as he has jumped. */
function stand(f: Footballer, m: Man, p: Pose, hands?: THREE.Vector3) {
  strike(f, p, hands);
  f.root.position.y = rests(f) + (air(m).y ?? 0);
}
/** Turn his head to a point, as far as a neck goes. */
function watch(f: Footballer, to: { x: number; y: number; z: number }) {
  f.root.updateWorldMatrix(true, true);
  const head = at(f, "spine005"),
    ahead = V(0, 0, 1).applyQuaternion(f.root.quaternion),
    full = new THREE.Quaternion().setFromUnitVectors(ahead, V(to.x, to.y, to.z).sub(head).normalize());
  turn(rig(f).b.spine005, new THREE.Quaternion().rotateTowards(full, 0.8));
}

// one pose a line, in the same order as the names
const [
  FLAT,
  SQUAT,
  BIKE_UP,
  BIKE_HIT,
  BIKE_OVER,
  LEAP,
  NOD,
  FALL,
  BELLY,
  COCK,
  SCISSOR,
  ACROSS,
  KNEES,
  TUCK,
  LEGS,
  POKE,
  STEP,
  UP,
  SLIDE,
  TAKEOFF,
  HANG,
  DROP,
] = `0 1 0.1, 1 0.1 0, 0.9 0.3 0, -1 0.1 0, -0.9 0.3 0, 0.2 -0.8 0.8, 0.1 -0.7 -0.6, -0.2 -0.7 0.9, -0.1 -0.8 -0.5
0 1 0.7, 0.6 -0.7 0.4, 0.2 -0.6 0.6, -0.6 -0.7 0.4, -0.2 -0.6 0.6, 0.25 -0.5 1, 0.05 -1 -0.6, -0.25 -0.5 1, -0.05 -1 -0.6
0 1 0.1, 0.9 0.2 0.3, 0.8 0.5 0, -0.9 0.2 0.3, -0.8 0.5 0, 0.1 -0.1 1, 0 -0.5 0.8, -0.1 -1 0.1, 0 -0.7 -0.8
0 1 0.25, 1 -0.1 -0.3, 0.9 0.1 -0.4, -1 -0.1 -0.3, -0.9 0.1 -0.4, 0.15 -0.9 0.5, 0.05 -0.8 -0.6, 0 0 1, 0 0 1
0 1 0.35, 1 -0.1 -0.4, 0.9 0.1 -0.5, -1 -0.1 -0.4, -0.9 0.1 -0.5, 0.15 -1 0.3, 0.05 -0.9 -0.3, -0.05 0.35 1, 0 0.2 1
0 1 -0.35, 0.8 0.2 -0.3, 0.6 0.4 0.3, -0.8 0.2 -0.3, -0.6 0.4 0.3, 0.1 -1 -0.3, 0 -0.6 -0.8, -0.1 -1 0.1, 0 -0.7 -0.7
0 1 0.15, 0.9 -0.3 -0.4, 0.7 -0.5 -0.4, -0.9 -0.3 -0.4, -0.7 -0.5 -0.4, 0.15 -1 -0.1, 0.05 -1 -0.5, -0.15 -1 0.05, -0.05 -1 -0.25
0 1 -0.2, 0.6 0.5 0.7, 0.1 0.5 0.8, -0.6 0.5 0.7, -0.1 0.5 0.8, 0.15 -1 -0.1, 0.05 -1 -0.4, -0.15 -1 -0.1, -0.05 -1 -0.3
0 1 -0.25, 0.9 0.5 0.15, 0.3 0.9 0.1, -0.9 0.5 0.15, -0.3 0.9 0.1, 0.12 -1 0, 0.05 -1 -0.15, -0.12 -1 0, -0.05 -1 -0.1
0.35 1 0, 0.9 0.1 0.4, 0.7 0.3 0.5, -0.8 0.1 -0.5, -0.8 0.3 -0.3, 0.1 -1 0.1, 0 -1 -0.15, -0.9 -0.6 -0.35, -0.4 -0.3 -1
0.6 1 -0.05, 0.9 0.2 -0.3, 0.8 0.4 -0.3, -0.8 0.2 0.3, -0.6 0.4 0.4, 0.05 -1 0.1, 0 -1 -0.15, 0 0 1, 0 0 1
0.35 1 0.1, 0.9 0 -0.6, 0.8 0.2 -0.5, -0.6 -0.2 0.7, -0.2 0.2 0.9, 0.05 -1 0, 0 -1 -0.2, 0.35 -0.35 1, 0.6 -0.4 0.8
0 1 -0.4, 0.9 0.35 -0.2, 0.8 0.6 0, -0.9 0.35 -0.2, -0.8 0.6 0, 0.25 -1 0.25, 0.05 -0.12 -1, -0.25 -1 0.25, -0.05 -0.12 -1
0 1 0.6, 0.4 -0.6 0.8, 0 -0.7 0.6, -0.4 -0.6 0.8, 0 -0.7 0.6, 0.15 0.1 1, 0.05 -1 -0.5, -0.15 0.1 1, -0.05 -1 -0.5
0 1 0, 1 0 0, 1 0 0, -1 0 0, -1 0 0, 0.1 -1 0, 0 -1 0, -0.1 -1 0, 0 -1 0
0.1 1 0.15, 0.9 -0.1 0.3, 0.7 0.2 0.5, -0.9 -0.2 -0.4, -0.8 0.1 -0.2, 0.2 -0.75 0.75, 0 -0.8 -0.75, -0.1 -0.75 1, 0 -0.62 1
-0.6 1 0.4, 1 0.2 0.1, 0.8 0.5 0.2, -0.9 -0.3 0.1, -0.8 0 0.4, 0 -1 0, 0 -1 0, -0.8 -0.7 0.8, -0.25 -1 0
0 1 0.05, 0.55 0.9 0.1, 0.15 1 0.1, -0.55 0.9 0.1, -0.15 1 0.1
0 1 0.35, 0.9 -0.3 -0.5, 0.6 -0.5 -0.4, -0.9 0.2 0.1, -0.6 0.4 0.2, 0.25 -0.7 0.75, 0 -0.9 -0.6, -0.08 -1 0.25, 0 -1 0.1
0 1 0.12, 0.35 0.3 0.8, 0.1 0.8 0.6, -0.35 0.3 0.8, -0.1 0.8 0.6, 0.12 -0.35 1, 0.03 -1 -0.4, -0.1 -1 -0.25, -0.03 -1 -0.35
0 1 -0.12, 0.85 0.55 0.15, 0.5 0.9 0.2, -0.85 0.55 0.15, -0.5 0.9 0.2, 0.18 -0.75 0.6, 0.05 -0.55 -1, -0.15 -1 0.15, -0.05 -0.4 -1
0 1 0.15, 0.9 0.05 0.2, 0.7 0.1 0.5, -0.9 0.05 0.2, -0.7 0.1 0.5, 0.18 -1 0.3, 0.05 -1 0, -0.18 -1 0.2, -0.05 -1 -0.1`
  .split("\n")
  .map(P);
const ARROW = P(
    "0 1 -0.2, 0.75 -0.5 -0.35, 0.6 -0.7 -0.5, -0.75 -0.5 -0.35, -0.6 -0.7 -0.5, 0.1 -1 -0.15, 0.05 -1 -0.4, -0.1 -1 -0.05, -0.05 -1 -0.15",
  ),
  STING = P(
    "0 1 -0.1, 0.8 0.4 0.6, 0.5 0.5 0.9, -0.8 0.4 0.6, -0.5 0.5 0.9, 0.15 -1 -0.45, 0.05 -0.5 -1, -0.12 -1 -0.65, -0.05 -0.3 -1",
  ),
  STUNG = P(
    "0 1 -0.4, 0.4 0.4 1, 0.15 0.4 1, -0.4 0.4 1, -0.15 0.4 1, 0.15 -0.5 -1, 0.05 0.7 -0.8, -0.15 -0.3 -1, -0.05 0.9 -0.6",
  );
/** A first-time hit, `t` seconds either side of touching the ball: `y` is its height, `run` what he comes from and goes to. */
function hitFrames(act: Air, y: number, run: Pose): Frame[] {
  // where the pelvis can be at contact, and so how steeply the leg goes up to the ball
  const rise = (drop: number, low: number, high: number) => clamp((y - clamp(y - drop, low, high)) / 0.9, -0.8, 0.95);
  if (act === "bicycle") {
    const e = Math.asin(rise(0.78, 0.5, 1.1)),
      leg = V(-0.05, Math.sin(e), Math.cos(e)).applyAxisAngle(V(1), 1.4); // hip to ball, seen from a body tipped back 1.4
    return [
      [-0.28, run, 0],
      [-0.12, BIKE_UP, -0.7],
      [0, { ...BIKE_HIT, thighR: leg, shinR: leg }, -1.4],
      [0.14, BIKE_OVER, -1.62],
      [0.36, FLAT, -1.55],
      [0.6, FLAT, -1.5],
      [0.82, SQUAT, -0.25],
      [1.05, run, 0],
    ];
  }
  if (act === "header")
    return [
      [-0.28, run, 0],
      [-0.1, LEAP, -0.25],
      [0, NOD, 0.4],
      [0.12, NOD, 0.55],
      [0.32, DROP, 0.1],
      [0.42, SQUAT, 0],
      [0.62, run, 0],
    ];
  if (act === "diving")
    return [
      [-0.28, run, 0],
      [-0.12, LEAP, 0.7],
      [0, ARROW, 1.35],
      [0.22, FALL, 1.5],
      [0.4, BELLY, 1.5],
      [0.75, BELLY, 1.5],
      [1, SQUAT, 0.35],
      [1.2, run, 0],
    ];
  if (act === "scorpion")
    return [
      [-0.28, run, 0],
      [-0.14, LEAP, 0.2],
      [0, STING, 0.85], // it is behind him and dropping to his heels
      [0.16, STUNG, 1.85],
      [0.36, STUNG, 1.8],
      [0.6, BELLY, 1.5],
      [0.85, SQUAT, 0.35],
      [1.05, run, 0],
    ];
  const e = rise(0.3, 0.92, 1.5),
    out = Math.sqrt(1 - e * e),
    leg = V(-0.78 * out, e, 0.62 * out),
    lift = Math.max(0, y - 1.2), // off the ground, the other knee bends
    under = { thighL: V(0.05, -1, 0.1 + lift), shinL: V(0, -1, -0.15 - lift * 2) };
  return [
    [-0.28, run, 0],
    [-0.1, COCK, 0],
    [0, { ...SCISSOR, ...under, thighR: leg, shinR: leg }, 0],
    [0.16, ACROSS, 0],
    [0.45, run, 0],
  ];
}
const LASTS: Record<Air, number> = { bicycle: 1.05, header: 0.62, volley: 0.45, diving: 1.2, scorpion: 1.05 };
const flying = (act?: Act): act is Air => !!act && act in LASTS;
/** Which way he looks as he makes contact. */
const faces = (act: Air, m: { x: number; z: number }, ball: THREE.Vector3, shot: number) =>
  act === "bicycle" ? shot + Math.PI : act !== "volley" ? shot : Math.atan2(ball.z - m.z, ball.x - m.x) - 0.9;
/** Where his pelvis is with the boot, or the forehead, on the ball. */
function touches(f: Footballer, m: Man, act: Air, ball: THREE.Vector3, dir: number, run: Pose) {
  const [p, pitch] = play(0, hitFrames(act, ball.y, run));
  place(f, m, dir, pitch);
  strike(f, p);
  const s = f.root.scale.y,
    part =
      act === "scorpion"
        ? at(f, "footR").add(V(0, 0.1 * s))
        : act === "header" || act === "diving"
          ? at(f, "spine005").add(V(0, 0.14 * s, 0.24 * s).applyQuaternion(f.root.quaternion))
          : at(f, "toeR").addScaledVector(p.shinR!.clone().normalize().applyQuaternion(f.root.quaternion), 0.1 * s);
  return ball.clone().sub(part).add(f.root.position);
}
/** A ball he is about to meet: when, where, and how the rules will have him hit it. Runs the next moments ahead,
    him easing up under the drop and turning to face it, so the wind-up suits the hit. */
export function soon(m: Man, k: Kick) {
  const b = k.ball;
  if (!(m.armed || m.y > 0) || m.stun || k.owner >= 0 || k.phase !== "play") return;
  const land = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * G * (b.y - 1.15)))) / G,
    top = Math.max(5, Math.hypot(m.vx, m.vz)),
    at = V(m.x, 0, m.z),
    v = V(m.vx, 0, m.vz),
    // where everybody will be: with a rival near he goes up for it, left alone he lets it drop
    marked = (t: number) =>
      k.men.some(
        (o) =>
          o.side !== m.side &&
          o.role &&
          o.stun < 0.2 &&
          Math.hypot(o.x + o.vx * t - at.x, o.z + o.vz * t - at.z) < MARK,
      ),
    big = (k.powers[m.side].giant ?? 0) > 0,
    dt = 0.02;
  let dir = m.dir;
  for (let t = 0; t <= 0.28; t += dt) {
    const p = V(b.x + b.vx * t, b.y + b.vy * t - (G / 2) * t * t, b.z + b.vz * t);
    const y = Math.max(0, m.y + m.vy * t - (G / 2) * t * t),
      act = hitOf(
        { x: p.x, y: p.y, z: p.z, vy: b.vy - G * t },
        { ...m, x: at.x, y, z: at.z, vx: v.x, vy: m.vy - G * t, vz: v.z, dir },
        marked(t),
        big,
      );
    if (act) return { t, p, act, at };
    if (y > 0) {
      at.addScaledVector(v, dt); // nobody steers in the air
      continue;
    }
    const to = V(b.x + b.vx * land - at.x, 0, b.z + b.vz * land - at.z),
      d = to.length();
    v.lerp(to.multiplyScalar(d < 0.3 ? 0 : (top * Math.min(1, d / 1.8)) / d), 1 - Math.exp(-9 * dt));
    at.addScaledVector(v, dt);
    const face = v.length() > 0.6 ? Math.atan2(v.z, v.x) : Math.atan2(p.z - at.z, p.x - at.x);
    dir = angle(dir, face, 1 - Math.exp(-13 * dt));
  }
}
interface Hit {
  act: Air;
  start: number;
  kick: number;
  y: number;
  dir: number;
  from: THREE.Vector3;
}
const hits = new WeakMap<Man, Hit>();
/** The hit itself, then coming down and getting up, which outlasts the rules' own `kick`. */
function hitting(f: Footballer, m: Man, k: Kick, time: number, run: Pose) {
  let h = hits.get(m);
  if (flying(m.act) && (!h || m.kick > h.kick)) {
    // the ball has already left: wind it back to where he met it
    const since = SWING[m.act] - m.kick,
      t = since + 1 / 60,
      b = k.ball,
      ball = V(b.x - b.vx * t, clamp(b.y - b.vy * t - (G / 2) * t * t, 0.4, 2.4), b.z - b.vz * t),
      dir = faces(m.act, m, ball, Math.atan2(b.vz, b.vx));
    h = {
      act: m.act,
      start: time - since,
      kick: m.kick,
      y: ball.y,
      dir,
      from: touches(f, m, m.act, ball, dir, run),
    };
    hits.set(m, h);
  }
  if (!h) return false;
  h.kick = m.kick;
  const t = time - h.start,
    last = LASTS[h.act];
  if (k.phase === "ready" || t > last) {
    if (!flying(m.act)) hits.delete(m);
    return false;
  }
  const [p, pitch] = play(t, hitFrames(h.act, h.y, run)),
    home = ease(t / (h.act === "diving" ? 0.8 : 0.4)), // a dive slides on to where he is
    turn = h.act === "volley" ? ease(t / 0.3) : ease((t - last + 0.35) / 0.35);
  place(f, m, angle(h.dir, m.dir, turn), pitch);
  f.root.position.x += (h.from.x - m.x) * (1 - home);
  f.root.position.z += (h.from.z - m.z) * (1 - home);
  strike(f, p);
  f.root.position.y = Math.max(rests(f) + (air(m).y ?? 0), h.from.y - (G / 2) * t * t);
  return true;
}
/** Getting ready for the hit he expects; names it, so a change of mind melts too. */
function windUp(f: Footballer, m: Man, k: Kick, run: Pose) {
  const s = soon(m, k);
  if (!s) return;
  const goal = Math.atan2(-m.z, (m.side ? -LX : LX) - m.x),
    dir = faces(s.act, s.at, s.p, goal),
    to = touches(f, m, s.act, s.p, dir, run),
    u = 1 - s.t / 0.28,
    [p, pitch] = play(-s.t, hitFrames(s.act, s.p.y, run));
  place(f, m, angle(m.dir, dir, ease(u)), pitch);
  f.root.position.x += (to.x - m.x) * u;
  f.root.position.z += (to.z - m.z) * u;
  strike(f, p);
  const floor = rests(f) + (air(m).y ?? 0);
  f.root.position.y = Math.max(floor, floor + (to.y - floor) * Math.sin((u * Math.PI) / 2));
  watch(f, s.p);
  return `wind ${s.act}`;
}

/** He has just gone past somebody: the rules stun the beaten man for 0.6 as the dash starts. */
const beat = (m: Man, k: Kick, since: number) =>
  k.men.some(
    (o) => o.side !== m.side && Math.abs(o.stun - (0.6 - since)) < 0.04 && Math.hypot(o.x - m.x, o.z - m.z) < 6,
  );
/** Keeps his own legs unless he is going past somebody. */
function dash(f: Footballer, m: Man, k: Kick, g: Gait, since: number) {
  const w = Math.min(1, since / 0.06, (0.45 - since) / 0.17),
    low = P("0 1 0.8, 0.55 -0.6 -0.8, 0.3 -0.4 -0.9, -0.55 -0.6 -0.8, -0.3 -0.4 -0.9"),
    p = beat(m, k, since) ? mix(g.pose, { ...g.pose, ...low }, w) : { ...g.pose, spine: V(0, 1, 0.45 + w * 0.35) };
  place(f, m, m.dir);
  if (!beat(m, k, since) || since > 0.36) return stride3d(f, g, p);
  // a foot round the ball one way, and gone the other
  const [step] = play(since, [
    [0, { ...p, spine: V(0.35, 1, 0.3), thighR: V(0.35, -0.8, 0.9), shinR: V(0.1, -1, 0) }, 0],
    [0.1, { ...STEP, thighL: p.thighL, shinL: p.shinL }, 0],
    [0.22, { ...p, spine: V(0.5, 1, 0.6), armL: V(0.9, -0.3, 0.1), armR: V(-1, 0.2, 0.1) }, 0],
    [0.36, p, 0],
  ]);
  stand(f, m, step);
}

/** Off the ground: thrown up by both arms, hung there, legs down to meet the grass; then the knees take it. */
function jump(f: Footballer, m: Man, k: Kick, time: number, run: Pose) {
  const l = track(f, m, time, false),
    { y = 0, vy = 0 } = air(m),
    since = time - l.down;
  place(f, m, m.dir);
  if (y > 0) {
    const u = clamp((1 - vy / l.off) / 2, 0, 1), // 0 leaving, 0.5 at the top, 1 landing
      [p] = play(u, [
        [0.04, { ...SQUAT, armL: V(0.4, -0.6, -0.7), armR: V(-0.4, -0.6, -0.7) }, 0],
        [0.18, TAKEOFF, 0],
        [0.5, HANG, 0],
        [0.85, DROP, 0],
        [1, DROP, 0],
      ]);
    strike(f, p);
    // measured from legs at full stretch, so tucking them does not drop him; the boots push off before he follows
    const floor = rests(f);
    f.root.position.y = Math.max(floor, floor + (y + 0.98 * f.root.scale.y - floor) * ease(u / 0.2));
    if (k.owner < 0 && k.ball.y > 1) watch(f, k.ball);
    return true;
  }
  if (since > 0.3) return false;
  const w = since < 0.08 ? 0.35 + 0.65 * ease(since / 0.08) : 1 - ease((since - 0.08) / 0.22);
  stand(
    f,
    m,
    mix(
      run,
      { ...SQUAT, armL: V(0.8, -0.4, 0.3), armR: V(-0.8, -0.4, 0.3) },
      w * (Math.hypot(m.vx, m.vz) > 3 ? 0.6 : 0.85),
    ),
  );
  return true;
}

/** A keeper at full stretch: the hands are where the rules put them, the body follows. */
function dive(f: Footballer, m: Man, run: Pose) {
  const s = m.side ? -1 : 1,
    dz = m.hz - m.z,
    far = clamp((Math.hypot(dz, Math.max(0, m.hy - 1.3)) - 0.3) / 0.8, 0, 1),
    lean = Math.atan2(dz, Math.max(0.15, m.hy + 0.2)) * far,
    hand = V(m.x + s * 0.12, m.hy, m.hz),
    pelvis = V(m.x, 0.9, m.z).lerp(hand.clone().add(V(0, -1.24 * Math.cos(lean), -1.24 * Math.sin(lean))), far);
  f.root.rotation.set(0, (s * Math.PI) / 2, lean * s);
  f.root.position.copy(pelvis);
  const p = {
    ...run,
    thighL: V(0.2, -1, dz * s < 0 ? 0.5 : -0.1),
    shinL: V(0.05, -0.8, -0.5),
    thighR: V(-0.2, -1, dz * s > 0 ? 0.5 : -0.1),
    shinR: V(-0.05, -0.8, -0.5),
  };
  f.pose(p, hand);
  const floor = rests(f);
  if (floor > f.root.position.y) {
    f.root.position.y = floor;
    f.pose(p, hand);
  }
}

const legsOf = ({ thighL, shinL, thighR, shinR }: Pose): Pose => ({ thighL, shinL, thighR, shinR });
const DANCES = ["knees", "wide", "flip", "robot", "cradle"] as const;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function celebrate(f: Footballer, m: Man, k: Kick, time: number, g: Gait) {
  const over = k.phase === "over",
    star = k.men[k.scorer],
    mine = m === star && !over,
    h = hits.get(m),
    late = mine && h ? Math.max(0, k.t - (time - h.start - LASTS[h.act])) : 0, // he had to get up first
    t = k.t - late,
    halt = 1 - ease((over ? 0 : Math.hypot(m.vx, m.vz)) / 2.5),
    pick = DANCES[hash(star?.card.id ?? "") % DANCES.length],
    dance = pick === "flip" && (late > 0.6 || calm()) ? "wide" : pick,
    run = g.pose,
    wave = Math.sin(time * 9 + m.role) * 0.22,
    up = { ...run, ...UP };
  // once he stops he turns to the near touchline, where both cameras are; on his knees he cannot
  let dir = angle(m.dir, Math.PI * 0.75, halt),
    p: Pose = up,
    pitch = 0,
    hop = 0;
  if (mine && dance === "knees") {
    if (t > 0.5 && Math.hypot(m.vx, m.vz) > 0) dir = Math.atan2(m.vz, m.vx);
    [p] = play(t, [
      [0.35, { ...run, ...P("0 1 0.1, 1 0.12 0, 1 0.2 0, -1 0.12 0, -1 0.2 0") }, 0],
      [0.6, { ...KNEES, spine: V(Math.sin(time * 7) * 0.1, 1, -0.4) }, 0],
    ]);
  } else if (mine && dance === "flip" && t > 1.15) {
    const crouch = { ...SQUAT, ...UP, spine: SQUAT.spine };
    [p, pitch] = play(t, [
      [1.15, up, 0],
      [1.3, { ...SQUAT, armL: V(0.3, -0.6, -0.8), armR: V(-0.3, -0.6, -0.8) }, 0],
      [1.42, { ...LEGS, ...UP }, -0.5],
      [1.62, TUCK, -Math.PI * 1.05],
      [1.82, crouch, -Math.PI * 1.85],
      [1.9, crouch, -Math.PI * 2],
      [2.1, up, -Math.PI * 2],
    ]);
    const u = clamp((t - 1.36) / 0.52, 0, 1);
    hop = 3 * u * (1 - u);
  } else if (mine && dance === "wide") {
    const b = Math.sin(time * 5) * 0.3; // banking like a plane
    p = { ...run, ...P(`${b * 0.6} 1 0.12, 1 ${0.12 - b} 0, 1 ${0.2 - b} 0, -1 ${0.12 + b} 0, -1 ${0.2 + b} 0`) };
  } else if ((dance === "robot" || dance === "cradle") && !over && (mine || (halt > 0 && m.role))) {
    const n = time * 3.2,
      side = Math.floor(n) % 2 ? 1 : -1,
      q = side * (2 * ease(Math.min(1, (n % 1) * 4)) - 1), // snaps across, then holds
      r = Math.sin(time * 4.6),
      arms =
        dance === "robot"
          ? `${q * 0.16} 1 0.08, 1 0 0.15, 0.12 ${q} 0.35, -1 0 0.15, -0.12 ${-q} 0.35`
          : `${r * 0.3} 1 -0.05, ${0.45 + r * 0.15} -0.85 0.5, ${-0.75 + r * 0.15} ${0.05 - r * 0.3} 0.7, ${-0.45 + r * 0.15} -0.85 0.5, ${0.75 + r * 0.15} ${-0.15 + r * 0.3} 0.85`;
    p = mix(up, { ...run, ...P(arms) }, mine ? Math.max(halt, ease((t - 0.9) / 0.3)) * ease(t / 0.3) : halt);
  } else {
    p = { ...up, armL: V(0.55, 0.9 + wave, 0.1), armR: V(-0.55, 0.9 - wave, 0.1) };
    hop = mine ? 0 : Math.abs(Math.sin(time * 6.5 + m.role * 1.7)) * 0.28 * halt;
  }
  place(f, m, dir, pitch);
  // on the move and upright, the legs are still his run
  if (halt < 0.4 && !pitch && !hop && !(dance === "knees" && mine && t > 0.35))
    stride3d(f, g, { ...p, ...legsOf(run) });
  else stand(f, m, p);
  f.root.position.y += hop;
}

/** Seconds he takes to change from whatever he was doing into this. */
const INTO: Record<string, number> = { hit: 0.05, kick: 0.04, jump: 0.05, trick: 0.07, slide: 0.08, dive: 0.08 };
interface Shown {
  how: string;
  since: number;
  now: THREE.Quaternion[];
  old: THREE.Quaternion[];
  /** the body, from where the rules have him */
  at: THREE.Vector3;
  from: THREE.Vector3;
}
const shown = new WeakMap<Footballer, Shown>();
/** Whatever he did last melts into what he does now, so a wrong guess or a cut-off move never snaps. */
function melt(f: Footballer, m: Man, how: string, time: number) {
  const parts = [f.root, ...rig(f).joints];
  let s = shown.get(f);
  if (!s) {
    const copy = () => parts.map((o) => o.quaternion.clone());
    s = { how, since: -9, now: copy(), old: copy(), at: V(), from: V() };
    shown.set(f, s);
  }
  if (how !== s.how) {
    [s.old, s.now] = [s.now, s.old];
    s.from.copy(s.at);
    s.how = how;
    s.since = time;
  }
  const k = 1 - ease((time - s.since + 1 / 60) / (INTO[how] ?? 0.15)),
    { position: p } = f.root;
  if (k > 0) {
    for (const [i, o] of parts.entries()) o.quaternion.slerp(s.old[i], k);
    p.lerp(V(m.x, 0, m.z).add(s.from), k);
    f.root.updateWorldMatrix(false, true);
    p.y = Math.max(p.y, rests(f));
  }
  for (const [i, o] of parts.entries()) s.now[i].copy(o.quaternion);
  s.at.set(p.x - m.x, p.y, p.z - m.z);
}
/** Poses every man, every frame. */
export function move(f: Footballer, m: Man, k: Kick, time: number) {
  melt(f, m, act(f, m, k, time), time);
}
/** Poses him and names what he is doing. */
function act(f: Footballer, m: Man, k: Kick, time: number): string {
  const goal = k.phase === "goal",
    over = k.phase === "over",
    foe = m.side ? 0 : 1,
    has = k.men[k.owner] === m,
    won = goal ? k.men[k.scorer]?.side === m.side : over && k.score[m.side] > k.score[foe],
    l = track(f, m, time, has && m.role > 0),
    g = gait(f, m, over ? { ...l, v: 0, push: 0, bend: 0 } : l, time),
    run = g.pose;
  if (!m.role && m.dive && !won) {
    dive(f, m, run);
    return "dive";
  }
  if (hitting(f, m, k, time, run)) return "hit";
  // the rules stop this clock at a goal, and every clock at the whistle
  if (!over && m.slide - (goal ? k.t : 0) > 0) {
    place(f, m, m.dir, -1.05);
    stand(f, m, SLIDE);
    return "slide";
  }
  // a rainbow lets go of the ball like a kick, but it is still a trick
  if (!over && m.kick > 0 && !flying(m.act) && m.trick !== "rainbow") {
    kick(f, m, k, run);
    return "kick";
  }
  if (won) {
    celebrate(f, m, k, time, g);
    return "won";
  }
  if ((k.powers[foe].freeze ?? 0) > 0) {
    // caught in mid-stride
    const mid = gait(f, m, { phase: 0.3 + m.role * 0.5, v: 5, push: 0, bend: 0, ball: 0 }, 0).pose;
    place(f, m, m.dir);
    f.root.position.x += Math.sin(time * 70 + m.role) * 0.008;
    stand(f, m, { ...mid, ...FROZEN });
    return "ice";
  }
  if (!over && time - l.slid < 0.5) {
    // up off the floor
    const [p, pitch] = play(time - l.slid, [
      [0, SLIDE, -1.05],
      [0.28, SQUAT, -0.15],
      [0.5, run, 0],
    ]);
    place(f, m, m.dir, pitch);
    stand(f, m, p);
    return "rise";
  }
  if (!over && m.stun > 0.05) {
    const w = Math.min(1, m.stun * 2);
    place(f, m, m.dir);
    stand(f, m, { ...run, ...REEL, spine: V(Math.sin(time * 14) * 0.2 * w, 1, 0.75 * w) });
    return "stun";
  }
  if (!over && m.trick && m.tricking > 0) {
    trick(f, m, m.trick, run);
    return "trick";
  }
  if (jump(f, m, k, time, run)) return m.y > 0 ? "jump" : "land";
  if (!m.role) return keeper(f, m, k, g, has);
  return upfield(f, m, k, time, g);
}
const FROZEN = P("0 1 0.3, 0.8 -0.5 0.35, 0.5 0.2 0.8, -0.8 -0.5 -0.2, -0.6 0.3 0.5"),
  REEL = P("0 1 0, 1 0.1 0.4, 0.8 0.3 0.4, -1 -0.1 0.4, -0.8 0.2 0.4"),
  /** A line a frame: when, how far he is turned to his left, and the pose. */
  frames = (all: string): Frame[] =>
    all.split("\n").map((line) => {
      const [head, pose] = line.split(":"),
        [t, yaw] = head.split(" ").map(Number);
      return [t, P(pose), 0, yaw];
    });
/** The same move off the other foot. */
const mirror = (p: Pose): Pose => {
  const flip = (v?: THREE.Vector3) => v!.clone().setX(-v!.x);
  return {
    spine: flip(p.spine),
    armL: flip(p.armR),
    foreL: flip(p.foreR),
    armR: flip(p.armL),
    foreR: flip(p.foreL),
    thighL: flip(p.thighR),
    shinL: flip(p.shinR),
    thighR: flip(p.thighL),
    shinR: flip(p.shinL),
  };
};
/** Shots and tricks, for a right foot, timed as a share of what the rules give them. The ball has gone by the first frame of a shot. */
const KICKS: Record<Strike | "shot" | "pass", Frame[]> = {
  shot: frames(`0.09 -0.3 : 0.15 1 -0.2, 1 0.35 -0.35, 0.8 0.5 -0.5, -0.8 -0.3 0.5, -0.5 0.1 0.8, 0.12 -1 0.25, 0.02 -1 -0.15, -0.15 -0.8 -0.9, -0.05 -0.1 -1
0.25 0 : 0.12 1 0.2, 0.95 0.1 0.3, 0.6 0.3 0.6, -0.9 -0.2 -0.3, -0.7 0 -0.4, 0.1 -1 0.05, 0.02 -1 -0.25, -0.05 -1 0.3, -0.02 -1 0.4
0.5 0.3 : 0.1 1 0.05, 0.5 0 1, -0.5 0.2 0.8, -0.9 0 -0.8, -0.7 0 -0.9, 0.08 -1 -0.15, 0 -1 -0.3, 0.12 0.1 1, 0.15 0.35 1
1 0.1 : 0.05 1 0.25, 0.6 -0.3 0.6, -0.2 0.2 0.8, -0.8 -0.4 -0.6, -0.5 -0.2 -0.7, 0.1 -1 -0.35, 0 -1 -0.6, 0.05 -0.6 0.9, 0.02 -1 0.1`),
  pass: frames(`0 -0.15 : 0.05 1 0.1, 0.9 -0.3 -0.1, 0.7 0.1 0.3, -0.8 -0.5 0.2, -0.5 0 0.7, 0.1 -1 0.2, 0.02 -1 -0.25, -0.25 -1 -0.45, -0.1 -0.7 -0.7
0.2 0 : 0.05 1 0.2, 0.9 -0.4 0.1, 0.6 0 0.5, -0.8 -0.6 -0.1, -0.5 -0.2 0.3, 0.1 -1 0, 0.02 -1 -0.3, -0.1 -1 0.3, 0 -1 0.3
0.55 0.1 : 0.05 1 0.15, 0.8 -0.5 0.4, 0.3 0 0.8, -0.8 -0.5 -0.4, -0.5 -0.2 -0.2, 0.1 -1 -0.1, 0.02 -1 -0.4, 0.05 -0.75 0.75, 0.1 -0.85 0.6
1 0 : 0 1 0.2, 0.6 -0.7 0.3, 0.2 -0.2 0.8, -0.6 -0.7 -0.2, -0.3 -0.3 0.3, 0.1 -1 -0.2, 0 -1 -0.5, 0 -0.85 0.6, 0 -1 0`),
  // the leg whips across him and he falls away the other side
  trivela:
    frames(`0.06 0.45 : 0.35 1 0, 1 0.3 0, 0.9 0.5 0.1, -0.9 0 0.4, -0.6 0.3 0.6, 0.15 -1 0.2, 0.02 -1 -0.2, -0.5 -0.8 -0.8, -0.2 -0.2 -1
0.17 0.2 : -0.1 1 0.15, 1 0 -0.1, 0.9 0.2 -0.2, -1 0 -0.1, -0.9 0.3 -0.1, 0.05 -1 0.05, 0 -1 -0.25, 0.1 -1 0.35, 0.2 -1 0.3
0.42 -0.35 : -0.55 1 -0.1, 0.9 -0.4 -0.6, 0.7 -0.5 -0.7, -1 0.6 0, -0.9 0.9 0, -0.15 -1 0, -0.1 -1 -0.2, 0.95 -0.3 0.7, 1 0 0.35
0.75 -0.45 : -0.5 1 -0.05, 0.9 -0.3 -0.6, 0.7 -0.4 -0.7, -1 0.5 0, -0.9 0.8 0, -0.15 -1 -0.05, -0.1 -1 -0.25, 0.9 -0.35 0.6, 0.95 -0.2 0.2
1 -0.1 : -0.1 1 0.2, 0.8 -0.5 -0.2, 0.5 -0.1 0.3, -0.9 -0.1 0.1, -0.7 0.3 0.3, 0.05 -1 -0.3, 0 -1 -0.5, 0.35 -0.8 0.5, 0.2 -1 0`),
  // hips open, then the whole man wraps round it
  curler:
    frames(`0.06 -0.75 : 0.45 1 -0.15, 1 0.4 0.1, 1 0.5 0, -0.9 -0.4 -0.3, -0.8 -0.2 -0.2, 0.3 -1 0.2, 0.15 -1 -0.1, -0.95 -0.7 -0.6, -0.5 -0.35 -1
0.2 -0.2 : 0.45 1 0, 1 0.1 0.2, 0.9 0.3 0.4, -1 0 -0.3, -0.9 0.1 -0.4, 0.25 -1 0.05, 0.15 -1 -0.2, -0.45 -1 0.45, -0.1 -1 0.5
0.5 0.75 : 0.4 1 -0.25, 0.9 -0.2 -0.6, 0.7 -0.1 -0.8, -0.9 0.3 0.5, -0.4 0.4 0.9, 0.2 -1 0, 0.1 -1 -0.2, 0.25 -0.1 1, 0.75 0.1 0.8
0.8 0.95 : 0.2 1 -0.1, 0.9 -0.2 -0.6, 0.7 -0.1 -0.8, -0.8 0.2 0.7, -0.2 0.3 0.9, 0.15 -1 -0.1, 0.05 -1 -0.3, 0.35 -0.3 1, 0.6 -0.4 0.5
1 0.4 : 0.1 1 0.2, 0.8 -0.5 -0.2, 0.5 -0.1 0.2, -0.7 -0.3 0.4, -0.3 0.2 0.8, 0.1 -1 -0.3, 0 -1 -0.5, 0.2 -0.8 0.6, 0.1 -1 0`),
  // a stab that stops dead, over the ball
  knuckle:
    frames(`0 0 : 0 1 0.35, 0.9 0 -0.4, 0.8 0.2 -0.3, -0.9 0 -0.4, -0.8 0.2 -0.3, 0.12 -1 0.35, 0.02 -1 -0.5, -0.1 -0.95 -0.05, -0.05 -0.15 -1
0.13 0 : 0 1 0.6, 0.8 -0.3 -0.7, 0.6 -0.2 -0.9, -0.8 -0.3 -0.7, -0.6 -0.2 -0.9, 0.12 -1 0.15, 0.02 -1 -0.5, -0.05 -0.85 0.6, -0.02 -0.9 0.55
0.7 0 : 0 1 0.5, 0.9 -0.3 -0.5, 0.7 -0.2 -0.7, -0.9 -0.3 -0.5, -0.7 -0.2 -0.7, 0.12 -1 0.15, 0.02 -1 -0.55, -0.05 -0.85 0.6, -0.02 -0.9 0.5
1 0 : 0 1 0.3, 0.7 -0.6 -0.1, 0.4 -0.1 0.5, -0.7 -0.6 -0.1, -0.4 -0.1 0.5, 0.1 -1 -0.2, 0 -1 -0.6, 0 -0.9 0.5, 0 -1 0`),
  // everything says thunder, then a toe under it
  panenka:
    frames(`0 -0.45 : 0.1 1 -0.45, 1 0.8 -0.1, 0.8 1 -0.2, -1 0.1 0.4, -0.7 0.4 0.7, 0.12 -1 0.35, 0.02 -1 -0.1, -0.2 -0.5 -1, -0.05 0.5 -1
0.09 -0.45 : 0.1 1 -0.4, 1 0.8 -0.1, 0.8 1 -0.2, -1 0.1 0.4, -0.7 0.4 0.7, 0.12 -1 0.35, 0.02 -1 -0.1, -0.2 -0.5 -1, -0.05 0.5 -1
0.28 0 : 0 1 -0.3, 0.9 -0.5 0.1, 0.7 0 0.6, -0.9 -0.5 0.1, -0.7 0 0.6, 0.12 -1 0.3, 0.02 -1 -0.6, -0.05 -0.95 0.35, -0.02 -0.8 0.7
0.85 0 : 0 1 -0.35, 0.9 -0.6 0.2, 0.6 0.2 0.8, -0.9 -0.6 0.2, -0.6 0.2 0.8, 0.12 -1 0.3, 0.02 -1 -0.6, -0.05 -0.7 0.7, -0.02 -0.5 0.9
1 0 : 0 1 0, 0.7 -0.7 0.1, 0.4 0 0.7, -0.7 -0.7 0.1, -0.4 0 0.7, 0.1 -1 0, 0 -1 -0.4, 0 -0.85 0.55, 0 -1 0.1`),
  // round the back of the standing leg
  rabona:
    frames(`0.05 -0.5 : -0.3 1 0.1, 1 0.4 0.2, 0.9 0.6 0.1, -1 0.2 0, -0.9 0.4 0, 0.05 -0.9 0.4, 0 -1 -0.35, -0.55 -0.7 -0.85, -0.1 -0.3 -1
0.2 -0.6 : -0.5 1 0.2, 1 0.5 0, 0.9 0.8 0, -1 0 0, -0.9 0.3 0, -0.1 -0.9 0.35, -0.1 -1 -0.45, 0.55 -0.9 -0.45, 0.85 -0.7 0.1
0.5 -0.7 : -0.65 1 0.15, 1 0.6 0, 0.8 1 0, -1 -0.1 0, -0.9 0.2 0, -0.15 -0.9 0.3, -0.1 -1 -0.45, 0.75 -0.8 -0.4, 1 -0.15 0.65
0.75 -0.6 : -0.55 1 0.15, 1 0.5 0, 0.8 0.9 0, -1 -0.1 0, -0.9 0.2 0, -0.1 -0.9 0.3, -0.1 -1 -0.45, 0.7 -0.85 -0.4, 0.95 -0.4 0.45
1 -0.1 : -0.1 1 0.25, 0.9 -0.2 0, 0.7 0.1 0.3, -0.9 -0.3 0, -0.7 0 0.3, 0.1 -0.95 0.3, 0 -1 -0.4, -0.1 -1 -0.3, 0 -0.8 -0.7`),
  backheel:
    frames(`0.05 0 : 0 1 -0.05, 0.9 -0.1 0.4, 0.6 0.2 0.7, -0.9 -0.3 -0.4, -0.7 -0.1 -0.4, 0.12 -1 0, 0.02 -1 -0.2, -0.05 -0.6 0.85, 0 -1 0.3
0.22 0 : 0 1 0.4, 0.9 -0.1 -0.2, 0.7 0.1 -0.1, -0.9 0 0.4, -0.6 0.3 0.6, 0.12 -1 0.2, 0.02 -1 -0.3, -0.05 -1 -0.25, 0 -0.55 -0.9
0.65 0 : 0 1 0.6, 0.9 0.1 -0.3, 0.8 0.3 -0.3, -0.9 0 0.6, -0.5 0.3 0.8, 0.12 -1 0.2, 0.02 -1 -0.3, -0.05 -0.75 -0.8, 0 0.25 -1
1 0 : 0 1 0.25, 0.7 -0.6 0, 0.4 -0.1 0.5, -0.7 -0.6 0, -0.4 -0.1 0.5, 0.1 -1 0, 0 -1 -0.4, 0 -1 -0.4, 0 -0.7 -0.7`),
};
const FEINTS: Record<Trick, Frame[]> = {
  // round the outside of the ball and down, his weight thrown after it
  stepover:
    frames(`0 0.25 : 0.2 1 0.3, 0.9 0 0.2, 0.7 0.3 0.4, -0.9 0 0.2, -0.7 0.3 0.4, 0.15 -0.9 0.3, 0.05 -1 -0.45, 0.45 -0.7 0.7, 0.35 -1 0.1
0.35 0 : 0.25 1 0, 1 0.1 -0.2, 0.9 0.3 -0.2, -1 0.4 0.1, -0.9 0.7 0.1, 0.15 -0.95 0.2, 0.05 -1 -0.45, 0.05 -0.1 1, 0.05 -0.55 0.85
0.68 -0.35 : -0.75 1 0.4, 1 0.5 0, 0.8 0.9 0, -0.9 -0.5 0.2, -0.8 -0.2 0.4, 0.35 -1 -0.1, 0.45 -1 -0.4, -1 -0.6 0.5, -0.35 -1 -0.1
1 0.2 : 0.55 1 0.5, 0.9 -0.4 -0.3, 0.7 -0.1 -0.2, -1 0.1 0.2, -0.8 0.4 0.4, 0.6 -0.8 0.5, 0.2 -1 -0.4, -0.55 -1 -0.4, -0.3 -0.8 -0.8`),
  // one sole on the ball, all the way round, then the other
  roulette:
    frames(`0 0 : 0 1 0.25, 1 0 0.2, 0.9 0.2 0.3, -1 0 0.2, -0.9 0.2 0.3, 0.12 -0.95 0.1, 0.02 -1 -0.4, 0 -0.35 1, 0 -1 0.15
0.3 1.885 : 0.3 1 0.1, 1 0.3 0, 0.9 0.5 0, -1 -0.1 0, -0.9 0.1 0, 0.3 -0.9 -0.35, 0.1 -0.7 -0.8, -0.15 -1 0.1, -0.05 -1 -0.25
0.65 4.3982 : 0.3 1 0.1, 1 0.3 0, 0.9 0.5 0, -1 -0.1 0, -0.9 0.1 0, 0.1 -0.35 1, 0.05 -1 0.1, -0.15 -1 0, -0.05 -1 -0.35
1 6.2832 : 0 1 0.4, 0.9 -0.3 -0.3, 0.6 -0.1 0, -0.9 -0.3 0.4, -0.5 0.2 0.7, 0.12 -1 -0.4, 0.02 -0.9 -0.7, -0.1 -0.6 0.9, 0 -1 -0.1`),
  // nudged out, snatched back in; the hips go with it
  elastico:
    frames(`0 0 : 0 1 0.3, 0.9 -0.2 0.2, 0.7 0.2 0.5, -0.9 -0.2 0.2, -0.7 0.2 0.5, 0.15 -0.95 0.2, 0.05 -1 -0.5, -0.2 -0.75 0.8, -0.1 -1 0.2
0.35 -0.55 : -0.7 1 0.3, 1 0.5 0.1, 0.9 0.8 0.1, -1 -0.4 0.1, -0.9 -0.1 0.3, 0.3 -1 0, 0.3 -1 -0.45, -0.85 -0.6 0.8, -0.6 -0.9 0.35
0.68 0.7 : 0.7 1 0.35, 1 -0.5 0, 0.9 -0.2 0.2, -1 0.5 0, -0.9 0.8 0, 0.25 -1 0, 0 -1 -0.5, 0.6 -0.65 0.8, 0.75 -0.85 0.3
1 0.25 : 0.35 1 0.5, 0.9 -0.4 -0.3, 0.6 -0.1 0, -0.9 0 0.3, -0.6 0.3 0.6, 0.4 -0.8 0.6, 0.15 -1 -0.3, -0.2 -1 -0.4, -0.1 -0.8 -0.8`),
  // rolled up the calf, heeled over his own head
  rainbow:
    frames(`0 0 : 0 1 0.7, 0.9 -0.2 -0.4, 0.7 0 -0.5, -0.9 -0.2 -0.4, -0.7 0 -0.5, 0.1 -0.8 0.55, 0 -1 -0.5, -0.05 -0.95 0.05, 0 -0.8 -0.7
0.27 0 : 0 1 0.85, 1 0.3 -0.2, 0.9 0.5 -0.2, -1 0.3 -0.2, -0.9 0.5 -0.2, 0.1 -1 0.05, 0 -1 -0.25, -0.05 -0.55 -1, 0 0.6 -1
0.55 0 : 0 1 -0.25, 0.9 0.6 0.1, 0.6 0.9 0.1, -0.9 0.6 0.1, -0.6 0.9 0.1, 0.18 -0.6 0.7, 0.05 -0.8 -0.7, -0.15 -0.9 -0.3, -0.05 -0.4 -1
0.85 0 : 0 1 0.1, 0.9 0.1 0.2, 0.7 0.3 0.4, -0.9 0.1 0.2, -0.7 0.3 0.4, 0.18 -1 0.3, 0.05 -1 0, -0.18 -1 0.1, -0.05 -1 -0.2
1 0 : 0 1 0.5, 0.7 -0.5 0.2, 0.4 -0.1 0.6, -0.7 -0.5 0.2, -0.4 -0.1 0.6, 0.2 -0.75 0.75, 0.05 -1 -0.45, -0.15 -0.9 0.1, -0.05 -0.9 -0.7`),
  // through his legs, and round him
  nutmeg:
    frames(`0 0 : 0 1 0, 0.9 0 -0.2, 0.8 0.2 0, -0.9 0 0.3, -0.7 0.3 0.4, 0.12 -0.95 0.2, 0.02 -1 -0.5, 0 -0.8 0.6, 0 -0.9 0.5
0.28 0 : 0 1 -0.2, 1 0.1 -0.3, 0.9 0.3 -0.2, -1 0.1 0.1, -0.9 0.3 0.2, 0.12 -0.95 0.25, 0.02 -1 -0.6, 0.05 -0.45 1, 0.05 -0.55 0.9
0.7 0.45 : 0.75 1 0.35, 1 -0.4 0, 0.9 -0.1 0.2, -1 0.5 0, -0.9 0.8 0.1, 1 -0.7 0.3, 0.35 -1 -0.1, -0.45 -1 -0.2, -0.45 -1 -0.4
1 -0.1 : 0.2 1 0.55, 0.8 -0.5 -0.4, 0.5 -0.2 -0.3, -0.8 -0.2 0.5, -0.4 0.3 0.8, 0.2 -1 -0.4, 0.1 -0.9 -0.7, 0.1 -0.6 0.9, 0 -1 -0.1`),
};
/** Only the drawing turns, hops and steps aside: the rules keep him running. */
function trick(f: Footballer, m: Man, how: Trick, run: Pose) {
  const u = 1 - m.tricking / TRICKS[how],
    [right, , turned] = play(u, FEINTS[how]),
    left = m.card.foot === "L",
    p = left ? mirror(right) : right,
    yaw = left ? -turned : turned,
    arc = (a: number, b: number) => Math.sin(clamp((u - a) / (b - a), 0, 1) * Math.PI),
    on = how === "roulette" ? arc(0, 1) * 0.35 : 0, // over the ball
    aside = how === "nutmeg" ? arc(0.3, 1) * (left ? -0.3 : 0.3) : 0;
  place(f, m, m.dir);
  f.root.rotation.y += yaw;
  f.root.position.x += Math.cos(m.dir) * on + Math.sin(m.dir) * aside;
  f.root.position.z += Math.sin(m.dir) * on - Math.cos(m.dir) * aside;
  stand(f, m, how === "roulette" ? p : mix(p, run, 0.15));
  if (how === "rainbow") f.root.position.y += Math.max(0, arc(0.25, 0.88) * 0.45 - (air(m).y ?? 0));
}

/** Ball struck: which way it went, off which foot, whether it was only a pass, or a foot poked in at somebody else's (a shorter clock). */
const swings = new WeakMap<Man, { clock: number; dir: number; left: boolean; pass: boolean; poke: boolean }>();
function kick(f: Footballer, m: Man, k: Kick, run: Pose) {
  let s = swings.get(m);
  if (!s || m.kick > s.clock) {
    const b = k.ball;
    // the bend gives the foot away: inside of the right curls to his left, outside of it to his right
    const left =
      b.spin && m.act === "curler" ? b.spin < 0 : b.spin && m.act === "trivela" ? b.spin > 0 : m.card.foot === "L";
    s = { clock: 0, dir: Math.atan2(b.vz, b.vx), left, pass: k.beats.includes("pass"), poke: !m.act && m.kick < 0.26 };
    swings.set(m, s);
  }
  s.clock = m.kick;
  place(f, m, m.dir);
  if (s.poke) return stand(f, m, mix(run, POKE, ease(Math.min((0.25 - m.kick) / 0.07, m.kick / 0.12))));
  const how = m.act as Strike | undefined,
    [p, , yaw] = play(1 - m.kick / (how ? SWING[how] : 0.3), KICKS[how ?? (s.pass ? "pass" : "shot")]);
  f.root.rotation.y = Math.PI / 2 - (how === "backheel" ? s.dir + Math.PI : m.dir) + (s.left ? -yaw : yaw);
  stand(f, m, s.left ? mirror(p) : p);
}
function keeper(f: Footballer, m: Man, k: Kick, g: Gait, has: boolean) {
  place(f, m, m.dir);
  // he hugs a ball he has caught
  if (has) {
    stride3d(f, g, g.pose, V(m.x + Math.cos(m.dir) * 0.32, 1.05, m.z + Math.sin(m.dir) * 0.32));
    return "hug";
  }
  const ready = { ...g.pose, ...P("0 1 0.34, 0.65 -0.6 0.35, 0.3 0.2 0.9, -0.65 -0.6 0.35, -0.3 0.2 0.9") };
  if (g.go > 0.3) {
    stride3d(f, g, ready);
    return "run";
  }
  stand(f, m, {
    ...ready,
    thighL: V(0.35, -1, 0.42),
    shinL: V(0.08, -1, -0.3),
    thighR: V(-0.35, -1, 0.42),
    shinR: V(-0.08, -1, -0.3),
  });
  watch(f, k.ball);
  return "ready";
}
function upfield(f: Footballer, m: Man, k: Kick, time: number, g: Gait) {
  const since = time - track(f, m, time, false).dash,
    loading = k.men[k.owner] === m ? k.charge[m.side] : 0;
  if (since < 0.45) {
    dash(f, m, k, g, since);
    return "dash";
  }
  const wind = windUp(f, m, k, g.pose);
  if (wind) return wind;
  place(f, m, m.dir);
  if (m.armed) {
    const s = Math.sin(time * 6) * 0.08;
    stride3d(f, g, {
      ...g.pose,
      ...P(`${s} 1 -0.04, 0.95 ${s - 0.25} 0.2, 0.75 0.25 0.5, -0.95 ${-s - 0.25} 0.2, -0.75 0.25 0.5`),
    });
    watch(f, k.ball);
  } else if (loading) {
    // opening up to shoot
    const arms = P("0.12 1 0.02, 0.95 -0.1 0.3, 0.8 0.2 0.4, -0.85 -0.35 -0.5, -0.6 -0.2 -0.4");
    stride3d(f, g, { ...g.pose, ...mix(g.pose, arms, ease(loading * 3)) });
  } else {
    stride3d(f, g);
    // nobody stands still without looking for the ball
    if (g.go < 0.5 && k.men[k.owner] !== m) watch(f, k.ball);
  }
  return m.armed ? "armed" : loading ? "load" : "run";
}

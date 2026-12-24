/* Everything a footballer does, posed by hand from what the rules say he is doing: kicks, tackles, saves, jumps, dashes
   and goal celebrations. His running is run3d.ts. */
import * as THREE from "three";
import { LX, type Act, type Kick, type Man } from "../engine/kick";
import { hash } from "../engine/rng";
import type { Footballer, Pose } from "./body3d";
import { air, angle, at, clamp, ease, gait, mix, rests, rig, stride3d, track, turn, V, type Gait } from "./run3d";

const G = 14; // the match's own gravity
const LIMBS = ["spine", "armL", "foreL", "armR", "foreR", "thighL", "shinL", "thighR", "shinR"] as const;
/** Nine limb directions in that order: x to his left, y up, z forwards. */
const P = (s: string): Pose =>
  Object.fromEntries(s.split(",").map((d, i) => [LIMBS[i], V(...d.trim().split(" ").map(Number))]));
/** Seconds, pose, and how far the whole body is tipped: forwards is plus. */
type Frame = [number, Pose, number];
function play(t: number, frames: Frame[]): [Pose, number] {
  const i = frames.findIndex((f) => f[0] > t);
  if (i === 0) return [frames[0][1], frames[0][2]];
  if (i < 0) return [frames.at(-1)![1], frames.at(-1)![2]];
  const [a, b] = [frames[i - 1], frames[i]],
    k = ease((t - a[0]) / (b[0] - a[0]));
  return [mix(a[1], b[1], k), a[2] + (b[2] - a[2]) * k];
}

const place = (f: Footballer, m: Man, dir: number, pitch = 0) => {
  f.root.rotation.set(pitch, Math.PI / 2 - dir, 0);
  f.root.position.set(m.x, 1 + (air(m).y ?? 0), m.z);
};
/** Lowest part on the grass, or as far above it as he has jumped. */
function stand(f: Footballer, m: Man, p: Pose, hands?: THREE.Vector3) {
  f.pose(p, hands);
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
  SWING,
  ACROSS,
  KNEES,
  TUCK,
  LEGS,
  POKE,
  STEP,
  UP,
  BACK,
  THROUGH,
  STRIKE,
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
0.1 1 -0.15, 0.95 0.1 0.35, 0.8 0.3 0.4, -0.8 -0.3 -0.6, -0.6 -0.2 -0.5, 0.12 -1 0.25, 0.02 -1 -0.1, -0.12 -0.9 -0.7, -0.05 -0.35 -1
0.05 1 0.3, 0.7 -0.2 -0.7, 0.5 -0.1 -0.7, -0.8 0 0.7, -0.4 0.3 0.8, 0.1 -1 -0.15, 0.02 -1 -0.4, 0.1 -0.35 1, 0.12 -0.15 1
0.15 1 0.1, 0.95 0 0.1, 0.8 0.1 0.2, -0.9 -0.1 -0.2, -0.7 0 -0.1, 0.1 -1 0.1, 0.02 -1 -0.25, -0.05 -1 0.45, -0.02 -1 0.55
0 1 0.35, 0.9 -0.3 -0.5, 0.6 -0.5 -0.4, -0.9 0.2 0.1, -0.6 0.4 0.2, 0.25 -0.7 0.75, 0 -0.9 -0.6, -0.08 -1 0.25, 0 -1 0.1
0 1 0.12, 0.35 0.3 0.8, 0.1 0.8 0.6, -0.35 0.3 0.8, -0.1 0.8 0.6, 0.12 -0.35 1, 0.03 -1 -0.4, -0.1 -1 -0.25, -0.03 -1 -0.35
0 1 -0.12, 0.85 0.55 0.15, 0.5 0.9 0.2, -0.85 0.55 0.15, -0.5 0.9 0.2, 0.18 -0.75 0.6, 0.05 -0.55 -1, -0.15 -1 0.15, -0.05 -0.4 -1
0 1 0.15, 0.9 0.05 0.2, 0.7 0.1 0.5, -0.9 0.05 0.2, -0.7 0.1 0.5, 0.18 -1 0.3, 0.05 -1 0, -0.18 -1 0.2, -0.05 -1 -0.1`
  .split("\n")
  .map(P);
/** A first-time hit, `t` seconds either side of touching the ball: `y` is its height, `run` what he comes from and goes to. */
function hitFrames(act: Act, y: number, run: Pose): Frame[] {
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
      [-0.12, LEAP, 0.35],
      [0, NOD, 1],
      [0.38, FALL, 1.5],
      [0.58, BELLY, 1.5],
      [0.8, SQUAT, 0.35],
      [1, run, 0],
    ];
  const e = rise(0.3, 0.92, 1.5),
    out = Math.sqrt(1 - e * e),
    leg = V(-0.78 * out, e, 0.62 * out),
    lift = Math.max(0, y - 1.2), // off the ground, the other knee bends
    under = { thighL: V(0.05, -1, 0.1 + lift), shinL: V(0, -1, -0.15 - lift * 2) };
  return [
    [-0.28, run, 0],
    [-0.1, COCK, 0],
    [0, { ...SWING, ...under, thighR: leg, shinR: leg }, 0],
    [0.16, ACROSS, 0],
    [0.45, run, 0],
  ];
}
const LASTS: Partial<Record<Act, number>> = { bicycle: 1.05, header: 1, volley: 0.45 };
/** Which way he looks as he makes contact. */
const faces = (act: Act, m: Man, ball: THREE.Vector3, shot: number) =>
  act === "bicycle" ? shot + Math.PI : act === "header" ? shot : Math.atan2(ball.z - m.z, ball.x - m.x) - 0.9;
/** Where his pelvis is with the boot, or the forehead, on the ball. */
function touches(f: Footballer, m: Man, act: Act, ball: THREE.Vector3, dir: number, run: Pose) {
  const [p, pitch] = play(0, hitFrames(act, ball.y, run));
  place(f, m, dir, pitch);
  f.pose(p);
  const s = f.root.scale.y,
    part =
      act === "header"
        ? at(f, "spine005").add(V(0, 0.14 * s, 0.24 * s).applyQuaternion(f.root.quaternion))
        : at(f, "toeR").addScaledVector(p.shinR!.clone().normalize().applyQuaternion(f.root.quaternion), 0.1 * s);
  return ball.clone().sub(part).add(f.root.position);
}
/** A ball he is about to meet: when, where, and how the rules will have him hit it. Runs the next moments ahead,
    him easing up under the drop and turning to face it, so the wind-up suits the hit. */
export function soon(m: Man, k: Kick) {
  const b = k.ball;
  if (!m.armed || m.stun || k.owner >= 0 || k.phase !== "play") return;
  const land = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * G * (b.y - 1.15)))) / G,
    top = Math.max(5, Math.hypot(m.vx, m.vz)),
    at = V(m.x, 0, m.z),
    v = V(m.vx, 0, m.vz),
    // left alone he lets it drop, as in the rules
    marked = k.men.some((o) => o.side !== m.side && Math.hypot(o.x - m.x, o.z - m.z) < 2.5),
    dt = 0.02;
  let dir = m.dir;
  for (let t = 0; t <= 0.28; t += dt) {
    const p = V(b.x + b.vx * t, b.y + b.vy * t - (G / 2) * t * t, b.z + b.vz * t);
    const up = Math.max(0, m.y + m.vy * t - (G / 2) * t * t);
    if (
      p.y > 0.4 &&
      p.y < 1.95 + up &&
      (p.y < 1.5 || up > 0.15 || marked) &&
      b.vy - G * t < 2 &&
      Math.hypot(p.x - at.x, p.z - at.z) < 1.15
    ) {
      const away = Math.cos(dir) * (m.side ? -1 : 1) < -0.1,
        act: Act = p.y > 1.5 || up > 0.15 ? "header" : p.y > 0.75 && away ? "bicycle" : "volley";
      return { t, p, act };
    }
    const to = V(b.x + b.vx * land - at.x, 0, b.z + b.vz * land - at.z),
      d = to.length();
    v.lerp(to.multiplyScalar(d < 0.3 ? 0 : (top * Math.min(1, d / 1.5)) / d), 1 - Math.exp(-9 * dt));
    at.addScaledVector(v, dt);
    const face = v.length() > 0.6 ? Math.atan2(v.z, v.x) : Math.atan2(p.z - at.z, p.x - at.x);
    dir = angle(dir, face, 1 - Math.exp(-13 * dt));
  }
}
interface Hit {
  act: Act;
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
  if (m.act && (!h || m.kick > h.kick)) {
    // the ball has already left: wind it back to where he met it
    const since = (m.act === "bicycle" ? 0.7 : 0.4) - m.kick,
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
    last = LASTS[h.act] ?? 0.7;
  if (k.phase === "ready" || t > last) {
    if (!m.act) hits.delete(m);
    return false;
  }
  const [p, pitch] = play(t, hitFrames(h.act, h.y, run)),
    home = ease(t / 0.4),
    turn = h.act === "volley" ? ease(t / 0.3) : ease((t - last + 0.35) / 0.35);
  place(f, m, angle(h.dir, m.dir, turn), pitch);
  f.root.position.x += (h.from.x - m.x) * (1 - home);
  f.root.position.z += (h.from.z - m.z) * (1 - home);
  f.pose(p);
  f.root.position.y = Math.max(rests(f) + (air(m).y ?? 0), h.from.y - (G / 2) * t * t);
  return true;
}
function windUp(f: Footballer, m: Man, k: Kick, run: Pose) {
  const s = soon(m, k);
  if (!s) return false;
  const goal = Math.atan2(-m.z, (m.side ? -LX : LX) - m.x),
    dir = faces(s.act, m, s.p, goal),
    to = touches(f, m, s.act, s.p, dir, run),
    u = 1 - s.t / 0.28,
    [p, pitch] = play(-s.t, hitFrames(s.act, s.p.y, run));
  place(f, m, angle(m.dir, dir, ease(u)), pitch);
  f.root.position.x += (to.x - m.x) * u;
  f.root.position.z += (to.z - m.z) * u;
  f.pose(p);
  const floor = rests(f) + (air(m).y ?? 0);
  f.root.position.y = Math.max(floor, floor + (to.y - floor) * Math.sin((u * Math.PI) / 2));
  watch(f, s.p);
  return true;
}

/** He has just gone past somebody: the rules stun the beaten man for 0.6 as the 0.28 dash starts. */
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
        [0, { ...SQUAT, armL: V(0.4, -0.6, -0.7), armR: V(-0.4, -0.6, -0.7) }, 0],
        [0.13, TAKEOFF, 0],
        [0.5, HANG, 0],
        [0.85, DROP, 0],
        [1, DROP, 0],
      ]);
    f.pose(p);
    // measured from legs at full stretch, so tucking them does not drop him
    f.root.position.y = Math.max(rests(f), y + 0.98 * f.root.scale.y - 0.25 * (1 - ease(u / 0.13)));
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
    late = mine && h ? Math.max(0, k.t - (time - h.start - (LASTS[h.act] ?? 0.7))) : 0, // he had to get up first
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

/** Poses every man, every frame. */
export function move(f: Footballer, m: Man, k: Kick, time: number): boolean {
  const goal = k.phase === "goal",
    over = k.phase === "over",
    foe = m.side ? 0 : 1,
    has = k.men[k.owner] === m,
    won = goal ? k.men[k.scorer]?.side === m.side : over && k.score[m.side] > k.score[foe],
    // the rules stop these clocks at a goal, and everything at the whistle
    left = (v: number) => (over ? 0 : goal ? v - k.t : v),
    l = track(f, m, time, has && m.role > 0),
    g = gait(f, m, over ? { ...l, v: 0, push: 0, bend: 0 } : l, time),
    run = g.pose;
  if (!m.role && m.dive && !won) dive(f, m, run);
  else if (hitting(f, m, k, time, run)) return true;
  else if (left(m.slide) > 0) {
    place(f, m, m.dir, -1.05);
    stand(f, m, SLIDE);
  } else if (left(m.kick) > 0 && !m.act) kick(f, m, left(m.kick), has || Math.abs(m.stun - m.kick - 0.15) < 0.01, run);
  else if (won) celebrate(f, m, k, time, g);
  else if ((k.powers[foe].freeze ?? 0) > 0) {
    // caught in mid-stride
    const mid = gait(f, m, { phase: 0.3 + m.role * 0.5, v: 5, push: 0, bend: 0, ball: 0 }, 0).pose;
    place(f, m, m.dir);
    f.root.position.x += Math.sin(time * 70 + m.role) * 0.008;
    stand(f, m, { ...mid, ...P("0 1 0.3, 0.8 -0.5 0.35, 0.5 0.2 0.8, -0.8 -0.5 -0.2, -0.6 0.3 0.5") });
  } else if (!over && time - l.slid < 0.5) {
    // up off the floor
    const [p, pitch] = play(time - l.slid, [
      [0, SLIDE, -1.05],
      [0.28, SQUAT, -0.15],
      [0.5, run, 0],
    ]);
    place(f, m, m.dir, pitch);
    stand(f, m, p);
  } else if (left(m.stun) > 0.05) {
    const w = Math.min(1, m.stun * 2);
    place(f, m, m.dir);
    stand(f, m, {
      ...run,
      ...P(`${Math.sin(time * 14) * 0.2 * w} 1 ${0.75 * w}, 1 0.1 0.4, 0.8 0.3 0.4, -1 -0.1 0.4, -0.8 0.2 0.4`),
    });
  } else if (jump(f, m, k, time, run)) return true;
  else if (!m.role) keeper(f, m, k, g, has);
  else upfield(f, m, k, time, g);
  return true;
}
/** Boot through the ball, or a foot poked in at somebody else's. The ball has gone by the first frame, so the hit comes first. */
function kick(f: Footballer, m: Man, left: number, poke: boolean, run: Pose) {
  const t = 0.3 - left,
    p = poke
      ? mix(run, POKE, ease(Math.min((0.25 - left) / 0.07, left / 0.12)))
      : play(t, [
          [0, BACK, 0],
          [0.05, STRIKE, 0],
          [0.15, THROUGH, 0],
          [0.3, run, 0],
        ])[0];
  place(f, m, m.dir);
  stand(f, m, p);
}
function keeper(f: Footballer, m: Man, k: Kick, g: Gait, has: boolean) {
  place(f, m, m.dir);
  // he hugs a ball he has caught
  if (has) return stride3d(f, g, g.pose, V(m.x + Math.cos(m.dir) * 0.32, 1.05, m.z + Math.sin(m.dir) * 0.32));
  const ready = { ...g.pose, ...P("0 1 0.34, 0.65 -0.6 0.35, 0.3 0.2 0.9, -0.65 -0.6 0.35, -0.3 0.2 0.9") };
  if (g.go > 0.3) return stride3d(f, g, ready);
  stand(f, m, {
    ...ready,
    thighL: V(0.35, -1, 0.42),
    shinL: V(0.08, -1, -0.3),
    thighR: V(-0.35, -1, 0.42),
    shinR: V(-0.08, -1, -0.3),
  });
  watch(f, k.ball);
}
function upfield(f: Footballer, m: Man, k: Kick, time: number, g: Gait) {
  const since = m.burst > 0 ? 0.28 - m.burst : 1.6 - m.cool,
    loading = k.men[k.owner] === m ? k.charge[m.side] : 0;
  if (since >= 0 && since < 0.45) return dash(f, m, k, g, since);
  if (windUp(f, m, k, g.pose)) return;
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
}

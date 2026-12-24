/* The showpieces: bicycle kicks, volleys, headers, dashes and goal celebrations, posed by hand from what the rules
   say a man is doing. Everything plainer stays in kick3d.ts. */
import * as THREE from "three";
import { LX, type Act, type Kick, type Man } from "../engine/kick";
import { hash } from "../engine/rng";
import type { Footballer, Pose } from "./body3d";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const ease = (k: number) => THREE.MathUtils.smoothstep(k, 0, 1);
const angle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const G = 14; // the match's own gravity
const LIMBS = ["spine", "armL", "foreL", "armR", "foreR", "thighL", "shinL", "thighR", "shinR"] as const;
/** Nine limb directions in that order: x to his left, y up, z forwards. */
const P = (s: string): Pose =>
  Object.fromEntries(s.split(",").map((d, i) => [LIMBS[i], V(...d.trim().split(" ").map(Number))]));
function mix(a: Pose, b: Pose, k: number): Pose {
  const out: Pose = {};
  for (const j of Object.keys(b) as (keyof Pose)[])
    out[j] = a[j]!.clone().normalize().lerp(b[j]!.clone().normalize(), k);
  return out;
}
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

/** Arms, legs and lean for running or standing. */
export function gait(m: Man, time: number): Pose {
  const v = Math.hypot(m.vx, m.vz),
    a = Math.min(1, v / 5.5),
    p = m.run * 2.35,
    leg = (q: number) => {
      const swing = Math.sin(q) * (0.25 + a * 0.85) * Math.min(1, a * 3),
        bend = Math.max(0, Math.cos(q)) * a * 1.5 + 0.12;
      return [swing, bend];
    },
    [r, rb] = leg(p),
    [l, lb] = leg(p + Math.PI),
    idle = Math.sin(time * 2.4 + m.role) * 0.04 * (1 - a);
  return {
    spine: V(0, 1, 0.1 + a * 0.26 + idle),
    thighR: V(-0.1, -1, r + 0.08),
    shinR: V(-0.02, -1, r - rb),
    thighL: V(0.1, -1, l + 0.08),
    shinL: V(0.02, -1, l - lb),
    armR: V(-0.42, -0.9, l * 0.85),
    foreR: V(0.05, -0.75 + a * 0.75, 0.35 + a * 0.6 + l * 0.3),
    armL: V(0.42, -0.9, r * 0.85),
    foreL: V(-0.05, -0.75 + a * 0.75, 0.35 + a * 0.6 + r * 0.3),
  };
}

// what is under the skin at each joint, so nothing sinks into the grass
const FLESH: Record<string, number> = {
  footL: 0.1,
  footR: 0.1,
  toeL: 0.05,
  toeR: 0.05,
  shinL: 0.07,
  shinR: 0.07,
  handL: 0.16,
  handR: 0.16,
  forearmL: 0.06,
  forearmR: 0.06,
  spine: 0.15,
  spine003: 0.17,
  spine005: 0.17,
};
const joints = new WeakMap<Footballer, Record<string, THREE.Object3D>>();
function bones(f: Footballer) {
  let b = joints.get(f);
  if (!b) {
    b = {};
    for (const n of Object.keys(FLESH)) b[n] = f.root.getObjectByName(n)!;
    joints.set(f, b);
  }
  return b;
}
const at = (f: Footballer, bone: string) => bones(f)[bone].getWorldPosition(V());
/** How high the pelvis sits when the lowest part of this pose just touches the grass. */
const rests = (f: Footballer) =>
  f.root.position.y - Math.min(...Object.entries(FLESH).map(([n, r]) => at(f, n).y - r * f.root.scale.y));
function stand(f: Footballer, p: Pose) {
  f.pose(p);
  f.root.position.y = rests(f);
}
const place = (f: Footballer, m: Man, dir: number, pitch = 0) => {
  f.root.rotation.set(pitch, Math.PI / 2 - dir, 0);
  f.root.position.set(m.x, 1, m.z);
};
/** Turn his head to a point, as far as a neck goes. */
function watch(f: Footballer, to: THREE.Vector3) {
  f.root.updateWorldMatrix(true, true);
  const h = bones(f).spine005,
    ahead = V(0, 0, 1).applyQuaternion(f.root.quaternion),
    d = to.clone().sub(at(f, "spine005")).normalize(),
    turn = new THREE.Quaternion().setFromUnitVectors(ahead, d),
    q = new THREE.Quaternion().rotateTowards(turn, 1.05),
    world = h.getWorldQuaternion(new THREE.Quaternion());
  h.quaternion.copy(h.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q.multiply(world)));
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
0 1 0.05, 0.55 0.9 0.1, 0.15 1 0.1, -0.55 0.9 0.1, -0.15 1 0.1`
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
const LASTS = { bicycle: 1.05, header: 1, volley: 0.45 };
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
    dt = 0.02;
  let dir = m.dir;
  for (let t = 0; t <= 0.28; t += dt) {
    const p = V(b.x + b.vx * t, b.y + b.vy * t - (G / 2) * t * t, b.z + b.vz * t);
    if (p.y > 0.4 && p.y < 2.4 && b.vy - G * t < 2 && Math.hypot(p.x - at.x, p.z - at.z) < 1.15) {
      const away = Math.cos(dir) * (m.side ? -1 : 1) < 0.35,
        act: Act = p.y > 1.8 ? "header" : p.y > 0.75 && away ? "bicycle" : "volley";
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
function hitting(f: Footballer, m: Man, k: Kick, time: number) {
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
      from: touches(f, m, m.act, ball, dir, gait(m, time)),
    };
    hits.set(m, h);
  }
  if (!h) return false;
  h.kick = m.kick;
  const t = time - h.start,
    last = LASTS[h.act];
  if (k.phase === "ready" || t > last) {
    if (!m.act) hits.delete(m);
    return false;
  }
  const [p, pitch] = play(t, hitFrames(h.act, h.y, gait(m, time))),
    home = ease(t / 0.4),
    turn = h.act === "volley" ? ease(t / 0.3) : ease((t - last + 0.35) / 0.35);
  place(f, m, angle(h.dir, m.dir, turn), pitch);
  f.root.position.x += (h.from.x - m.x) * (1 - home);
  f.root.position.z += (h.from.z - m.z) * (1 - home);
  f.pose(p);
  f.root.position.y = Math.max(rests(f), h.from.y - (G / 2) * t * t);
  return true;
}
function windUp(f: Footballer, m: Man, k: Kick, time: number) {
  const s = soon(m, k);
  if (!s) return false;
  const run = gait(m, time),
    goal = Math.atan2(-m.z, (m.side ? -LX : LX) - m.x),
    dir = faces(s.act, m, s.p, goal),
    to = touches(f, m, s.act, s.p, dir, run),
    u = 1 - s.t / 0.28,
    [p, pitch] = play(-s.t, hitFrames(s.act, s.p.y, run));
  place(f, m, angle(m.dir, dir, ease(u)), pitch);
  f.root.position.x += (to.x - m.x) * u;
  f.root.position.z += (to.z - m.z) * u;
  f.pose(p);
  const floor = rests(f);
  f.root.position.y = Math.max(floor, floor + (to.y - floor) * Math.sin((u * Math.PI) / 2));
  watch(f, s.p);
  return true;
}

/** He has just gone past somebody: the rules stun the beaten man for 0.6 as the 0.28 dash starts. */
const beat = (m: Man, k: Kick, since: number) =>
  k.men.some(
    (o) => o.side !== m.side && Math.abs(o.stun - (0.6 - since)) < 0.04 && Math.hypot(o.x - m.x, o.z - m.z) < 6,
  );
function dash(f: Footballer, m: Man, k: Kick, time: number, since: number) {
  const w = Math.min(1, since / 0.06, (0.45 - since) / 0.17),
    run = gait(m, time),
    low = P("0 1 0.95, 0.55 -0.6 -0.8, 0.3 -0.4 -0.9, -0.55 -0.6 -0.8, -0.3 -0.4 -0.9"),
    p = mix(run, { ...run, ...low }, w),
    // past a man: a foot round the ball one way, and gone the other
    step: Frame[] = [
      [0, { ...p, spine: V(0.35, 1, 0.3), thighR: V(0.35, -0.8, 0.9), shinR: V(0.1, -1, 0) }, 0],
      [0.1, { ...STEP, thighL: p.thighL, shinL: p.shinL }, 0],
      [0.22, { ...p, spine: V(0.5, 1, 0.6), armL: V(0.9, -0.3, 0.1), armR: V(-1, 0.2, 0.1) }, 0],
      [0.4, p, 0],
    ];
  place(f, m, m.dir);
  stand(f, beat(m, k, since) ? play(since, step)[0] : p);
}

const DANCES = ["knees", "wide", "flip", "robot", "cradle"] as const;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function celebrate(f: Footballer, m: Man, k: Kick, time: number) {
  const over = k.phase === "over",
    man = over ? { ...m, vx: 0, vz: 0 } : m, // nobody moves after the whistle, whatever his speed says
    star = k.men[k.scorer],
    mine = m === star && !over,
    h = hits.get(m),
    late = mine && h ? Math.max(0, k.t - (time - h.start - LASTS[h.act])) : 0, // he had to get up first
    t = k.t - late,
    halt = 1 - ease(Math.hypot(man.vx, man.vz) / 2.5),
    pick = DANCES[hash(star?.card.id ?? "") % DANCES.length],
    dance = pick === "flip" && (late > 0.6 || calm()) ? "wide" : pick,
    run = gait(man, time),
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
  stand(f, p);
  f.root.position.y += hop;
}

/** Poses a man doing something special; false leaves him to the plain run, kick, slide and dive. */
export function move(f: Footballer, m: Man, k: Kick, time: number): boolean {
  const goal = k.phase === "goal",
    foe = m.side ? 0 : 1,
    won = goal ? k.men[k.scorer]?.side === m.side : k.phase === "over" && k.score[m.side] > k.score[foe];
  if (hitting(f, m, k, time)) return true;
  if (won) {
    // the rules stop his clocks at a goal; let him finish
    if (goal && !m.act && Math.max(m.kick, m.slide) > k.t) return false;
    celebrate(f, m, k, time);
    return true;
  }
  if (goal || k.phase === "over" || (!m.role && m.dive)) return false;
  const run = gait(m, time);
  if ((k.powers[foe].freeze ?? 0) > 0) {
    // caught in mid-stride
    place(f, m, m.dir);
    f.root.position.x += Math.sin(time * 70 + m.role) * 0.008;
    const stiff = P("0 1 0.3, 0.8 -0.5 0.35, 0.5 0.2 0.8, -0.8 -0.5 -0.2, -0.6 0.3 0.5");
    stand(f, { ...gait({ ...m, vx: 5, vz: 0 }, 0), ...stiff });
    return true;
  }
  if (m.slide > 0) return false;
  if (m.kick > 0) {
    // only a poke leaves him with the ball at his feet, or flat-footed for 0.15 longer than the swing
    if (k.men[k.owner] !== m && Math.abs(m.stun - m.kick - 0.15) > 0.01) return false;
    place(f, m, m.dir);
    stand(f, mix(run, POKE, ease(Math.min((0.25 - m.kick) / 0.07, m.kick / 0.12))));
    return true;
  }
  if (m.stun > 0.05 || !m.role) return false;
  const since = m.burst > 0 ? 0.28 - m.burst : 1.6 - m.cool;
  if (since >= 0 && since < 0.45) {
    dash(f, m, k, time, since);
    return true;
  }
  if (windUp(f, m, k, time)) return true;
  if (!m.armed) return false;
  const s = Math.sin(time * 6) * 0.08;
  place(f, m, m.dir);
  stand(f, {
    ...run,
    ...P(`${s} 1 -0.04, 0.95 ${s - 0.25} 0.2, 0.75 0.25 0.5, -0.95 ${-s - 0.25} 0.2, -0.75 0.25 0.5`),
  });
  watch(f, V(k.ball.x, k.ball.y, k.ball.z));
  return true;
}

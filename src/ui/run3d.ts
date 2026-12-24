/* How a footballer stands, jogs, runs and sprints. A boot on the grass is worked back to the hip, so it stays where it
   landed while he travels over it; between steps both feet are off the ground. */
import * as THREE from "three";
import type { Man } from "../engine/kick";
import type { Footballer, Pose } from "./body3d";

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = THREE.MathUtils.clamp;
export const ease = (k: number) => THREE.MathUtils.smoothstep(k, 0, 1);
/** From one heading towards another, the short way round. */
export const angle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const Q = () => new THREE.Quaternion();
const Y = V(0, 1);
/** Limbs swing round their joints at an even speed; a straight line between two far-off directions would whip past the middle. */
export function mix(a: Pose, b: Pose, k: number): Pose {
  const out: Pose = {};
  for (const j of Object.keys(b) as (keyof Pose)[]) {
    const from = a[j]!.clone().normalize(),
      to = b[j]!.clone().normalize(),
      far = Math.acos(clamp(from.dot(to), -1, 1));
    out[j] =
      far < 0.5 || far > 3.1
        ? from.lerp(to, k)
        : from.multiplyScalar(Math.sin((1 - k) * far)).addScaledVector(to, Math.sin(k * far));
  }
  return out;
}

// what is under the skin at each joint, so nothing sinks into the grass
const FLESH: Record<string, number> = {
  footL: 0.1,
  footR: 0.1,
  toeL: 0.03,
  toeR: 0.03,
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
const JOINTS = ["upper_arm", "forearm", "thigh", "shin", "foot"].flatMap((n) => [`${n}L`, `${n}R`]);
interface Rig {
  b: Record<string, THREE.Object3D>;
  /** what can touch the grass, and how thick it is there */
  skin: [THREE.Object3D, number][];
  /** every joint a pose can bend */
  joints: THREE.Object3D[];
  /** pelvis to hip, thigh, shin, ankle to toe: in his own size, so a tall man strides longer */
  hip: number;
  thigh: number;
  shin: number;
  foot: number;
}
const rigs = new WeakMap<Footballer, Rig>();
export function rig(f: Footballer) {
  let r = rigs.get(f);
  if (!r) {
    const b: Rig["b"] = {};
    for (const n of [...Object.keys(FLESH), "thighR", "spine004"]) b[n] = f.root.getObjectByName(n)!;
    f.root.updateWorldMatrix(true, true);
    const w = (n: string) => b[n].getWorldPosition(V()),
      s = f.root.scale.y;
    r = {
      b,
      skin: Object.entries(FLESH).map(([n, deep]) => [b[n], deep]),
      joints: ["spine001", "spine003", "spine004", "spine005", ...JOINTS].map((n) => f.root.getObjectByName(n)!),
      hip: (f.root.getWorldPosition(V()).y - w("thighR").y) / s,
      thigh: w("thighR").distanceTo(w("shinR")) / s,
      shin: w("shinR").distanceTo(w("footR")) / s,
      foot: w("footR").distanceTo(w("toeR")) / s,
    };
    rigs.set(f, r);
  }
  return r;
}
/** Matrices are current after every pose and turn, so read them as they are. */
export const at = (f: Footballer, bone: string) => V().setFromMatrixPosition(rig(f).b[bone].matrixWorld);
/** How high the pelvis sits when the lowest part of this pose just touches the grass. */
export function rests(f: Footballer) {
  let low = 1e9;
  for (const [o, deep] of rig(f).skin) low = Math.min(low, o.matrixWorld.elements[13] - deep * f.root.scale.y);
  return f.root.matrixWorld.elements[13] - low;
}
/** Turn one joint, in the world. */
export function turn(o: THREE.Object3D, q: THREE.Quaternion) {
  const up = o.parent!.getWorldQuaternion(Q());
  o.quaternion.premultiply(up).premultiply(q).premultiply(up.invert());
  o.updateWorldMatrix(false, true);
}

/** Point a boot along a line in his own space. */
export function boot(f: Footballer, j: "L" | "R", want: THREE.Vector3, body: THREE.Quaternion) {
  const now = at(f, `toe${j}`)
    .sub(at(f, `foot${j}`))
    .normalize();
  turn(rig(f).b[`foot${j}`], Q().setFromUnitVectors(now, want.normalize().applyQuaternion(body)));
}

/** What his legs have been doing: the engine only knows where he is now. */
interface Legs {
  time: number;
  run: number;
  /** strides taken; the right boot lands on each whole one */
  phase: number;
  v: number;
  dir: number;
  /** smoothed: speeding up, turning, and how much he is minding a ball */
  push: number;
  bend: number;
  ball: number;
  /** a jump: speed off the ground, when it began and when it ended */
  y: number;
  off: number;
  up: number;
  down: number;
  /** when he was last on the floor from a slide */
  slid: number;
  /** a dash: what is left of it, and when it began */
  burst: number;
  dash: number;
}
const legs = new WeakMap<Man, Legs>();
/** Height and climb arrive with the jump; until then nobody leaves the ground. */
export const air = (m: Man) => m as Man & { y?: number; vy?: number };
export function track(f: Footballer, m: Man, time: number, ball: boolean) {
  const v = Math.hypot(m.vx, m.vz),
    { y = 0, vy = 0 } = air(m);
  let l = legs.get(m);
  if (!l) {
    l = {
      time,
      run: m.run,
      phase: m.role * 0.3,
      v,
      dir: m.dir,
      push: 0,
      bend: 0,
      ball: 0,
      y,
      off: 1,
      up: -9,
      down: -9,
      slid: -9,
      burst: 0,
      dash: -9,
    };
    legs.set(m, l);
  }
  const dt = time - l.time;
  if (dt <= 0) return l;
  const near = (rate: number) => 1 - Math.exp(-dt * rate),
    was = l.v;
  l.v += (v - l.v) * near(16);
  l.push += ((l.v - was) / dt - l.push) * near(14);
  l.bend += ((angle(0, m.dir - l.dir, 1) / dt) * v - l.bend) * near(9);
  l.ball += (+ball - l.ball) * near(8);
  l.phase += Math.max(0, m.run - l.run) / (stride(l).cycle * f.root.scale.y);
  if (y > 0 && l.y <= 0) {
    l.off = Math.max(1, vy);
    l.up = time;
  }
  if (y <= 0 && l.y > 0) l.down = time;
  if (m.slide > 0) l.slid = time;
  if (m.burst > l.burst) l.dash = time;
  Object.assign(l, { time, run: m.run, dir: m.dir, y, burst: m.burst });
  return l;
}

/** Metres a second, then: metres for two steps, share of it a boot is down, knee lift, heel kick, lean, arm swing, elbow, hang. */
const GEARS = [
  [0, 0.9, 0.46, 0.6, 1.1, 0.04, 0.2, 0.8, 0.01],
  [1.6, 1.4, 0.42, 0.75, 1.45, 0.1, 0.4, 1.2, 0.03],
  [3.5, 2.3, 0.35, 0.85, 1.6, 0.17, 0.65, 1.45, 0.05],
  [5.5, 3.1, 0.27, 1.12, 2.05, 0.27, 0.95, 1.6, 0.075],
  [8, 3.9, 0.22, 1.32, 2.25, 0.4, 1.15, 1.65, 0.09],
  [12, 4.8, 0.185, 1.4, 2.3, 0.62, 1.2, 1.65, 0.09],
];
function stride(l: Pick<Legs, "v" | "ball">) {
  const i = clamp(GEARS.findIndex((g) => g[0] > l.v) - 1, -2, 9),
    a = GEARS[i < 0 ? GEARS.length - 1 : i],
    b = GEARS[i < 0 ? GEARS.length - 1 : i + 1],
    k = a === b ? 0 : (l.v - a[0]) / (b[0] - a[0]),
    [, cycle, down, knee, heel, lean, swing, elbow, hang] = a.map((x, j) => x + (b[j] - x) * k);
  // shorter steps with the ball, to keep touching it
  return { cycle: cycle * (1 - l.ball * 0.14), down, knee, heel, lean, swing, elbow, hang };
}
/** A smooth line through [when, value] marks. */
function curve(t: number, marks: [number, number][]) {
  const i =
      clamp(marks.findIndex((m) => m[0] > t) - 1, 0, marks.length - 2) ||
      (t >= marks.at(-2)![0] ? marks.length - 2 : 0),
    slope = (j: number) => {
      const a = marks[Math.max(0, j - 1)],
        b = marks[Math.min(marks.length - 1, j + 1)];
      return (b[1] - a[1]) / (b[0] - a[0]);
    },
    [a, b] = [marks[i], marks[i + 1]],
    w = b[0] - a[0],
    k = (t - a[0]) / w,
    k2 = k * k,
    k3 = k2 * k;
  return (
    a[1] * (2 * k3 - 3 * k2 + 1) +
    b[1] * (3 * k2 - 2 * k3) +
    w * ((k3 - 2 * k2 + k) * slope(i) + (k3 - k2) * slope(i + 1))
  );
}
/** Hip to ankle by two bones: the two angles from straight down, forwards plus, knee in front. */
function bend(r: Rig, z: number, h: number) {
  const d = Math.min(Math.hypot(z, h), (r.thigh + r.shin) * 0.998),
    base = Math.atan2(z, h),
    corner = (a: number, b: number) => Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  return [base + corner(r.thigh, r.shin), base - corner(r.shin, r.thigh)];
}
const FLAT = 1.23, // the angle of a boot flat on the grass
  way = (x: number, a: number) => V(x, -Math.cos(a), Math.sin(a));

export interface Gait {
  pose: Pose;
  /** pelvis above the ground */
  y: number;
  boots: { L: number; R: number };
  /** hips turned one way, shoulders the other; body leaned into a bend; chin up against the lean */
  twist: number;
  roll: number;
  chin: number;
  /** 0 standing, 1 on the move */
  go: number;
}
type Moving = Pick<Legs, "phase" | "v" | "push" | "bend" | "ball">;
export function gait(f: Footballer, m: Man, l: Moving, time: number): Gait {
  const r = rig(f),
    g = stride(l),
    go = ease(l.v / 1.3),
    fast = clamp(l.v / 7, 0, 1),
    brake = clamp(-l.push / 22, 0, 1) * go,
    leg = r.thigh + r.shin,
    sweep = g.cycle * g.down,
    // the pelvis: as high as a straight leg allows at landing, sinking onto the leg, thrown up between steps
    low = Math.sqrt(leg * leg - (sweep * 0.4) ** 2) * 0.985 - brake * 0.09,
    step = (((l.phase * 2) % 1) + 1) % 1,
    share = Math.min(0.999, g.down * 2),
    high =
      step < share
        ? -(0.02 + fast * 0.035) * Math.sin((step / share) * Math.PI)
        : g.hang * 4 * ((step - share) / (1 - share)) * (1 - (step - share) / (1 - share)),
    hip = low + high, // hip above ankle
    ankle = 0.1,
    // a boot rolls onto its toe before it leaves
    planted = (k: number) => {
      const boot = FLAT - 0.85 * ease((k - 0.5) / 0.5),
        z = sweep * (0.42 - k) + brake * 0.14 + r.foot * (Math.sin(FLAT) - Math.sin(boot)),
        up = r.foot * (Math.cos(boot) - Math.cos(FLAT));
      return { z, up, boot };
    },
    one = (u: number) => {
      if (u < g.down) {
        const { z, up, boot } = planted(u / g.down);
        return [...bend(r, z, hip - up), boot];
      }
      const s = (u - g.down) / (1 - g.down),
        a = planted(1),
        b = planted(0),
        [t0, s0] = bend(r, a.z, low - a.up),
        [t1, s1] = bend(r, b.z, low),
        thigh = curve(s, [
          [0, t0],
          [0.22, t0 * 0.6],
          [0.46, g.knee * 0.55],
          [0.68, g.knee],
          [0.86, g.knee * 0.74],
          [1, t1],
        ]),
        fold = curve(s, [
          [0, t0 - s0],
          [0.12, (t0 - s0) * 1.1 + 0.1],
          [0.29, g.heel * 0.82],
          [0.47, g.heel],
          [0.68, g.heel * 0.62],
          [0.87, g.heel * 0.2],
          [1, t1 - s1],
        ]);
      return [thigh, thigh - Math.max(0.03, fold), thigh - fold + 1.45 + (FLAT - 1.45 - s1) * ease((s - 0.8) / 0.2)];
    },
    turnOf = (u: number) => ((u % 1) + 1) % 1,
    [tR, sR, bR] = one(turnOf(l.phase)),
    [tL, sL, bL] = one(turnOf(l.phase + 0.5)),
    beat = Math.cos((l.phase - 0.74) * Math.PI * 2), // right knee forward: 1; left: -1
    twist = beat * 0.17 * fast * go,
    // he may still be travelling the old way while his body comes round
    drift = clamp(Math.sin(Math.atan2(m.vz, m.vx) - m.dir), -0.8, 0.8) * ease((l.v - 0.4) / 0.6),
    side = 0.09 - fast * 0.12,
    limb = (x: number, a: number) => way(x, a).applyAxisAngle(Y, -drift - twist),
    arm = (s: number, k: number): [THREE.Vector3, THREE.Vector3] => {
      const a = g.swing * k - 0.12;
      return [
        way(s * (0.34 + brake * 0.6 + l.ball * 0.2), a),
        way(s * (-0.3 * Math.max(0, k) + 0.06 + brake * 0.5), a + g.elbow + k * 0.2),
      ];
    },
    [armL, foreL] = arm(1, beat),
    [armR, foreR] = arm(-1, -beat),
    lean = g.lean + clamp(l.push / 45, 0, 0.3) - brake * 0.55 + l.ball * 0.06,
    run: Pose = {
      spine: V(0, 1, lean),
      thighL: limb(side, tL),
      shinL: limb(side * 0.4, sL),
      thighR: limb(-side, tR),
      shinR: limb(-side * 0.4, sR),
      armL,
      foreL,
      armR,
      foreR,
    },
    breath = Math.sin(time * 2.1 + m.role * 1.9),
    soft = leg * 0.985 + breath * 0.004,
    [t, s] = bend(r, 0.02, soft),
    idle: Pose = {
      spine: V(Math.sin(time * 0.7 + m.role) * 0.03, 1, 0.07 + breath * 0.012),
      thighL: way(0.16, t + 0.06),
      shinL: way(0.06, s + 0.06),
      thighR: way(-0.16, t - 0.06),
      shinR: way(-0.06, s - 0.06),
      armL: way(0.36, -0.12),
      foreL: way(0.02, 0.55 + breath * 0.03),
      armR: way(-0.36, -0.12),
      foreR: way(-0.02, 0.55 - breath * 0.03),
    };
  return {
    pose: go < 1 ? mix(idle, run, go) : run,
    y: r.hip + ankle + soft + (hip - soft) * go,
    boots: { L: FLAT + (bL - FLAT) * go, R: FLAT + (bR - FLAT) * go },
    twist,
    roll: clamp(l.bend * 0.011, -0.36, 0.36) * go,
    chin: lean * 0.55 * go - l.ball * 0.3,
    go,
  };
}
/** Put him in the gait, or in a pose that keeps the gait's legs. */
export function stride3d(f: Footballer, g: Gait, p: Pose = g.pose, hands?: THREE.Vector3) {
  const s = f.root.scale.y,
    { b } = rig(f),
    base = f.root.rotation.y,
    side = V(1).applyAxisAngle(Y, base);
  // leaning in, the hips swing inside the line the boots run on
  f.root.position.addScaledVector(side, -Math.sin(g.roll) * g.y * s);
  f.root.position.y = f.root.position.y - 1 + g.y * s * Math.cos(g.roll);
  f.root.rotation.set(0, base + g.twist, g.roll);
  f.pose(p, hands);
  const q = f.root.getWorldQuaternion(Q());
  for (const j of ["L", "R"] as const) boot(f, j, way(j === "L" ? 0.12 : -0.12, g.boots[j]), q);
  if (!hands) turn(b.spine003, Q().setFromAxisAngle(Y, -g.twist * 2.4));
  turn(
    b.spine004,
    Q()
      .setFromAxisAngle(side, -g.chin)
      .multiply(Q().setFromAxisAngle(Y, hands ? 0 : g.twist * 1.4)),
  );
  const sunk = rests(f) - f.root.position.y;
  if (sunk > 0) f.root.position.y += sunk;
}

/* Who a footballer is: his head, hair and beard, modelled in code from a short list of features (data/looks.json), or read
   off his card photo when nobody has described him. Everything is one lump of clay so each man stays a single mesh. */
import * as THREE from "three";
import FACES from "../data/faces.json";
import LOOKS from "../data/looks.json";
import type { Card } from "../engine/catalog";
import { hash, mulberry32, slug } from "../engine/rng";
import { cutUrl } from "./CardView";

type Hair =
  | "bald"
  | "buzz"
  | "crop"
  | "fade"
  | "curlfade"
  | "side"
  | "quiff"
  | "spiky"
  | "slick"
  | "fringe"
  | "mohawk"
  | "afro"
  | "curls"
  | "ringlets"
  | "dreads"
  | "braids"
  | "long"
  | "bun"
  | "pony"
  | "helmet"
  | "swept"
  | "bandana";
type Beard = "none" | "stubble" | "short" | "full" | "goatee" | "chin" | "tache";
/** Every number is a nudge from the plain face: 0.2 is a lot. */
type Shape = Partial<
  Record<"wide" | "jaw" | "chin" | "nose" | "ears" | "brow" | "eyes", number> &
    // nostrils, how open and tilted the eyes are and how far apart, the bend of the brow, lips, mouth width, smile, creases
    Record<"broad" | "open" | "slant" | "apart" | "arch" | "lips" | "mouth" | "smile" | "lines", number>
>;
export interface Look {
  skin: string;
  hair: string;
  style?: Hair;
  vol?: number; // how much hair, 1 is usual
  recede?: number; // 0 to 1, the hairline going back
  beard?: Beard;
  facial?: string; // beard colour, when it is not the hair's
  tips?: string; // bleached ends
  band?: string;
  face?: Shape;
  grin?: boolean; // smiles with his teeth when nothing is going on
  cm?: number;
  build?: number;
  boots?: string;
  sleeves?: boolean;
  mitts?: string;
  tape?: string; // round his wrists
  iris?: string;
  specs?: string; // sports goggles
  socks?: string;
  low?: boolean; // socks rolled down
}

/** What each corner is painted with; the shader looks the colour up. */
export const PART = {
  skin: 0,
  shade: 1,
  hair: 2,
  fade: 3,
  beard: 4,
  band: 5,
  white: 6,
  ink: 7,
  mouth: 8,
  tips: 9,
  shirt: 10,
  trim: 11,
  shorts: 12,
  socks: 13,
  boots: 14,
  sole: 15,
  gloves: 16,
  iris: 17,
  glint: 18,
  accent: 19,
  tape: 20,
  armband: 21,
  print: 22,
} as const;
type Part = (typeof PART)[keyof typeof PART];
/** Mouths and brows for each mood are all in the mesh; the shader folds away the ones not in use. */
export const MOOD = { calm: 1, effort: 2, shout: 3, blink: 4 } as const;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep, degToRad } = THREE.MathUtils;
type Bone = [number, number?, number?]; // a joint, and how far towards another
interface Opt {
  part: Part | ((row: number) => Part);
  bone: Bone | ((row: number) => Bone);
  ink?: number; // outline weight
  mood?: number;
  sides?: number;
  from?: THREE.Vector3; // for an open patch: which side is the inside
}

/** Shapes pressed together into one skinned mesh. */
export class Clay {
  private pos: number[] = [];
  private nor: number[] = [];
  private meta: number[] = [];
  private ji: number[] = [];
  private jw: number[] = [];
  private ix: number[] = [];
  constructor(readonly q: number) {}
  /** Fewer sides on phones. */
  n = (full: number, least = 5) => Math.max(least, Math.round(full * this.q));
  /** A net of points, joined up; colours change cleanly between rows. */
  net(rows: number, cols: number, at: (r: number, c: number) => THREE.Vector3, o: Opt) {
    const pts = Array.from({ length: rows * cols }, (_, i) => at(Math.floor(i / cols), i % cols)),
      part = (r: number) => (typeof o.part === "function" ? o.part(r) : o.part),
      key = (p: THREE.Vector3) => `${Math.round(p.x * 4e4)},${Math.round(p.y * 4e4)},${Math.round(p.z * 4e4)}`,
      keys = pts.map(key),
      sums = new Map<string, THREE.Vector3>(keys.map((k) => [k, V()])),
      mid = o.from ?? pts.reduce((s, p) => s.add(p), V()).divideScalar(pts.length),
      tris: [number, number, number, number][] = [];
    let out = 0;
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < (o.from ? cols - 1 : cols); c++) {
        const a = r * cols + c,
          b = r * cols + ((c + 1) % cols);
        for (const [i, j, k] of [
          [a, b, a + cols],
          [b, b + cols, a + cols],
        ]) {
          const n = pts[j].clone().sub(pts[i]).cross(pts[k].clone().sub(pts[i]));
          if (n.lengthSq() < 1e-16) continue;
          out += n.dot(pts[i].clone().sub(mid));
          for (const x of [i, j, k]) sums.get(keys[x])!.add(n);
          tris.push([i, j, k, r]);
        }
      }
    const s = Math.sign(out) || 1,
      seen = new Map<string, number>();
    const put = (i: number, r: number) => {
      const p = part(r),
        id = `${i}/${p}`,
        old = seen.get(id);
      if (old !== undefined) return old;
      const n = sums.get(keys[i])!.clone().normalize().multiplyScalar(s),
        [a, b = a, t = 0] = typeof o.bone === "function" ? o.bone(Math.floor(i / cols)) : o.bone;
      this.pos.push(...pts[i]);
      this.nor.push(...n);
      this.meta.push(p, o.mood ?? 0, o.ink ?? 1);
      this.ji.push(a, b, 0, 0);
      this.jw.push(1 - t, t, 0, 0);
      seen.set(id, this.pos.length / 3 - 1);
      return this.pos.length / 3 - 1;
    };
    for (const [i, j, k, r] of tris) {
      const t = [put(i, r), put(j, r), put(k, r)];
      this.ix.push(...(s > 0 ? t : t.reverse()));
    }
  }
  /** A tube along a path: each ring is a centre, half-width and half-depth, `ahead` says which way depth points. */
  tube(rings: [number, number, number, number, number][], ahead: THREE.Vector3, o: Opt & { square?: number }) {
    const c = rings.map((r) => V(r[0], r[1], r[2])),
      sides = o.sides ?? this.n(12),
      e = 2 / (o.square ?? 2),
      frame = c.map((p, i) => {
        let j = i,
          k = i;
        // rings folded onto one another (hems) take the direction of the nearest real step
        while (j > 0 && c[j].distanceTo(p) < 1e-3) j--;
        while (k < c.length - 1 && c[k].distanceTo(p) < 1e-3) k++;
        const along = c[k].clone().sub(c[j]).normalize(),
          deep = ahead.clone().addScaledVector(along, -ahead.dot(along)).normalize();
        return [deep.clone().cross(along), deep];
      }),
      pow = (v: number) => Math.sign(v) * Math.abs(v) ** e;
    this.net(
      rings.length,
      sides,
      (r, k) => {
        const a = (k / sides) * Math.PI * 2;
        return c[r]
          .clone()
          .addScaledVector(frame[r][0], pow(Math.cos(a)) * rings[r][3])
          .addScaledVector(frame[r][1], pow(Math.sin(a)) * rings[r][4]);
      },
      o,
    );
  }
  blob(c: THREE.Vector3, r: THREE.Vector3, o: Opt, rows = 6) {
    const sides = o.sides ?? this.n(8);
    this.net(
      rows,
      sides,
      (i, k) => {
        const u = (i / (rows - 1)) * Math.PI,
          a = (k / sides) * Math.PI * 2;
        return V(Math.sin(u) * Math.cos(a) * r.x, Math.cos(u) * r.y, Math.sin(u) * Math.sin(a) * r.z).add(c);
      },
      o,
    );
  }
  done() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [
      ["position", this.pos, 3],
      ["normal", this.nor, 3],
      ["aMeta", this.meta, 3],
      ["skinWeight", this.jw, 4],
    ] as const)
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.ji, 4));
    g.setIndex(this.ix);
    return g;
  }
}

/** Where hair starts, by the angle round from the nose: over the brow, down the sideburn, over the ear, to the nape. */
type Line = [number, number][];
const FULL: Line = [
    [0, 0.54],
    [30, 0.56],
    [50, 0.42],
    [64, 0.12],
    [74, -0.14],
    [84, 0.16],
    [92, 0.26],
    [108, 0.12],
    [124, -0.36],
    [180, -0.52],
  ],
  TOP: Line = [
    [0, 0.53],
    [32, 0.55],
    [56, 0.57],
    [90, 0.62],
    [180, 0.42],
  ];
const along = (line: Line, a: number) => {
  const i = Math.max(
    1,
    line.findIndex((p) => p[0] >= a),
  );
  return lerp(line[i - 1][1], line[i][1], (a - line[i - 1][0]) / (line[i][0] - line[i - 1][0]));
};

/** Press a whole head on to the clay. `joint` is the head bone, `at` its middle, `H` half its height. */
export function sculpt(clay: Clay, look: Look, joint: number, at: THREE.Vector3, H: number, seed: string) {
  const f = {
      ...{ wide: 0, jaw: 0, chin: 0, nose: 0, ears: 0, brow: 0, eyes: 0 },
      ...{ broad: 0, open: 0, slant: 0, apart: 0, arch: 0, lips: 0, mouth: 0, smile: 0, lines: 0 },
      ...look.face,
    },
    rnd = mulberry32(hash(seed)),
    bone: Bone = [joint],
    style = look.style ?? "crop",
    vol = look.vol ?? 1,
    put = (p: THREE.Vector3) =>
      p
        .set(p.x * 1.13, p.y, p.z * 1.04)
        .multiplyScalar(H)
        .add(at);
  /** The bare head: a ball squeezed into skull, cheeks and jaw. */
  const skull = (x: number, y: number, z: number) => {
    const low = clamp(-y, 0, 1),
      front = Math.max(0, z);
    let px = x * 0.75 * (1 + f.wide),
      pz = z * 0.86;
    px *= 1 + 0.05 * Math.exp(-(((y + 0.12) / 0.2) ** 2)) - (0.24 - f.jaw * 1.3) * low ** 1.8;
    px *= (1.02 - low * low) ** -0.25; // cheeks carry on down to a square jaw
    if (z < 0) pz *= 1 - 0.4 * smoothstep(-y, 0.05, 0.9);
    pz += 0.2 * low ** 2 + front ** 3 * 0.05 * Math.exp(-(((y - 0.3) / 0.1) ** 2));
    pz -= front ** 3 * 0.05 * Math.exp(-(((y - 0.1) / 0.13) ** 2));
    return V(px, y < 0 ? y * (1.07 + f.chin) : y, pz);
  };
  /** The point on the front of the face at a given x and y. */
  const skinAt = (x: number, y: number, off = 0) => {
    let dx = x / 0.75,
      dy = y,
      p = V();
    for (let i = 0; i < 7; i++) {
      const l = Math.hypot(dx, dy);
      if (l > 0.98) {
        dx *= 0.98 / l;
        dy *= 0.98 / l;
      }
      p = skull(dx, dy, Math.sqrt(1 - dx * dx - dy * dy));
      dx += (x - p.x) / 0.75;
      dy += y - p.y;
    }
    p.z += off;
    return p;
  };
  const rows = clay.n(16),
    cols = clay.n(24);
  clay.net(
    rows,
    cols,
    (r, c) => {
      const u = (r / (rows - 1)) * Math.PI,
        a = (c / cols) * Math.PI * 2;
      return put(skull(Math.sin(u) * Math.sin(a), -Math.cos(u), Math.sin(u) * Math.cos(a)));
    },
    { part: PART.skin, bone },
  );

  /** A line drawn on the face, as a flattened tube: brows, lashes, lips, moustache. */
  const stroke = (n: number, path: (t: number) => [number, number, number], deep: number, o: Omit<Opt, "bone">) => {
    const rings = Array.from({ length: n + 2 }, (_, i) => {
      const [x, y, w] = path(clamp((i - 1) / (n - 1), 0, 1)),
        p = put(skinAt(x, y, 0.01)),
        end = i === 0 || i === n + 1 ? 0.02 : 1;
      return [p.x, p.y, p.z, w * H * end, deep * H * end] as [number, number, number, number, number];
    });
    clay.tube(rings, V(0, 0, 1), { ink: 0, sides: clay.n(6, 4), ...o, bone });
  };
  const disc = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    off: number,
    o: Omit<Opt, "bone">,
    low = 0.8,
    high = 1,
    tilt = 0,
  ) =>
    clay.net(
      3,
      clay.n(14, 9),
      (r, c) => {
        const k = [0, 0.7, 1][r],
          a = (c / clay.n(14, 9)) * Math.PI * 2,
          s = Math.sin(a);
        return put(
          skinAt(
            x + Math.cos(a) * rx * k,
            y + s * ry * k * (s < 0 ? low : high) + Math.cos(a) * rx * k * tilt,
            off + 0.03 * (1 - k * k),
          ),
        );
      },
      { ink: 0, ...o, bone, from: undefined },
    );

  const E = 1.1 + f.eyes,
    O = E * (1 + f.open);
  for (const s of [-1, 1]) {
    clay.blob(
      put(V(s * 0.77 * (1 + f.wide), 0.0, -0.06)),
      V(0.12 + f.ears * 0.15, 0.23 + f.ears * 0.12, 0.15).multiplyScalar(H),
      { part: PART.skin, bone, ink: 0.7 },
    );
    clay.blob(
      put(V(s * (0.82 + f.ears * 0.12) * (1 + f.wide), 0.02, -0.02)),
      V(0.05, 0.11, 0.07).multiplyScalar(H),
      { part: PART.shade, bone, ink: 0, sides: 5 },
      4,
    );
    const ex = s * (0.3 + f.apart),
      ey = 0.07;
    // a level upper lid and a round lower one: a man with something to prove, not a doll
    disc(ex, ey, 0.165 * E, 0.122 * O, 0.012, { part: PART.white }, 0.95, 0.56, s * f.slant);
    disc(ex - s * 0.016, ey - 0.006, 0.076 * E, 0.086 * E, 0.03, { part: PART.iris }, 1, 0.8);
    if (look.iris) disc(ex - s * 0.016, ey, 0.05 * E, 0.056 * E, 0.045, { part: PART.ink }, 1);
    disc(ex - s * 0.016 + 0.034, ey + 0.036, 0.028, 0.03, 0.055, { part: PART.white }, 1);
    // the upper lid: a dark line, heaviest in the middle
    stroke(
      6,
      (t) => [
        ex + s * lerp(-0.175, 0.18, t) * E,
        ey + (Math.sin(t * Math.PI) ** 0.7 * 0.068 + 0.008) * O + (t - 0.5) * 0.35 * f.slant,
        0.024 + 0.014 * Math.sin(t * Math.PI),
      ],
      0.06,
      { part: PART.ink },
    );
    disc(ex, ey - 0.01, 0.18 * E, 0.135 * E, 0.06, { part: PART.shade, mood: MOOD.blink });
    stroke(5, (t) => [ex + s * lerp(-0.17, 0.17, t), ey - 0.06 + (t - 0.5) ** 2 * 0.16, 0.026], 0.1, {
      part: PART.ink,
      mood: MOOD.blink,
    });
    const thick = 0.056 * (1 + f.brow * 1.6);
    for (const [mood, inY, midY, outY] of [
      [MOOD.calm, 0.215, 0.3, 0.255],
      [MOOD.effort, 0.155, 0.27, 0.31],
      [MOOD.shout, 0.34, 0.43, 0.31],
    ])
      stroke(
        6,
        (t) => [
          s * (lerp(0.1, 0.53, t) + f.apart),
          lerp(lerp(inY, midY + f.arch, clamp(t * 1.6, 0, 1)), outY + f.arch * 0.4, smoothstep(t, 0.55, 1)) +
            0.12 * f.open,
          thick * (1 - 0.6 * t * t),
        ],
        0.07,
        { part: PART.beard, mood },
      );
    if (look.specs) {
      const n = clay.n(16, 10);
      clay.net(
        4,
        n,
        (r, c) => {
          const a = (c / n) * Math.PI * 2,
            k = [0.86, 0.92, 1.22, 1.28][r];
          return put(skinAt(ex + Math.cos(a) * 0.24 * k, ey + 0.01 + Math.sin(a) * 0.19 * k, [0, 0.12, 0.12, 0][r]));
        },
        { part: PART.tape, bone, ink: 0.4 },
      );
    }
  }
  // nose: bridge, tip, and a dark underside that reads from the stands
  const nz = 1 + f.nose;
  clay.tube(
    (
      [
        [0.2, 0.035, 0.01],
        [0.1, 0.06, 0.06],
        [-0.05, 0.08, 0.15],
        [-0.17, 0.12, 0.235],
        [-0.25, 0.165, 0.25],
        [-0.31, 0.15, 0.16],
        [-0.34, 0.05, 0.03],
      ] as const
    ).map(([y, w, d]) => {
      const p = put(skinAt(0, y * (1 + f.nose * 0.3), -0.02));
      return [p.x, p.y, p.z, w * H * (1 + f.nose * 0.7 + (y < -0.1 ? f.broad : f.broad * 0.4)), d * H * nz];
    }),
    V(0, 0, 1),
    { part: (r) => (r > 3 ? PART.shade : PART.skin), bone, ink: 0.45, sides: clay.n(10, 6) },
  );
  // mouths
  const my = -0.56;
  if (look.grin) {
    disc(0, my + 0.04, 0.27, 0.18, 0.012, { part: PART.ink, mood: MOOD.calm }, 1, 0.3);
    disc(0, my + 0.035, 0.235, 0.12, 0.03, { part: PART.white, mood: MOOD.calm }, 1, 0.2);
  } else {
    // up at one corner, sure of himself; which one, and how far, is his own
    const way = rnd() < 0.5 ? -1 : 1,
      wide = 1 + f.mouth;
    stroke(
      7,
      (t) => [
        way * lerp(-0.2, 0.24, t) * wide,
        my + (t - 0.35 + f.smile * 0.1) ** 2 * (0.2 + f.smile * 0.3),
        0.028 - 0.01 * t,
      ],
      0.03,
      { part: PART.ink, mood: MOOD.calm },
    );
    stroke(
      5,
      (t) => [lerp(-0.12, 0.12, t) * wide, my - 0.085 - 0.05 * f.lips, 0.024 + 0.05 * f.lips],
      0.03 + 0.03 * f.lips,
      {
        part: PART.shade,
        mood: MOOD.calm,
      },
    );
    if (f.lips > 0.3)
      stroke(5, (t) => [lerp(-0.13, 0.13, t) * wide, my + 0.055 - (t - 0.5) ** 2 * 0.12, 0.03 * f.lips], 0.035, {
        part: PART.shade,
        mood: MOOD.calm,
      });
  }
  if (f.lines)
    for (const s of [-1, 1])
      stroke(4, (t) => [s * lerp(0.22, 0.34, t), lerp(-0.32, -0.52, t), 0.011], 0.012, { part: PART.shade });
  disc(0, my, 0.28, 0.135, 0.012, { part: PART.ink, mood: MOOD.effort }, 1);
  disc(0, my, 0.24, 0.095, 0.03, { part: PART.white, mood: MOOD.effort }, 1);
  stroke(5, (t) => [lerp(-0.23, 0.23, t), my, 0.012], 0.075, { part: PART.ink, mood: MOOD.effort });
  disc(0, my - 0.02, 0.28, 0.24, 0.012, { part: PART.ink, mood: MOOD.shout }, 1.15);
  disc(0, my - 0.15, 0.17, 0.11, 0.03, { part: PART.mouth, mood: MOOD.shout }, 1);
  disc(0, my + 0.13, 0.22, 0.09, 0.03, { part: PART.white, mood: MOOD.shout }, 1, 0.55);

  /** Hair as a second skin from its line up to the crown; the first row tucks under, so the edge is clean. */
  type Lift = (x: number, y: number, z: number, v: number) => [number, number, number];
  const shell = (line: Line, lift: Lift, part: Part, ink = 1, tall = 11) => {
    const R = clay.n(tall),
      C = clay.n(40, 26),
      back = look.recede ?? 0;
    clay.net(
      R,
      C,
      (r, c) => {
        const a = (c / C) * Math.PI * 2,
          deg = Math.abs(((((a * 180) / Math.PI + 180) % 360) + 360) % 360) - 180,
          round = Math.abs(deg),
          v = Math.max(0, r - 1) / (R - 2),
          start = Math.min(
            0.97,
            along(line, round) +
              back * (round < 62 ? 0.12 + 0.26 * (style === "bald" ? 1 : Math.exp(-(((round - 34) / 14) ** 2))) : 0),
          ),
          y = Math.sin(lerp(Math.asin(start), Math.PI / 2, v)),
          h = Math.sqrt(Math.max(0, 1 - y * y)),
          x = Math.sin(a) * h,
          z = Math.cos(a) * h,
          p = skull(x, y, z);
        if (!r) return put(p.multiplyScalar(0.93));
        const [ox, oy, oz] = lift(x, y, z, v);
        return put(p.add(V(ox, oy, oz)));
      },
      { part, bone, ink },
    );
  };
  const puff =
    (t: number, up = 0): Lift =>
    (x, y, z) => [x * t, y * (t + up), z * t];
  /** A tapering strand through some points. */
  const lock = (
    pts: THREE.Vector3[],
    w: number,
    part: Part | ((r: number) => Part) = PART.hair,
    tip = 0.15,
    out?: THREE.Vector3,
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts),
      n = clay.n(6, 4);
    clay.tube(
      Array.from({ length: n + 1 }, (_, i) => {
        const p = put(curve.getPoint(i / n)),
          k = w * H * lerp(1, tip, (i / n) ** 2.2) * (i === n ? 0.3 : 1);
        return [p.x, p.y, p.z, k, k * (out ? 0.45 : 0.8)] as [number, number, number, number, number];
      }),
      out ?? V(0.01, 0.02, 1),
      { part, bone, ink: 0.7, sides: clay.n(6, 4) },
    );
  };
  /** Balls of hair spread evenly over the head above a height that may differ front to back. */
  const curl = (n: number, r: number, out: number, floor: (z: number) => number) => {
    const N = Math.min(n, clay.n(n));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i + 0.5) / N / 0.72,
        a = i * 2.39996,
        h = Math.sqrt(Math.max(0, 1 - y * y)),
        z = Math.cos(a) * h;
      if (y < floor(z)) continue;
      const p = skull(Math.sin(a) * h, y, z).multiplyScalar(1 + out),
        k = r * (0.85 + rnd() * 0.35);
      clay.blob(
        put(p),
        V(k, k * 0.9, k).multiplyScalar(H),
        { part: look.tips && y > 0.45 ? PART.tips : PART.hair, bone, ink: 0.55, sides: clay.n(7, 5) },
        clay.q < 1 ? 4 : 5,
      );
    }
  };
  /** A corkscrew of hair hanging from the side of the head, `deg` round from the nose. */
  const ringlet = (deg: number, top: number, len: number, w: number) => {
    const a = degToRad(deg),
      n = clay.n(15, 9),
      turn = rnd() * 6;
    clay.tube(
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n,
          k = lerp(0.84, 1.04, smoothstep(t, 0, 0.3)),
          c = turn + t * len * 13,
          r = w * H * (i === n ? 0.2 : 1 - 0.45 * t ** 3),
          p = put(
            V(
              Math.sin(a) * 0.84 * k + Math.cos(c) * w * 0.6,
              top - len * t,
              Math.cos(a) * 0.96 * k + Math.sin(c) * w * 0.6,
            ),
          );
        return [p.x, p.y, p.z, r, r] as [number, number, number, number, number];
      }),
      V(0.01, 0.02, 1),
      { part: PART.hair, bone, ink: 0.7, sides: clay.n(6, 4) },
    );
  };
  const comb = (x: number) => Math.sin(x * 21) * 0.02;
  const slick = (t: number) =>
    shell(FULL, (x, y, z) => [x * (t + comb(z)), y * t + comb(x) * y, z * t - (z < 0 ? 0.04 : 0)], PART.hair);
  const sides = (t = 0.02) => shell(FULL, puff(t), PART.fade, 0.4);

  const build: Record<Hair, () => void> = {
    bald: () => {
      if (look.recede) shell(FULL, puff(0.03), PART.fade, 0);
    },
    buzz: () => shell(FULL, puff(0.03 * vol), PART.fade, 0.5),
    crop: () =>
      shell(
        FULL,
        (x, y, z) => {
          const t = (0.09 + Math.sin(x * 14 + z * 9) * 0.014) * vol;
          return [x * t * 0.8, y * t * 1.5, z * t + (z > 0 ? y * 0.05 : 0)];
        },
        PART.hair,
      ),
    fade: () => {
      sides();
      shell(TOP, (x, _y, z, v) => [x * 0.07, 0.03 + 0.11 * vol * smoothstep(v, 0, 0.4), z * 0.07], PART.hair);
    },
    curlfade: () => {
      sides();
      if (vol < 0.6) {
        // too short to curl: a close, bumpy cap
        shell(
          TOP,
          (x, y, z, v) => {
            const t = (0.05 + 0.13 * vol) * smoothstep(v, 0, 0.3) + 0.03 + Math.sin(x * 23) * Math.sin(z * 21) * 0.014;
            return [x * t * 0.8, y * t * 1.3, z * t];
          },
          PART.hair,
        );
        return;
      }
      shell(TOP, puff(0.08, 0.05), PART.hair);
      curl(74, 0.13 * Math.sqrt(vol), 0.05 + 0.08 * vol, () => 0.6);
    },
    side: () => {
      shell(
        FULL,
        (x, y, z) => {
          const over = smoothstep(-x, -0.42, -0.2) * y;
          return [
            x * 0.08 - over * 0.05 * (z > 0 ? 1 : 0),
            y * 0.07 + over * 0.15 * vol + Math.sin(x * 16 + z * 5) * 0.012,
            z * 0.08 + over * Math.max(0, z) * 0.14,
          ];
        },
        PART.hair,
      );
    },
    quiff: () => {
      shell(FULL, puff(0.05), vol > 1.1 ? PART.fade : PART.hair);
      shell(
        TOP,
        (x, _y, z, v) => {
          const k = smoothstep(z, -0.6, 0.7) * smoothstep(v, 0, 0.3) * vol * (1 - x * x);
          return [x * 0.06, 0.05 + 0.17 * k + Math.sin(x * 17) * 0.02, z * 0.05 + 0.1 * k];
        },
        PART.hair,
      );
      // a few thick locks, no two alike, thrown up and over to one side
      for (const [x, h, w] of [
        [-0.44, 0.02, 0.17],
        [-0.2, 0.12, 0.23],
        [0.1, 0.2, 0.25],
        [0.38, 0.1, 0.19],
      ])
        lock(
          [
            V(x - 0.04, 0.7, 0.56),
            V(x, 0.9 + h * 0.6 * vol, 0.72),
            V(x + 0.08, 0.96 + h * 1.3 * vol, 0.4),
            V(x + 0.18, 0.92 + h * vol, -0.05),
          ],
          w,
        );
    },
    spiky: () => {
      shell(FULL, puff(0.06), PART.hair);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4,
          h = Math.sqrt((i + 0.5) / 26) * 0.74,
          x = Math.sin(a) * h,
          z = Math.cos(a) * h,
          p = skull(x, Math.sqrt(1 - h * h), z);
        lock(
          [
            p.clone().multiplyScalar(0.92),
            p.clone().multiplyScalar(1.1),
            p
              .clone()
              .multiplyScalar(1.12)
              .add(V(x * 0.18, 0.17 * vol, z * 0.12 + 0.05)),
          ],
          0.13,
          look.tips ? (r) => (r > 1 ? PART.tips : PART.hair) : PART.hair,
          0.1,
        );
      }
    },
    slick: () => {
      slick(0.075 * vol);
      if (vol > 1)
        for (let i = 0; i < 9; i++) {
          const a = degToRad(lerp(108, 252, i / 8)),
            x = Math.sin(a),
            z = Math.cos(a);
          lock([V(x * 0.7, 0, z * 0.8), V(x * 0.72, -0.4, z * 0.82), V(x * 0.8, -0.35 - 0.4 * vol, z * 0.9)], 0.15);
        }
    },
    fringe: () => {
      shell(
        FULL,
        (x, y, z) => {
          const t = (0.12 + Math.sin(x * 13 - z * 11) * 0.02) * vol;
          return [x * t, y * t * 1.2, z * t];
        },
        PART.hair,
      );
      for (let i = 0; i < 9; i++) {
        const u = i / 8,
          x = lerp(-0.56, 0.56, u),
          drop = 0.36 + 0.1 * Math.abs(x) + (i % 2) * 0.08,
          p = skinAt(x * 1.02, drop, 0.07);
        lock([V(x * 0.8, 0.95, 0.35), V(x * 0.95, 0.8, skinAt(x * 0.9, 0.66).z + 0.12), p.add(V(0.05))], 0.14);
      }
    },
    mohawk: () => {
      sides(0.025);
      shell(
        TOP,
        (x, _y, z, v) => {
          const k = Math.max(0, 1 - (x / 0.42) ** 2) * smoothstep(v, 0, 0.3);
          return [x * 0.02 - x * 0.12 * k, 0.02 + 0.34 * vol * k + Math.sin(z * 15) * 0.025 * k, z * 0.06 + 0.08 * k];
        },
        PART.hair,
      );
    },
    afro: () =>
      shell(
        FULL,
        (x, y, z, v) => {
          const t =
            0.42 * vol * (0.45 + 0.55 * smoothstep(v, 0, 0.25)) + Math.sin(x * 19) * Math.sin(y * 17 + z * 15) * 0.022;
          return [x * t * 1.15, y * t, z * t - (z < 0 ? 0.05 : 0)];
        },
        PART.hair,
        1,
        14,
      ),
    curls: () => {
      shell(FULL, puff(0.1 * vol), PART.hair);
      curl(120, 0.15 * Math.sqrt(vol), 0.12 * vol, (z) => (z > 0.35 ? 0.62 : z > -0.15 ? 0.34 : -0.42));
    },
    ringlets: () => {
      shell(FULL, puff(0.12), PART.hair);
      curl(90, 0.16, 0.1, (z) => (z > 0.35 ? 0.64 : 0.3));
      for (let i = 0; i < 24; i++) ringlet(lerp(60, 300, i / 23), i % 2 ? 0.55 : 0.3, (1.15 + rnd() * 0.3) * vol, 0.12);
    },
    dreads: () => {
      shell(FULL, puff(0.07), PART.hair);
      const N = 19;
      for (let i = 0; i < N; i++) {
        const a = degToRad(lerp(58, 302, (i + 0.5 + rnd() * 0.3) / N)),
          k = i % 2 ? 1.14 : 0.98, // one in, one out, so each rope has its own line
          x = Math.sin(a),
          z = Math.cos(a),
          len = (0.55 + 0.5 * rnd()) * vol,
          top = i % 2 ? 0.62 : 0.86,
          h = Math.sqrt(1 - top * top);
        lock(
          [
            V(x * h * 0.8, top, z * h * 0.9),
            V(x * 0.86 * k, 0.3, z * 0.98 * k),
            V(x * 0.92 * k, 0.3 - len * 0.6, z * k - 0.05),
            V(x * (0.9 + rnd() * 0.2) * k, 0.25 - len * 1.15, z * 0.98 * k - 0.05),
          ],
          0.088,
          look.tips ? (r) => (r > 2 ? PART.tips : PART.hair) : PART.hair,
          0.7,
        );
      }
    },
    braids: () => {
      shell(FULL, (x, y, z) => [x * 0.05, y * 0.05 + Math.cos(x * 26) * 0.028 * y, z * 0.05], PART.hair);
      for (let i = 0; i < 7; i++) {
        const x = lerp(-0.42, 0.42, i / 6),
          len = 0.5 * vol + rnd() * 0.15;
        lock([V(x * 0.9, 0.35, -0.8), V(x * 1.1, 0.05, -1.0), V(x * 1.25, -len, -0.98)], 0.08, PART.hair, 0.6);
      }
    },
    long: () => {
      shell(
        FULL,
        (x, y, z) => {
          const t = 0.11 * vol,
            part = Math.exp(-((x / 0.09) ** 2)) * 0.05 * y;
          return [x * t, y * t - part, z * t];
        },
        PART.hair,
      );
      for (let i = 0; i < 17; i++) {
        const a = degToRad(lerp(76, 284, i / 16)),
          out = V(Math.sin(a), 0, Math.cos(a)),
          end = -0.5 - 0.4 * vol - rnd() * 0.3,
          sway = (i % 2) * 0.09,
          hang = (k: number, y: number) => V(out.x * 0.86 * k, y, out.z * 0.98 * k - 0.02);
        lock(
          [hang(0.9, 0.5), hang(1.02 + sway, 0.1), hang(0.94 + sway, end * 0.55), hang(1.05 + rnd() * 0.16, end)],
          0.27,
          look.tips ? (r) => (r > 2 ? PART.tips : PART.hair) : PART.hair,
          0.12,
          out,
        );
      }
      for (const s of [-1, 1])
        lock(
          [
            look.band ? V(s * 0.66, 0.6, 0.5) : V(s * 0.3, 0.86, 0.62),
            V(s * 0.72, 0.5, 0.52),
            V(s * 0.88, 0.05, 0.22),
            V(s * 0.9, -0.35 - 0.25 * vol, 0.12),
          ],
          0.17,
          look.tips ? (r) => (r > 2 ? PART.tips : PART.hair) : PART.hair,
        );
    },
    bun: () => {
      slick(0.055);
      clay.blob(put(V(0, 0.72, -0.86)), V(0.24, 0.23, 0.22).multiplyScalar(H * vol), {
        part: look.tips ? PART.tips : PART.hair,
        bone,
        ink: 0.8,
      });
    },
    // clipped at the sides, the top brushed back off the forehead
    swept: () => {
      sides(0.03);
      shell(
        TOP.map(([a, y]) => [a, a < 50 ? y - 0.09 : y] as [number, number]),
        (x, _y, z, v) => {
          const k = smoothstep(v, 0, 0.35) * vol * (1 - x * x * 1.2);
          return [x * 0.05, 0.03 + 0.13 * k + Math.sin(x * 22) * 0.014, z * 0.05 + (z > 0 ? 0.08 : -0.03) * k];
        },
        PART.hair,
      );
      for (const [x, h, w] of [
        [-0.36, 0.03, 0.15],
        [-0.12, 0.1, 0.2],
        [0.16, 0.07, 0.19],
        [0.38, 0.0, 0.14],
      ])
        lock(
          [
            V(x, 0.5, 0.72),
            V(x * 0.98, 0.87 + h * vol, 0.66),
            V(x * 0.9, 0.97 + h * vol, 0.15),
            V(x * 0.8, 0.9, -0.35),
          ],
          w,
        );
    },
    pony: () => {
      slick(0.055);
      clay.blob(put(V(0, 0.74, -0.76)), V(0.15, 0.15, 0.13).multiplyScalar(H), { part: PART.band, bone, ink: 0.6 });
      for (const x of [-0.1, 0.1, 0])
        lock(
          [V(x * 0.3, 0.76, -0.78), V(x, 0.98, -1.12), V(x * 1.8, 0.5, -1.42), V(x * 2.4, -0.1 - 0.3 * vol, -1.3)],
          0.17,
        );
    },
    helmet: () => {
      shell(
        FULL.map(([a, y]) => [a, a > 56 && a < 125 ? -0.3 : y] as [number, number]),
        (x, y, z) => {
          const t = 0.13 + (Math.abs(x) < 0.08 || Math.abs(z) < 0.07 ? -0.03 : 0);
          return [x * t * 1.2, y * t, z * t];
        },
        PART.band,
      );
      for (const s of [-1, 1])
        lock(
          [V(s * 0.74, -0.2, 0.14), V(s * 0.66, -0.6, 0.3), V(s * 0.3, -1.0, 0.42), V(0, -1.05, 0.46)],
          0.06,
          PART.band,
          1,
        );
    },
    bandana: () => {
      shell(
        FULL.map(([a, y]) => [a, a < 50 ? 0.44 : Math.max(y, a > 100 ? 0 : 0.34)] as [number, number]),
        puff(0.07),
        PART.band,
      );
      for (let i = 0; i < 13; i++) {
        ringlet(lerp(108, 252, i / 12), 0.2, (1 + rnd() * 0.3) * vol, 0.085);
      }
    },
  };
  build[style]();

  if (look.band && style !== "helmet" && style !== "bandana" && style !== "pony") {
    const C = clay.n(32),
      over = style === "long" ? 0.22 : style === "curls" || style === "dreads" ? 0.19 : 0.1,
      half = style === "long" ? 0.045 : 0.07;
    clay.net(
      5,
      C,
      (r, c) => {
        const a = (c / C) * Math.PI * 2,
          y = 0.56 + Math.cos(a) * 0.06 + [-half, -half, 0, half, half][r],
          h = Math.sqrt(1 - y * y),
          p = skull(Math.sin(a) * h, y, Math.cos(a) * h),
          t = [0, over, over + 0.02, over, 0][r];
        return put(p.add(V(Math.sin(a) * t, 0, Math.cos(a) * t)));
      },
      { part: PART.band, bone, ink: 0.7 },
    );
  }

  // beard: the same trick upside down, from under the chin up to a line across the cheek
  const beard = look.beard ?? "none";
  const jaw = (thick: number, top: Line, end: number, ink: number, chin = 0) => {
    const R = clay.n(7),
      C = clay.n(34, 24);
    clay.net(
      R,
      C,
      (r, c) => {
        const deg = lerp(-end, end, c / (C - 1)),
          a = degToRad(deg),
          v = Math.min(1, r / (R - 2)),
          y = lerp(-0.985, along(top, Math.abs(deg)), v),
          h = Math.sqrt(1 - y * y),
          p = skull(Math.sin(a) * h, y, Math.cos(a) * h),
          edge = r === R - 1 || c === 0 || c === C - 1;
        if (edge) return put(p.multiplyScalar(0.96));
        const t = thick * (0.5 + 0.5 * smoothstep(-y, 0.0, 0.6));
        return put(p.add(V(Math.sin(a) * h * t, y * t - chin * smoothstep(-y, 0.6, 1), Math.cos(a) * h * t)));
      },
      { part: PART.beard, bone, ink, from: put(V(0, -0.2, -0.3)) },
    );
  };
  const CHEEK: Line = [
      [0, -0.69],
      [14, -0.69],
      [24, -0.44],
      [36, -0.42],
      [58, -0.3],
      [76, 0.02],
      [90, 0.02],
    ],
    CHIN: Line = [
      [0, -0.69],
      [14, -0.69],
      [23, -0.44],
      [32, -0.52],
      [90, -0.6],
    ];
  if (beard === "stubble") jaw(0.012, CHEEK, 82, 0);
  if (beard === "short") jaw(0.045, CHEEK, 82, 0.4);
  if (beard === "full") jaw(0.11, CHEEK, 82, 0.8, 0.1);
  if (beard === "goatee") jaw(0.05, CHIN, 31, 0.4, 0.03);
  // under the chin only, and no moustache
  if (beard === "chin")
    jaw(
      0.05,
      [
        [0, -0.76],
        [16, -0.76],
        [30, -0.74],
        [44, -0.8],
        [90, -0.9],
      ],
      44,
      0.5,
      0.03,
    );
  if (beard !== "none" && beard !== "chin") {
    const w = { stubble: 0.035, short: 0.045, full: 0.06, goatee: 0.045, tache: 0.062 }[beard];
    stroke(7, (t) => [lerp(-0.27, 0.27, t), -0.41 - (t - 0.5) ** 2 * 0.22, w], beard === "stubble" ? 0.012 : 0.05, {
      part: PART.beard,
    });
  }
}

/** Photos are lit every which way, so a face is matched by brightness to the nearest of these: never orange, pink or grey. */
const TONES: [number, string][] = [
  [470, "#ebbb95"],
  [440, "#dea67c"],
  [400, "#cb8f63"],
  [370, "#b3774d"],
  [334, "#a56c46"],
  [300, "#8d5a3b"],
  [230, "#744831"],
  [0, "#5c3a2a"],
];
const plain: Look = { skin: "#c68a63", hair: "#2a1c17" };
/** Skin, hair and beard read off the player's own card picture; `skinIs` where the light in the photo misleads. */
async function sample(card: Card, skinIs?: string): Promise<Look> {
  const url = cutUrl(card),
    f = url && (FACES as unknown as Record<string, number[]>)[url.slice(9, -5)];
  if (!url || !f) return plain;
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement("canvas"),
      g = c.getContext("2d", { willReadFrequently: true })!;
    c.width = c.height = 24;
    const [cx, cy, fh] = f,
      at = (y: number, half: number) => {
        const r = half * fh * im.height;
        g.clearRect(0, 0, 24, 24);
        g.drawImage(im, cx * im.width - r, (cy + y * fh) * im.height - r / 2, r * 2, r, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data,
          px: number[][] = [];
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 220) px.push([d[i], d[i + 1], d[i + 2]]);
        return px.sort((a, b) => sum(a) - sum(b));
      },
      sum = (p: number[]) => p[0] + p[1] + p[2],
      skin = at(0.08, 0.22),
      hair = at(-0.56, 0.18),
      chin = at(0.42, 0.12);
    if (skin.length < 50) return plain;
    const s = skin[Math.floor(skin.length * 0.6)],
      h = hair[Math.floor(hair.length * 0.15)] ?? [40, 28, 24],
      css = (p: number[], k: number) => `rgb(${p.map((v) => Math.min(255, Math.round(v * k))).join()})`,
      dark = chin.length ? sum(chin[chin.length >> 1]) / sum(s) : 1,
      // how far the picture goes on above the brow: tall hair, short hair, or none
      high = [0.6, 0.7, 0.8].filter((y) => at(-y, 0.1).length > 280).length,
      tone = TONES.findIndex(([n, c]) => (skinIs ? c === skinIs : sum(s) >= n)),
      bare = hair.length > 50 && sum(hair[hair.length >> 1]) > sum(s) * 0.78,
      pick = hash(card.name),
      style: Hair = bare
        ? "buzz"
        : (
            [
              ["buzz", "fade"],
              ["crop", "fade"],
              tone > 2 ? ["fade", "curlfade", "crop"] : ["side", "crop", "quiff"],
              tone > 2 ? ["curlfade", "curls", "fade"] : ["quiff", "fringe", "side"],
            ] as Hair[][]
          )[high].at(pick % (high > 1 ? 3 : 2))!,
      beard: Beard = dark < 0.48 ? "short" : dark < 0.68 ? "stubble" : "none";
    if (s[0] - s[2] < 12) return { ...plain, style }; // a black and white photo
    return {
      skin: skinIs ?? TONES[tone][1],
      hair: h[0] - h[2] < 10 && sum(h) < 330 ? "#1a1412" : css(h, 0.95),
      style,
      vol: tone > 2 ? 0.6 : 0.9,
      beard,
    };
  } catch {
    return plain;
  }
}
/** A face of his own for every man, always the same one, so no two neighbours share their eyes or mouth. What we know of him goes on top. */
export function faceOf(card: Card): Shape {
  const rnd = mulberry32(hash(`face ${card.name}`)),
    n = (from: number, to: number) => lerp(from, to, rnd());
  return {
    ...{ wide: n(-0.05, 0.06), jaw: n(-0.1, 0.13), chin: n(-0.04, 0.11), nose: n(-0.08, 0.2), broad: n(-0.15, 0.2) },
    ...{ ears: n(0, 0.2), brow: n(-0.1, 0.32), arch: n(-0.035, 0.05), eyes: n(-0.12, 0.1), open: n(-0.22, 0.22) },
    ...{ slant: n(-0.14, 0.24), apart: n(-0.02, 0.025), lips: n(0, 0.8), mouth: n(-0.15, 0.2), smile: n(-0.55, 0.6) },
    lines: card.age > 30 ? 1 : 0,
  };
}
/** Broad or slight, from his strength and height, for the men nobody has measured. */
export const buildOf = (c: Card) => clamp(1 + (c.attrs.strength - 74) * 0.0045 + (c.height - 181) * 0.0015, 0.9, 1.18);
/** How a card's man looks: what we wrote down about him, over what the photo says. Spread it into his Kit. */
export async function looks(card: Card): Promise<Look> {
  const known = (LOOKS as Record<string, Partial<Look>>)[slug(card.name)];
  return {
    cm: card.height,
    build: buildOf(card),
    ...(known?.skin && known.hair ? plain : await sample(card, known?.skin)),
    ...known,
    face: { ...faceOf(card), ...known?.face },
  };
}

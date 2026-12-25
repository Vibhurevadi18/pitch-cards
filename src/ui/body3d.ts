/* A footballer: one body modelled in code on a small skeleton, dressed by a shader and posed by hand every frame
   (no canned clips), so a keeper really stretches to the spot the rules say he reached. His head is in people3d.ts.
   The look: a comic cover's hero. Four and a half heads tall; big head, hands and boots, wide shoulders, narrow waist, legs
   that swell and taper. One hard edge from light to violet shade, a rim of sky, dots only at the hem. An ink line of even
   weight on the screen. Low brows, level lids, a crooked smile; hair in a few thick pieces with one zigzag shine. */
import * as THREE from "three";
import { nameEm } from "./lettering";
import { Clay, type Look, MOOD, PART, sculpt } from "./people3d";
import type { Keep } from "./scene3d";

export interface Kit extends Partial<Look> {
  shirt: string;
  shorts: string;
  socks: string;
  boots: string;
  skin: string;
  hair: string;
  gloves?: string; // a keeper: long sleeves and gloves
  cut?: number; // what the shirt is printed with, see CUTS
  print?: string; // in what colour, when it is not a shade of the shirt
  captain?: boolean;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Three flat tones instead of smooth shading: the drawn look. */
export function ramp(keep: Keep) {
  const steps = keep(new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat));
  steps.minFilter = steps.magFilter = THREE.NearestFilter;
  steps.needsUpdate = true;
  return steps;
}

// joints at rest, arms hanging a little out: name, parent, place. L is his left, +x; he looks along +z; pelvis at 0.
const SKELETON: [string, string | null, number, number, number][] = [
  ["spine", null, 0, -0.03, 0.01],
  ["spine001", "spine", 0, 0.1, 0.015],
  ["spine003", "spine001", 0, 0.43, 0.005],
  ["spine004", "spine003", 0, 0.6, -0.015],
  ["spine005", "spine004", 0, 0.665, -0.005],
  ...[1, -1].flatMap((s): [string, string, number, number, number][] => {
    const k = s > 0 ? "L" : "R";
    return [
      [`upper_arm${k}`, "spine003", s * 0.205, 0.522, -0.015],
      [`forearm${k}`, `upper_arm${k}`, s * 0.328, 0.282, -0.012],
      [`hand${k}`, `forearm${k}`, s * 0.42, 0.082, 0.02],
      [`thigh${k}`, "spine", s * 0.1, 0.03, 0.01],
      [`shin${k}`, `thigh${k}`, s * 0.09, -0.415, 0.012],
      [`foot${k}`, `shin${k}`, s * 0.075, -0.9, -0.02],
      [`toe${k}`, `foot${k}`, s * 0.075, -0.965, 0.1],
    ];
  }),
];
const J = Object.fromEntries(SKELETON.map((b, i) => [b[0], i])),
  at = (n: string) => V(...(SKELETON[J[n]].slice(2) as [number, number, number]));

/** The whole man from his collar to his studs, then his head. */
function model(kit: Kit, q: number) {
  const c = new Clay(q),
    b = 1 + ((kit.build ?? 1) - 1) * 1.5, // drawn a bit broader, or slighter, than he is
    keeper = !!kit.gloves,
    { skin, shirt, trim, shorts, socks, boots, sole } = PART;
  type Ring = [number, number, number, number, number];
  const ahead = V(0, 0, 1),
    [hips, belly, chest, neck, head] = ["spine", "spine001", "spine003", "spine004", "spine005"].map((n) => J[n]);
  // shirt: hem, waist, ribs, shoulders, neck hole
  const torso: Ring[] = (
    [
      [-0.02, 0.14, 0.105, 0.0],
      [-0.09, 0.172, 0.134, 0.002],
      [-0.085, 0.188, 0.147, 0.002],
      [-0.055, 0.183, 0.142, 0.004],
      [0.04, 0.16, 0.124, 0.008],
      [0.14, 0.153, 0.119, 0.014],
      [0.25, 0.174, 0.13, 0.016],
      [0.35, 0.206, 0.15, 0.014],
      [0.43, 0.224, 0.148, 0.004],
      [0.505, 0.212, 0.124, -0.008],
      [0.56, 0.158, 0.1, -0.014],
      [0.592, 0.108, 0.088, -0.012],
      [0.6, 0.096, 0.086, -0.01],
      [0.622, 0.093, 0.084, -0.006],
      [0.624, 0.08, 0.072, -0.006],
      [0.58, 0.066, 0.06, -0.01],
    ] as const
  ).map(([y, rx, rz, z]) => [0, y, z, rx * (y > 0.56 ? 1 : b), rz * (y > 0.56 ? 1 : b)]);
  c.tube(torso, ahead, {
    part: (r) => (r > 11 || r === 1 || r === 2 ? trim : shirt),
    bone: (r) => (r < 4 ? [hips, belly, 0.6] : r < 6 ? [belly] : [belly, chest, Math.min(1, (r - 5) / 2)]),
    sides: c.n(20),
    square: 2.3,
  });
  c.tube(
    [
      [0, 0.55, -0.02, 0.086 * b, 0.078],
      [0, 0.63, -0.014, 0.077 * b, 0.074],
      [0, 0.7, -0.004, 0.074 * b, 0.074],
      [0, 0.79, 0.004, 0.072, 0.074],
    ],
    ahead,
    { part: skin, bone: (r) => (r < 2 ? [chest, neck, r * 0.6] : [neck, head, r - 2]) },
  );
  // the seat of the shorts
  c.tube(
    [
      [0, 0.03, 0.008, 0.12 * b, 0.095 * b],
      [0, -0.06, 0.004, 0.158 * b, 0.12 * b],
      [0, -0.13, 0.0, 0.17 * b, 0.125 * b],
      [0, -0.18, 0.0, 0.12 * b, 0.1 * b],
      [0, -0.2, 0.0, 0.01, 0.01],
    ],
    ahead,
    { part: shorts, bone: [hips], sides: c.n(18) },
  );
  for (const s of [1, -1]) {
    const k = s > 0 ? "L" : "R",
      j = (n: string) => J[n + k],
      hip = at(`thigh${k}`),
      knee = at(`shin${k}`),
      ankle = at(`foot${k}`),
      /** A point down the leg at a height, so the rings follow the bones. */
      leg = (y: number, rx: number, rz: number, z = 0, out = 0): Ring => {
        const p =
          y > knee.y
            ? hip.clone().lerp(knee, (hip.y - y) / (hip.y - knee.y))
            : knee.clone().lerp(ankle, (knee.y - y) / (knee.y - ankle.y));
        return [p.x + s * out, y, p.z + z, rx * b, rz * b];
      };
    c.tube(
      [
        leg(0.02, 0.045, 0.06),
        leg(-0.06, 0.076, 0.105),
        leg(-0.12, 0.102, 0.128, 0, 0.004),
        leg(-0.2, 0.116, 0.134, 0.006, 0.014),
        leg(-0.25, 0.124, 0.139, 0.008, 0.02),
        leg(-0.276, 0.128, 0.142, 0.008, 0.022),
        leg(-0.278, 0.108, 0.122, 0.008, 0.02),
        leg(-0.2, 0.09, 0.1, 0.004, 0.01),
      ],
      ahead,
      {
        part: (r) => (r === 4 ? trim : shorts),
        bone: (r) => (r ? [j("thigh")] : [hips, j("thigh"), 0.6]),
        sides: c.n(14),
      },
    );
    // thigh, knee, calf; the sock is a skin over the lower half
    const bend = (y: number): Bone2 => [j("thigh"), j("shin"), THREE.MathUtils.smoothstep(-y, 0.375, 0.455)],
      calf: [number, number, number, number][] = [
        [-0.18, 0.094, 0.106, 0.006],
        [-0.25, 0.09, 0.103, 0.014],
        [-0.32, 0.076, 0.087, 0.016],
        [-0.375, 0.061, 0.068, 0.012],
        [-0.415, 0.062, 0.069, 0.018],
        [-0.455, 0.055, 0.06, 0.006],
        [-0.51, 0.068, 0.076, -0.014],
        [-0.575, 0.077, 0.089, -0.028],
        [-0.645, 0.068, 0.078, -0.026],
        [-0.74, 0.047, 0.054, -0.012],
        [-0.83, 0.037, 0.043, -0.002],
        [-0.91, 0.038, 0.046, 0.002],
      ];
    c.tube(
      calf.map(([y, rx, rz, z]) => leg(y, rx, rz, z)),
      ahead,
      { part: skin, bone: (r) => bend(calf[r][0]), sides: c.n(14) },
    );
    const top = kit.low ? -0.66 : -0.475,
      fat = (y: number) => {
        const i = Math.max(
            1,
            calf.findIndex((r) => r[0] <= y),
          ),
          t = (y - calf[i - 1][0]) / (calf[i][0] - calf[i - 1][0]),
          m = (n: number) => THREE.MathUtils.lerp(calf[i - 1][n], calf[i][n], t);
        return leg(y, m(1) + 0.007, m(2) + 0.007, m(3));
      },
      down = (t: number) => THREE.MathUtils.lerp(top, -0.89, t),
      wide = (r: Ring, w: number): Ring => [r[0], r[1], r[2], r[3] + w, r[4] + w];
    c.tube(
      [
        wide(fat(top), -0.012),
        wide(fat(top), 0.005),
        wide(fat(top - 0.035), 0.005),
        wide(fat(top - 0.037), 0),
        ...[0.2, 0.36, 0.52, 0.7, 0.85, 1].map((t) => fat(down(t))),
      ],
      ahead,
      { part: (r) => (r === 1 ? trim : socks), bone: [j("shin")], sides: c.n(14) },
    );
    // boot: slices from heel to toe
    const boot = ([z, w, low, high]: readonly number[]): Ring => [
        ankle.x + s * Math.max(0, z) * 0.1,
        (low + high) / 2,
        z * 1.2 - 0.02,
        w * 1.32,
        (high - low) / 2,
      ],
      foot = J[`foot${k}`],
      toe = J[`toe${k}`];
    c.tube(
      (
        [
          [-0.078, 0.012, -0.95, -0.88],
          [-0.07, 0.034, -0.972, -0.852],
          [-0.04, 0.042, -0.975, -0.825],
          [0.0, 0.044, -0.975, -0.822],
          [0.04, 0.046, -0.975, -0.845],
          [0.09, 0.052, -0.975, -0.878],
          [0.14, 0.055, -0.975, -0.9],
          [0.185, 0.047, -0.973, -0.916],
          [0.212, 0.028, -0.967, -0.93],
          [0.22, 0.006, -0.957, -0.945],
        ] as const
      ).map(boot),
      V(0, 1, 0),
      { part: boots, bone: (r) => (r < 5 ? [foot] : [foot, toe, r === 5 ? 0.5 : 1]), sides: c.n(12), square: 2.4 },
    );
    c.tube(
      [
        [ankle.x, -0.845, -0.02, 0.052, 0.058],
        [ankle.x, -0.8, -0.022, 0.054, 0.061],
        [ankle.x, -0.8, -0.022, 0.036, 0.042],
      ],
      ahead,
      { part: boots, bone: [foot], sides: c.n(12) },
    );
    c.tube(
      (
        [
          [-0.076, 0.012, -0.98, -0.965],
          [-0.066, 0.038, -0.984, -0.962],
          [-0.02, 0.046, -0.984, -0.962],
          [0.03, 0.043, -0.984, -0.962],
          [0.1, 0.055, -0.984, -0.962],
          [0.16, 0.054, -0.984, -0.962],
          [0.21, 0.034, -0.982, -0.96],
          [0.226, 0.008, -0.975, -0.96],
        ] as const
      ).map(boot),
      V(0, 1, 0),
      {
        part: sole,
        bone: (r) => (r < 4 ? [foot] : [foot, toe, r === 4 ? 0.5 : 1]),
        sides: c.n(8, 6),
        square: 4,
        ink: 0.6,
      },
    );
    if (q === 1)
      for (const [x, z] of [
        [-0.026, -0.065],
        [0.026, -0.065],
        [-0.032, 0.07],
        [0.032, 0.07],
        [-0.028, 0.13],
        [0.028, 0.13],
      ])
        c.tube(
          [
            [ankle.x + x, -0.98, z, 0.011, 0.011],
            [ankle.x + x, -1.0, z, 0.007, 0.007],
            [ankle.x + x, -1.0, z, 0, 0],
          ],
          ahead,
          { part: sole, bone: z > 0 ? [toe] : [foot], sides: 5, ink: 0 },
        );

    // arms
    const sh = at(`upper_arm${k}`),
      el = at(`forearm${k}`),
      wr = at(`hand${k}`),
      upper = J[`upper_arm${k}`],
      fore = J[`forearm${k}`],
      hand = J[`hand${k}`],
      arm = (t: number, r: number, deep = r): Ring => {
        const p = t < 1 ? sh.clone().lerp(el, t) : el.clone().lerp(wr, t - 1);
        return [p.x, p.y, p.z, r * b, deep * b];
      },
      crook = (t: number): Bone2 => [upper, fore, THREE.MathUtils.smoothstep(t, 0.86, 1.14)];
    const flesh = [
      [0.1, 0.058],
      [0.35, 0.057],
      [0.6, 0.054],
      [0.85, 0.042],
      [1, 0.041],
      [1.17, 0.051],
      [1.38, 0.049],
      [1.68, 0.035],
      [1.92, 0.029],
      [2.05, 0.029],
    ];
    c.tube(
      flesh.map(([t, r]) => arm(t, r)),
      ahead,
      { part: skin, bone: (r) => crook(flesh[r][0]), sides: c.n(10) },
    );
    const long = keeper || kit.sleeves,
      sleeve = long
        ? [
            [-0.22, 0.03],
            [-0.1, 0.07],
            [0.12, 0.088],
            [0.4, 0.077],
            [0.7, 0.064],
            [0.86, 0.056],
            [1, keeper ? 0.066 : 0.055], // a keeper's elbows are padded
            [1.14, 0.06],
            [1.4, 0.058],
            [1.7, 0.046],
            [1.82, 0.043],
            [1.95, 0.043],
            [1.95, 0.03],
          ]
        : [
            [-0.22, 0.03],
            [-0.1, 0.07],
            [0.12, 0.09],
            [0.32, 0.086],
            [0.5, 0.082],
            [0.57, 0.084],
            [0.67, 0.089],
            [0.675, 0.072],
            [0.55, 0.058],
          ];
    c.tube(
      sleeve.map(([t, r]) => arm(t, r)),
      ahead,
      {
        part: (r) => (r === (long ? 10 : 5) || r === (long ? 11 : 6) ? trim : shirt),
        bone: (r) => (r ? crook(sleeve[r][0]) : [chest, upper, 0.4]),
        sides: c.n(14),
      },
    );
    // hand: a palm, four curled fingers and a thumb
    const palm = keeper || kit.mitts ? PART.gloves : skin,
      g = keeper ? 1.85 : 1.38,
      dir = wr.clone().sub(el).normalize(),
      inward = V(-s, 0, 0)
        .addScaledVector(dir, s * dir.x)
        .normalize(),
      spot = (d: number, i: number, z: number, r: number, r2 = r): Ring => {
        const p = wr
          .clone()
          .addScaledVector(dir, d * g)
          .addScaledVector(inward, i * g);
        return [p.x, p.y, p.z + z * g, r * g, r2 * g];
      },
      bone: Bone2 = [hand];
    c.tube(
      [
        spot(-0.012, 0, 0, 0.024, 0.026),
        spot(0.015, 0, 0, 0.024, 0.032),
        spot(0.05, 0, 0.002, 0.023, 0.042),
        spot(0.08, 0.003, 0.002, 0.018, 0.04),
        spot(0.088, 0.004, 0.002, 0.004, 0.01),
      ],
      ahead,
      { part: palm, bone, sides: c.n(10), square: 2.4 },
    );
    if (keeper)
      c.tube([arm(1.8, 0.05), arm(1.82, 0.06), arm(1.99, 0.06), arm(2, 0.04)], ahead, {
        part: palm,
        bone: (r) => [fore, hand, r > 1 ? 0.5 : 0],
        sides: c.n(10),
      });
    for (let i = 0; i < 4; i++) {
      const z = 0.032 - i * 0.02,
        r = 0.0112 - (i === 3 ? 0.002 : 0),
        curl = keeper ? 0.3 : 0.75 + i * 0.1;
      c.tube(
        [
          spot(0.066, 0, z, r),
          spot(0.1, 0.004 + curl * 0.008, z, r),
          spot(0.118 - curl * 0.004, 0.012 + curl * 0.02, z, r),
          spot(0.13 - curl * 0.04, 0.012 + curl * 0.036, z, r * 0.85),
          spot(0.13 - curl * 0.044, 0.012 + curl * 0.037, z, 0.001),
        ],
        ahead,
        { part: palm, bone, sides: c.n(6, 4), ink: 0.5 },
      );
    }
    c.tube(
      [
        spot(0.012, 0.004, 0.024, 0.013),
        spot(0.045, 0.014, 0.05, 0.013),
        spot(0.075, 0.024, 0.052, 0.0115),
        spot(0.088, 0.027, 0.05, 0.002),
      ],
      V(1, 0, 0),
      { part: palm, bone, sides: c.n(6, 4), ink: 0.5 },
    );
  }
  sculpt(
    c,
    kit,
    head,
    V(0, 0.872, 0.018),
    0.236 - ((kit.cm ?? 181) - 181) * 0.0005,
    `${kit.skin}${kit.hair}${kit.style}`,
  );
  return c.done();
}
type Bone2 = [number, number?, number?];

/** Name and number for the back of the shirt, and the number on the front beside them, inked like the card titles. */
function print(t: THREE.CanvasTexture, name: string, no: string, ink: string) {
  const g = (t.image as HTMLCanvasElement).getContext("2d")!,
    word = (text: string, x: number, y: number, px: number, line: number) => {
      g.font = `400 ${px}px "Protest Strike", "Title Stand-in", sans-serif`;
      g.setTransform(1, 0, -0.1, 1, x + y * 0.1, 0);
      g.lineWidth = line;
      g.strokeText(text, 0, y);
      g.fillText(text, 0, y);
    };
  g.resetTransform();
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = ink;
  g.strokeStyle = "#17131c";
  g.lineJoin = "round";
  g.textAlign = "center";
  name = name.toUpperCase();
  word(name, 128, 62, Math.min(70, 236 / nameEm(name, false)), 9);
  word(no, 122, 236, 200, 20);
  word(no, 380, 222, 220, 24);
  t.needsUpdate = true;
}

const mixed = (a: string, b: string, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k);
const lit = (x: string) => {
  const c = new THREE.Color(x);
  return (c.r + c.g + c.b) / 3;
};
const dark = (x: string) => new THREE.Color(x).getHSL({ h: 0, s: 0, l: 0 }).l < 0.45;
function palette(kit: Kit) {
  const c = (x: string) => new THREE.Color(x),
    facial = kit.facial ?? kit.hair,
    p: Record<keyof typeof PART, THREE.Color> = {
      skin: c(kit.skin),
      shade: mixed(kit.skin, "#7a2a22", 0.38),
      hair: c(kit.hair),
      fade: mixed(kit.skin, kit.hair, kit.style === "bald" ? 0.35 : kit.style === "buzz" ? 0.8 : 0.68),
      beard: mixed(kit.skin, facial, kit.beard === "stubble" ? 0.45 : 0.92),
      band: c(kit.band ?? "#16161d"),
      white: c("#fffdf6"),
      ink: c("#17131c"),
      mouth: c("#c4504f"),
      tips: c(kit.tips ?? kit.hair),
      shirt: c(kit.shirt),
      trim: c(kit.shorts),
      shorts: c(kit.shorts),
      socks: c(kit.socks),
      boots: c(kit.boots),
      sole: c("#d9d6cf"),
      gloves: c(kit.gloves ?? kit.mitts ?? kit.skin),
      iris: c(kit.iris ?? "#2b1a14"),
      glint: mixed(kit.hair, dark(kit.hair) ? "#7d8fc4" : "#fff6d8", dark(kit.hair) ? 0.34 : 0.55),
      accent: c(dark(kit.boots) ? "#ffd23f" : "#ff4f3a"),
      tape: c(kit.tape ?? kit.skin),
      armband: c("#ffd23f"),
      print: kit.print ? c(kit.print) : mixed(kit.shirt, lit(kit.shirt) < 0.12 ? "#ffffff" : "#0a081c", 0.3),
    };
  return Object.keys(PART).map((k) => p[k as keyof typeof PART]);
}

/** What a shirt is printed with. */
export const CUTS = { yoke: 0, stripes: 1, hoops: 2, sash: 3, halves: 4, keeper: 5 } as const;

type Shared = { uMood: { value: number }; uBlink: { value: number } };
const LINE = 0.0052, // the ink's share of the picture's height, twice over
  PAL = Object.keys(PART).length,
  FOLD = `if (aMeta.y > .5 && (aMeta.y > 3.5 ? uBlink < .5 : abs(aMeta.y - uMood) > .5)) transformed = vec3(0., .8, 0.);`,
  HEAD = "attribute vec3 aMeta; uniform float uMood, uBlink;";
/** Everything printed on him, by where it sits on the man at rest: collar, panels, stripes, number, laces, hair shine. */
const PRINT = `
  vec3 k = vPal;
  float side = abs(vR.x);
  bool top = vPart > 9.7 && vPart < 11.3, shirt = top && vPart < 10.3, front = vN.z > .0;
  vec3 deep = uPal[22];
  float cell = fwidth(vR.y) * 42.;
  // read before any branch: inside one, the picture's edge would draw a faint box round the number
  vec2 uv = front ? vec2(vR.x / .19 + .5, (vR.y - .2) / .18) : vec2(.5 - vR.x / .31, (vR.y - .07) / .4);
  vec4 t = texture2D(uBack, vec2(uv.x * .5 + (front ? .5 : 0.), uv.y));
  if (shirt && side < .23) {
    float w = 0.;
    if (uKit.x < .5) w = step(front ? .4 + side * .32 : .475, vR.y);
    else if (uKit.x < 1.5) w = step(.5, fract(vR.x / .105 + .25));
    else if (uKit.x < 2.5) w = step(.5, fract(vR.y / .15 + .1));
    else if (uKit.x < 3.5) w = step(abs(vR.y - .24 - vR.x * (front ? 1.05 : -1.05)), .055);
    else if (uKit.x < 4.5) w = step(0., front ? vR.x : -vR.x);
    else w = step(.62, fract((vR.y - side * .7) / .085)) * step(.16, vR.y);
    k = mix(k, uKit.x > 2.5 && uKit.x < 3.5 ? uPal[11] : deep, w);
    if (uKit.x < .5 && front && abs(vR.y - .4 - side * .32) < .009) k = uPal[11];
    // comic dots gathering towards the hem
    vec2 g = mat2(.707, .707, -.707, .707) * vec2(atan(vR.x, vR.z) * .15, vR.y) * 42.;
    k = mix(k, deep, step(length(fract(g) - .5), .52 * (1. - smoothstep(-.09, .15, vR.y))) * (1. - smoothstep(.3, .6, cell)));
    if (abs(vR.z - .012) < .012 + max(0., .16 - abs(vR.y - .12)) * .14 && side > .1 && vR.y < .33 && uKit.x < 4.5) k = uPal[11];
    if (side < .17 && uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) {
      k = mix(k, t.rgb, t.a);
    }
  }
  if (top && front && uKit.y < .5 && vR.y > .46 && side < .1) {
    float v = side - (vR.y - .5) * .62;
    k = v < 0. ? uPal[0] : v < .02 ? uPal[11] : k;
  }
  if (shirt && uKit.z > .5 && vR.x > .2) {
    float t = dot(vR.xy - vec2(.205, .522), vec2(.123, -.24)) / .0727;
    if (abs(t - .3) < .16) k = abs(t - .3) > .13 ? uPal[7] : uPal[21];
  }
  if (vPart < .5 && vR.y > .5 && vR.y < .665 && side < .12) k *= vec3(.66, .5, .5); // his chin's own shadow
  if (vPart < .5 && side > .36 && abs(vR.y - .115) < .028) k = uPal[20];
  if (abs(vPart - 12.) < .3 && abs(vN.x) > .93 && side > .15) k = uPal[10];
  if (abs(vPart - 13.) < .3 && (abs(vR.y + .545) < .012 || abs(vR.y + .58) < .012)) k = uPal[11];
  if (abs(vPart - 14.) < .3) {
    if (vN.y > .35 && vR.z > .01 && vR.z < .1 && abs(side - .078) < .022) k = fract(vR.z * 50.) > .5 ? uPal[6] : uPal[19];
    else if (abs(vR.z * .8 + vR.y + .85) < .016 || (vR.z < -.07 && vR.y > -.87)) k = uPal[19];
  }
  bool hair = abs(vPart - 2.) < .3 || abs(vPart - 9.) < .3;
  if (hair) {
    float s = vN.y + sin(vR.x * 90.) * .03;
    if (s > .7 && s < .84 && vN.z > -.25) k = vPart > 8. ? mix(k, vec3(1.), .35) : uPal[18];
  }
  diffuseColor.rgb = k;`;
/** One hard edge between light and shade, tinted by the ground's own lamps, and a rim of sky down his dark side. */
const SHADE = `
  float flat_ = step(5.5, vPart) * step(vPart, 8.5) + step(16.5, vPart) * step(vPart, 17.5);
  vec3 lamp = directionalLights[0].color, sky = hemisphereLights[0].skyColor;
  float lit = dot(reflectedLight.directDiffuse, vec3(PI)) / max(dot(diffuseColor.rgb, lamp), 1e-4);
  lit = max(smoothstep(.42, .58, lit), flat_);
  lamp = mix(vec3(1.), lamp / max(lamp.r, max(lamp.g, lamp.b)), .6);
  sky = mix(vec3(1.), sky / max(sky.r, max(sky.g, sky.b)), .6);
  vec3 dim = vPart < 1.5 || abs(vPart - 3.5) < .8 ? vec3(.6, .4, .42) : vec3(.4, .38, .58);
  outgoingLight = diffuseColor.rgb * mix(dim * sky, lamp * 1.06, lit);
  vec3 eye = normalize(vViewPosition);
  float away = -sign(directionalLights[0].direction.x + .001);
  outgoingLight += sky * (diffuseColor.rgb * .5 + .1) * step(.6, 1. - dot(normal, eye)) * step(.2, normal.x * away) * (1. - flat_);`;
function cloth(keep: Keep, kit: Kit, back: THREE.Texture, live: Shared) {
  // the ramp only says lit or not; SHADE picks the colours
  const steps = keep(new THREE.DataTexture(new Uint8Array(16).fill(255, 9), 16, 1, THREE.RedFormat));
  steps.needsUpdate = true;
  const m = keep(new THREE.MeshToonMaterial({ gradientMap: steps }));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, live, {
      uPal: { value: palette(kit) },
      uBack: { value: back },
      uKit: { value: V(kit.cut ?? 0, (kit.cut ?? 0) % 2, kit.captain ? 1 : 0) },
    });
    s.vertexShader =
      `${HEAD} uniform vec3 uPal[${PAL}]; varying vec3 vR, vPal, vN; varying float vPart;\n${s.vertexShader}`
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        vR = position; vN = normal; vPart = aMeta.x; vPal = uPal[int(aMeta.x + .5)];
        ${FOLD}`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
        // a lifted thigh pushes the shirt up: draw its hem over whatever is just in front of it
        if (position.y < .13 && position.y > -.1 && abs(position.x) < .22 && abs(aMeta.x - 10.5) < .6) {
          vec4 q = projectionMatrix * (mvPosition + vec4(0., 0., .08, 0.));
          gl_Position.z = q.z / q.w * gl_Position.w;
        }`,
        );
    s.fragmentShader =
      `varying vec3 vR, vPal, vN; varying float vPart; uniform sampler2D uBack; uniform vec3 uPal[${PAL}], uKit;\n${s.fragmentShader}`
        .replace("#include <color_fragment>", `#include <color_fragment>\n${PRINT}`)
        .replace("#include <opaque_fragment>", `${SHADE}\n#include <opaque_fragment>`);
  };
  return m;
}

const BONES = {
  spine: "spine001",
  chest: "spine003",
  neck: "spine004",
  head: "spine005",
  armL: "upper_armL",
  foreL: "forearmL",
  handL: "handL",
  armR: "upper_armR",
  foreR: "forearmR",
  handR: "handR",
  thighL: "thighL",
  shinL: "shinL",
  footL: "footL",
  toeL: "toeL",
  thighR: "thighR",
  shinR: "shinR",
  footR: "footR",
  toeR: "toeR",
};
type B = keyof typeof BONES;
/** Limb directions, in the body's own space: x to the viewer's right when he faces you, y up, z forwards. */
export type Pose = Partial<
  Record<
    "spine" | "head" | "armL" | "foreL" | "armR" | "foreR" | "thighL" | "shinL" | "thighR" | "shinR",
    THREE.Vector3
  >
>;
const NEXT: Record<string, B> = {
  spine: "chest",
  armL: "foreL",
  foreL: "handL",
  armR: "foreR",
  foreR: "handR",
  thighL: "shinL",
  shinL: "footL",
  thighR: "shinR",
  shinR: "footR",
};

/** Scratch, reused so eight men posed every frame leave no garbage. */
const [P1, P2, D] = [V(), V(), V()],
  [Q1, Q2, RQ] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

export class Footballer {
  /** Sits at the pelvis: move and tilt this. */
  root = new THREE.Group();
  private bones = {} as Record<B, THREE.Object3D>;
  private joints: THREE.Bone[];
  private back: THREE.CanvasTexture;
  private live: Shared = { uMood: { value: MOOD.calm }, uBlink: { value: 0 } };
  private lag = Math.random() * 4;
  constructor(kit: Kit, keep: Keep, q: number) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    this.back = keep(new THREE.CanvasTexture(c));
    this.back.colorSpace = THREE.SRGBColorSpace;
    this.back.anisotropy = 4;
    this.root.rotation.order = "YXZ";
    const o = new THREE.Group();
    // a tall man reads as tall: the gap from average is stretched a little
    o.scale.setScalar(THREE.MathUtils.clamp(1.03 + ((kit.cm ?? 181) - 181) * 0.0085, 0.92, 1.15));
    this.root.add(o);
    this.joints = SKELETON.map(([name]) => Object.assign(new THREE.Bone(), { name }));
    SKELETON.forEach(([name, parent], i) => {
      this.joints[i].position.copy(at(name));
      if (parent) {
        this.joints[i].position.sub(at(parent));
        this.joints[J[parent]].add(this.joints[i]);
      } else o.add(this.joints[i]);
    });
    for (const [k, n] of Object.entries(BONES)) this.bones[k as B] = this.joints[J[n]];
    const geo = keep(model(kit, q)),
      skeleton = keep(
        new THREE.Skeleton(
          this.joints,
          SKELETON.map(([n]) => new THREE.Matrix4().setPosition(at(n).negate())),
        ),
      ),
      ink = keep(new THREE.MeshBasicMaterial({ color: "#17131c", side: THREE.BackSide }));
    ink.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.live);
      // the line keeps its weight on the screen, however far off or giant he is; close up it stops growing
      s.vertexShader = `${HEAD}\n${s.vertexShader}`.replace(
        "#include <begin_vertex>",
        `float far = -(modelViewMatrix * vec4(0., 0., 0., 1.)).z / (projectionMatrix[1][1] * length(modelMatrix[1].xyz));
        vec3 transformed = position + normal * clamp(far * ${LINE}, .007, .03) * aMeta.z;
        ${FOLD} if (aMeta.z < .01) transformed = vec3(0., .8, 0.);`,
      );
    };
    // the man, and an ink line round him: the same body, a touch bigger, seen from the inside
    for (const mat of [cloth(keep, kit, this.back, this.live), ink]) {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.castShadow = mat !== ink;
      m.frustumCulled = false;
      o.add(m);
      m.bind(skeleton, new THREE.Matrix4());
    }
  }
  /** His face: calm, straining, or shouting for joy. */
  mood(m: "calm" | "effort" | "shout") {
    this.live.uMood.value = MOOD[m];
  }
  /** Eyes shut or open, until the next pose. */
  blink(shut: boolean) {
    this.live.uBlink.value = shut ? 1 : 0;
  }
  name(name: string, no: string, ink: string) {
    print(this.back, name, no, ink);
    // drawn now in the stand-in, and again when the comic letters have come
    document.fonts.load('40px "Protest Strike"').then(
      () => print(this.back, name, no, ink),
      () => undefined,
    );
  }
  /** World matrices are current whenever this runs, so read them as they are: climbing to the scene each time was the slow part. */
  private aim(b: THREE.Object3D, to: THREE.Object3D, dir: THREE.Vector3) {
    P1.setFromMatrixPosition(b.matrixWorld);
    P2.setFromMatrixPosition(to.matrixWorld).sub(P1).normalize();
    Q1.setFromUnitVectors(P2, dir);
    b.parent!.matrixWorld.decompose(P1, Q2, P2);
    b.quaternion.premultiply(Q2).premultiply(Q1).premultiply(Q2.invert());
    b.updateWorldMatrix(false, true);
  }
  /** Put every limb where the pose says; `hands` stretches both arms to a point in the world. */
  pose(p: Pose, hands?: THREE.Vector3, blend = 1) {
    for (const b of this.joints) b.quaternion.identity();
    this.live.uBlink.value = (performance.now() / 1000 + this.lag) % 3.9 < 0.13 ? 1 : 0;
    this.root.updateWorldMatrix(true, true);
    const rq = this.root.getWorldQuaternion(RQ);
    for (const k of ["spine", "thighL", "shinL", "thighR", "shinR", "armL", "foreL", "armR", "foreR"] as const) {
      const d = p[k];
      if (d) this.aim(this.bones[k], this.bones[NEXT[k]], D.copy(d).normalize().applyQuaternion(rq));
    }
    for (const s of ["L", "R"] as const) {
      // boots point forwards
      this.aim(
        this.bones[`foot${s}`],
        this.bones[`toe${s}`],
        D.set(s === "L" ? 0.2 : -0.2, -0.35, 1)
          .normalize()
          .applyQuaternion(rq),
      );
      if (!hands) continue;
      const a = this.bones[`arm${s}`],
        f = this.bones[`fore${s}`],
        h = this.bones[`hand${s}`],
        A = a.getWorldPosition(V()),
        E = f.getWorldPosition(V()),
        H = h.getWorldPosition(V()),
        l1 = A.distanceTo(E),
        l2 = E.distanceTo(H),
        t = H.clone().lerp(hands.clone().add(V(s === "L" ? 0.09 : -0.09).applyQuaternion(rq)), blend),
        d = t.clone().sub(A),
        len = Math.min(d.length(), (l1 + l2) * 0.995),
        n = d.normalize(),
        cos = THREE.MathUtils.clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1),
        pole = V(s === "L" ? 1 : -1, -0.6, 0.2).applyQuaternion(rq);
      pole.addScaledVector(n, -pole.dot(n)).normalize();
      this.aim(
        a,
        f,
        n
          .clone()
          .multiplyScalar(cos)
          .addScaledVector(pole, Math.sqrt(1 - cos * cos)),
      );
      this.aim(f, h, t.sub(f.getWorldPosition(V())).normalize());
    }
  }
  /** Lowest boot above the ground. */
  feet() {
    return Math.min(this.bones.footL.getWorldPosition(P1).y, this.bones.footR.getWorldPosition(P1).y) - 0.1;
  }
}

/** Hands back a maker of men: a coarser one on phones. */
export async function loadBodies(keep: Keep) {
  const q = matchMedia("(pointer: fine)").matches ? 1 : 0.7;
  return (kit: Kit) => new Footballer(kit, keep, q);
}

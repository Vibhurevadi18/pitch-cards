/* Our own five grounds as plain descriptions (the famous ones are in legends3d.ts); stadium3d.ts builds every one of them out of the same parts.
   Whatever stands behind the crowd is a painted card, so a whole village costs two draws. */
import { LX, LZ } from "../engine/kick";
import type { VenueId } from "../engine/rivals";

export type G2 = CanvasRenderingContext2D;
export type RGB = [number, number, number];
export type Seg = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const INK = "#171326",
  FONT = "'Saira Condensed', 'Arial Narrow', sans-serif",
  GOLD = "#ffd23f";

/** Puts a card on the ground: name, x, z, height in metres. */
export type Place = (
  name: string,
  x: number,
  z: number,
  h: number,
  /** `sway`: bends in the wind, or floats when below 0. `go`: drifts this far, then starts over */
  more?: { y?: number; sway?: number; go?: RGB; at?: number },
) => void;
export interface Venue {
  /** rows of people on the long sides, in the corners and behind the goals; then rows upstairs */
  rows: [number, number, number, number];
  /** first row: height, then how much each next one climbs, and metres between rows */
  step: [number, number, number];
  /** front wall, risers, treads */
  paint: [string, string, string];
  /** the big bowl: upper risers and treads, roof, its underside and its steel */
  bowl?: [string, string, string, string, string];
  /** the crowd's own colours, whoever is playing: this end and that */
  colours?: [string, string];
  /** how much light falls on painted scenery */
  dim?: number;
  /** night in neon: the two colours of the tubes, the pitch lines and the beams, left and right */
  neon?: [string, string];
  /** its own colours for those tubes; without them every night is cyan and magenta */
  tubes?: [string, string];
  /** a second ring of screens, hung under the roof */
  ring?: boolean;
  /** share of seats left empty */
  empty: number;
  night: boolean;
  /** colour at the horizon and overhead, linear; how starry */
  sky: [RGB, RGB, number];
  /** direction of the sun and its colour */
  sun?: [RGB, RGB];
  fog: [string, number, number];
  /** what far things fade to, and by how much */
  haze: [RGB, number];
  hemi: [string, string, number];
  /** key light: colour, power, where from */
  key: [string, number, RGB];
  /** crowd: brightness of the front and back rows, and the light's colour */
  fans: [number, number, RGB];
  turf: {
    /** GLSL: `band` (0..1) from p, a and aa */
    mow: string;
    dark: RGB;
    light: RGB;
    line: RGB;
    /** GLSL: `o`, the colour outside the boards, and touches on `g` */
    out: string;
    blades: number;
    /** brightness in the middle and far out */
    pool: [number, number];
    size: [number, number];
  };
  /** moving screens, or painted wood */
  led: boolean;
  says: [string, string, string][];
  cloth: string[];
  tifo: boolean;
  /** which side, how far along (metres from the middle), width, height of the foot, metres back */
  screens: [Seg, number, number, number, number][];
  masts: [number, number, number][];
  /** small roofs: side, from, to (0..1), colour, height */
  lids: [Seg, number, number, string, number][];
  /** every other sheet of those roofs */
  lidStripe: string;
  bunting?: boolean;
  cage?: boolean;
  snow?: boolean;
  /** far scenery, 4096 x 512, 13 px a metre, drawn twice round; its foot stands at `foot` metres */
  far?: { foot: number; draw: (g: G2, r: () => number) => void };
  /** cards on a 2048 x 1024 sheet: x, y, w, h, and the drawing in its own corner */
  cards: Record<string, [number, number, number, number, (g: G2) => void]>;
  place: (add: Place, r: () => number) => void;
}

const TAU = Math.PI * 2,
  // the horizon on the far scenery
  sea = (foot: number) => 512 - (6.6 - foot) * 13;
/** One inked shape. */
export const shape = (g: G2, fill: string, path: () => void, w = 9) => {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  if (!w) return;
  g.strokeStyle = INK;
  g.lineWidth = w;
  g.lineJoin = g.lineCap = "round";
  g.stroke();
};
export const poly =
  (g: G2, ...p: number[]) =>
  () => {
    g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.closePath();
  };
export const disc =
  (g: G2, x: number, y: number, a: number, b = a) =>
  (): void =>
    g.ellipse(x, y, a, b, 0, 0, TAU);
export const box =
  (g: G2, x: number, y: number, w: number, h: number, rad = 0) =>
  () =>
    g.roundRect(x, y, w, h, rad);
/** A ridge that meets itself again after one lap. */
const ridge = (g: G2, fill: string, top: number, waves: [number, number, number][]) =>
  shape(
    g,
    fill,
    () => {
      g.moveTo(0, 512);
      for (let x = 0; x <= 4096; x += 16)
        g.lineTo(x, top - waves.reduce((s, [n, a, o]) => s + a * Math.sin((x / 4096) * TAU * n + o), 0));
      g.lineTo(4096, 512);
    },
    0,
  );
const cloud = (g: G2, x: number, y: number, s: number, c: string, under: string) => {
  for (const [col, dy] of [
    [under, 8],
    [c, 0],
  ] as const)
    shape(
      g,
      col,
      () => {
        for (const [a, b, q] of [
          [-70, 0, 30],
          [-30, -22, 42],
          [22, -30, 50],
          [70, -4, 34],
        ]) {
          g.moveTo((x + a * s + q * s) | 0, y);
          g.arc(x + a * s, y + (b + dy) * s, q * s, 0, TAU);
        }
        g.rect(x - 80 * s, y + dy * s, 160 * s, 28 * s);
      },
      0,
    );
};
/** Leaves as overlapping balls, lit from one side. */
const bush = (g: G2, dark: string, mid: string, lit: string, balls: [number, number, number][]) => {
  for (const [x, y, q] of balls) shape(g, dark, disc(g, x, y, q), 16);
  for (const [x, y, q] of balls) shape(g, dark, disc(g, x, y, q), 0);
  for (const [x, y, q] of balls) shape(g, mid, disc(g, x - q * 0.12, y - q * 0.14, q * 0.82), 0);
  for (const [x, y, q] of balls) shape(g, lit, disc(g, x - q * 0.3, y - q * 0.36, q * 0.4), 0);
};
export const word = (g: G2, s: string, x: number, y: number, px: number, c: string) => {
  g.font = `800 ${px}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = c;
  g.fillText(s, x, y);
};
export const stripes = `float st = abs(fract(p.x / 6.) * 2. - 1.), band = smoothstep(.5 - aa, .5 + aa, st);`;

// ── a full house on a Sunday: everybody in the village is here, and so is the burger van
const park: Venue = {
  rows: [4, 3, 4, 0],
  step: [0.62, 0.44, 0.74],
  paint: ["#f3e3c0", "#7a5230", "#a87544"],
  empty: 0.03,
  night: false,
  sky: [[1, 0.52, 0.2], [0.22, 0.3, 0.62], 0],
  sun: [
    [-0.42, 0.16, -1],
    [1, 0.78, 0.36],
  ],
  fog: ["#f0b070", 60, 190],
  haze: [[0.95, 0.5, 0.24], 0.22],
  hemi: ["#ffe6cc", "#a08a48", 1.75],
  key: ["#ffdca6", 3, [-12, 14, 9]],
  fans: [1, 0.8, [1.1, 0.97, 0.82]],
  turf: {
    mow: `vec2 q = abs(fract(p / 8.) * 2. - 1.), s2 = smoothstep(vec2(.5 - aa), vec2(.5 + aa), q); float band = abs(s2.x - s2.y);`,
    dark: [0.07, 0.215, 0.032],
    light: [0.125, 0.33, 0.045],
    line: [0.94, 0.92, 0.84],
    // worn earth in front of the goals and along the ropes, long grass behind
    out: `vec3 o = mix(vec3(.13,.2,.035), vec3(.27,.17,.08), smoothstep(5., .5, out1));
      g = mix(g, vec3(.25,.16,.07), smoothstep(3.4, .4, length(vec2((a.x - ${LX - 0.8}) * 1.1, p.y * .8)) + bl * 1.2 - .6) * .75);`,
    blades: 1.1,
    pool: [1.05, 0.95],
    size: [240, 240],
  },
  led: false,
  says: [
    ["BURGERS AT HALF TIME", "#d7352b", "#fff4d6"],
    ["MIND THE DOG", "#ffd23f", INK],
    ["BRING YOUR OWN CHAIR", "#2457a6", "#ffffff"],
    ["RAFFLE TODAY", "#fff4d6", "#b3261e"],
    ["BALLER STREET", "#1f7a4d", "#ffffff"],
    ["BUY LOW", "#e8842a", INK],
  ],
  cloth: ["UP THE LANE", "MUM'S HERE", "THAT'S MY LAD", "GET IT WIDE", "HOOF IT", "OUR PITCH", "SING UP", "NO REFUNDS"],
  tifo: false,
  screens: [[0, 10.5, 4.6, 3.7, 3.9]],
  masts: [
    [-19, -LZ - 7, 9.4],
    [19, -LZ - 7, 9.4],
    [LX + 7, 9.5, 9],
    [-LX - 7, 9.5, 9],
  ],
  lids: [[0, 0.33, 0.62, "#c9402f", 4.3]],
  lidStripe: "#fff4d6",
  bunting: true,
  far: {
    foot: -1,
    draw(g, r) {
      for (let i = 0; i < 9; i++)
        cloud(g, 230 + i * 455, 120 + r() * 120, 0.7 + r() * 0.8, "rgba(255,226,178,.9)", "rgba(226,120,92,.75)");
      ridge(g, "#b9767c", 350, [
        [3, 34, 1],
        [7, 14, 2],
      ]);
      ridge(g, "#94703f", 384, [
        [4, 22, 0],
        [9, 9, 1],
      ]);
      ridge(g, "#6f7a2e", 414, [
        [5, 12, 3],
        [2, 10, 0],
      ]);
      for (let i = 0; i < 26; i++) {
        const x = 90 + i * 155 + r() * 60,
          y = 396 + r() * 20;
        if (i % 6 === 2) {
          shape(g, "#e6cfa0", box(g, x, y - 66, 30, 70), 3); // the church
          shape(g, "#7b4a52", poly(g, x - 5, y - 64, x + 15, y - 136, x + 35, y - 64), 3);
          shape(g, "#e6cfa0", box(g, x + 30, y - 34, 74, 38), 3);
          shape(g, "#7b4a52", poly(g, x + 26, y - 32, x + 44, y - 62, x + 94, y - 62, x + 110, y - 32), 3);
        } else {
          shape(g, i % 2 ? "#f0dcb4" : "#d9b48a", box(g, x, y - 28, 50, 34), 3);
          shape(
            g,
            i % 3 ? "#a8452f" : "#7b4a52",
            poly(g, x - 6, y - 26, x + 12, y - 52, x + 40, y - 52, x + 56, y - 26),
            3,
          );
          shape(g, "#ffd97a", box(g, x + 18, y - 18, 12, 11), 0);
        }
      }
      for (let i = 0; i < 90; i++)
        shape(g, i % 3 ? "#4d6326" : "#5f7a2b", disc(g, i * 46, 428 + r() * 10, 26 + r() * 16, 20 + r() * 12), 0);
      shape(g, "#5c7328", box(g, 0, 434, 4096, 78), 0);
    },
  },
  cards: {
    tree: [
      0,
      0,
      512,
      512,
      (g) => {
        shape(g, "#6b4226", poly(g, 226, 506, 236, 300, 278, 300, 290, 506));
        bush(g, "#3c5a22", "#5b7f2a", "#a9b53c", [
          [150, 270, 96],
          [360, 268, 100],
          [256, 330, 90],
          [180, 160, 96],
          [330, 150, 100],
          [256, 100, 84],
        ]);
      },
    ],
    autumn: [
      512,
      0,
      384,
      512,
      (g) => {
        shape(g, "#5d3a24", poly(g, 172, 506, 180, 330, 208, 330, 216, 506));
        bush(g, "#9a4a1c", "#d8782a", "#ffc04a", [
          [120, 300, 80],
          [264, 300, 82],
          [192, 350, 74],
          [130, 190, 78],
          [258, 184, 80],
          [192, 100, 80],
        ]);
      },
    ],
    van: [
      896,
      0,
      768,
      512,
      (g) => {
        for (const x of [170, 590]) {
          shape(g, "#25222f", disc(g, x, 446, 54));
          shape(g, "#d9dce6", disc(g, x, 446, 24), 6);
        }
        shape(g, "#fff4d6", box(g, 40, 196, 690, 240, 26), 12);
        shape(g, "#d7352b", box(g, 40, 372, 690, 64, 12), 8);
        shape(g, "#ffe08a", box(g, 90, 236, 390, 120), 9); // the hatch, two at work in it
        for (const [x, c] of [
          [190, "#c98a5e"],
          [360, "#8a5638"],
        ] as const) {
          shape(g, "#ffffff", box(g, x - 40, 312, 80, 48, 12), 6);
          shape(g, c, disc(g, x, 288, 28), 6);
          shape(g, "#ffffff", box(g, x - 28, 246, 56, 24, 8), 6);
        }
        for (let i = 0; i < 8; i++)
          shape(
            g,
            i % 2 ? "#fff4d6" : "#d7352b",
            poly(g, 84 + i * 50, 206, 134 + i * 50, 206, 128 + i * 52, 262, 74 + i * 52, 262),
            5,
          );
        shape(g, "#9fd2ea", box(g, 560, 228, 130, 92, 14), 9);
        word(g, "BURGERS", 286, 404, 58, "#fff4d6");
        // the burger on the roof is as big as the van
        shape(g, "#d98a35", () => {
          g.moveTo(150, 188);
          g.quadraticCurveTo(150, 150, 190, 150);
          g.lineTo(480, 150);
          g.quadraticCurveTo(520, 150, 520, 188);
          g.closePath();
        });
        shape(g, "#6b3520", box(g, 138, 118, 396, 40, 20));
        shape(g, "#ffd23f", poly(g, 140, 112, 530, 112, 470, 142, 420, 114, 330, 146, 250, 114, 190, 140));
        shape(g, "#5fae3a", box(g, 128, 94, 416, 24, 12));
        shape(g, "#eda03f", () => {
          g.moveTo(140, 96);
          g.bezierCurveTo(140, -18, 530, -18, 530, 96);
          g.closePath();
        });
        for (const [x, y] of [
          [230, 52],
          [300, 32],
          [370, 36],
          [440, 58],
          [335, 66],
          [270, 74],
        ])
          shape(g, "#fff2cf", disc(g, x, y, 11, 6), 0);
      },
    ],
    balloon: [
      1664,
      0,
      384,
      512,
      (g) => {
        for (const x of [140, 244])
          shape(g, INK, poly(g, x, 340, 192 + (x - 192) * 0.5, 440, 192 + (x - 192) * 0.5 + 4, 440, x + 4, 340), 3);
        shape(g, "#a8703c", box(g, 158, 434, 68, 56, 8));
        const skin = () => {
          g.moveTo(130, 350);
          g.bezierCurveTo(-60, 190, 30, 14, 192, 14);
          g.bezierCurveTo(354, 14, 444, 190, 254, 350);
          g.closePath();
        };
        shape(g, "#e5383b", skin);
        g.save();
        g.beginPath();
        skin();
        g.clip();
        shape(g, "#ffd23f", disc(g, 192, 180, 96, 230), 0);
        shape(g, "#fff4d6", disc(g, 192, 180, 40, 230), 0);
        shape(g, "rgba(120,20,60,.22)", box(g, 262, 0, 120, 360), 0);
        g.restore();
        shape(g, "rgba(0,0,0,0)", skin);
      },
    ],
    tent: [
      0,
      512,
      512,
      384,
      (g) => {
        for (const x of [60, 440]) shape(g, "#e8e2d0", box(g, x, 170, 14, 208), 6);
        shape(g, "#a87544", box(g, 70, 262, 374, 112), 9);
        word(g, "TEA + CAKE", 257, 318, 68, "#fff4d6");
        for (let i = 0; i < 6; i++)
          shape(g, i % 2 ? "#fff4d6" : "#2f8f9d", poly(g, 257, 16, 32 + i * 75, 172, 107 + i * 75, 172), 6);
        for (let i = 0; i < 6; i++)
          shape(g, i % 2 ? "#fff4d6" : "#2f8f9d", () => g.arc(69.5 + i * 75, 172, 37, 0, Math.PI), 6);
      },
    ],
  },
  place(add, r) {
    const z = -LZ - 9;
    add("van", -11.5, z + 1, 6.6);
    add("tent", 20.5, z + 1.6, 5);
    add("tent", -21, z + 1.4, 5);
    for (const [x, h] of [
      [-33, 9],
      [-26, 8],
      [-17, 7.6],
      [-3, 8.4],
      [3.5, 7.4],
      [15, 8.4],
      [26, 9],
      [33, 8],
    ])
      add(r() < 0.4 ? "autumn" : "tree", x, z - 3 - r() * 4, h, { sway: 1 });
    // behind the goals: this is what a phone looks at
    for (const k of [1, -1]) {
      add("van", k * (LX + 9), k > 0 ? 1 : -1, 6.8);
      for (const q of [-11, -7.2, 8, 12])
        add(r() < 0.5 ? "autumn" : "tree", k * (LX + 11 + r() * 3), q, 7 + r() * 2, { sway: 1 });
      add("tent", k * (LX + 8.6), 6.6, 4.4);
    }
    add("balloon", 3, -74, 14, { y: 7, sway: -0.8 });
    add("balloon", 34, -88, 9, { y: 13, sway: -0.6 });
    add("balloon", LX + 60, -34, 14, { y: 6, sway: -0.8 });
  },
};

// ── a hard court in a cage, forty floors up
const roof: Venue = {
  rows: [4, 0, 5, 0],
  step: [0.75, 0.52, 0.76],
  paint: ["#1c1230", "#2a1b46", "#45306b"],
  empty: 0.03,
  night: true,
  sky: [[0.42, 0.09, 0.3], [0.025, 0.012, 0.09], 0.5],
  fog: ["#3a1650", 60, 170],
  haze: [[0.16, 0.04, 0.2], 0.4],
  hemi: ["#ece0ff", "#6a5a9a", 1.8],
  key: ["#fff6f0", 2.6, [9, 20, 10]],
  fans: [0.85, 0.5, [1.08, 0.88, 1.12]],
  turf: {
    // painted zones, not mowing: both boxes and the centre circle
    mow: `float d2 = min(length(vec2(a.x - ${LX}.0, p.y)) - 6., length(p) - 3.), w2 = fwidth(d2), band = max(smoothstep(w2, -w2, d2), .2 * smoothstep(.5 - aa, .5 + aa, abs(fract((p.x + p.y) / 9.) * 2. - 1.)));`,
    dark: [0.04, 0.05, 0.17],
    light: [0.13, 0.2, 0.4],
    line: [1, 0.93, 0.55],
    out: `vec2 tile = abs(fract(p / 3.) - .5); vec3 o = vec3(.05,.04,.085) * (1. - .45 * smoothstep(.485, .495, max(tile.x, tile.y)));`,
    blades: 0.32,
    pool: [1.25, 0.8],
    size: [74, 54],
  },
  led: true,
  says: [
    ["BALLER STREET", "#ff2e88", "#ffffff"],
    ["NO BALLS OVER THE EDGE", "#0b0716", "#5df2ff"],
    ["DEADLINE NIGHT", "#5b2be0", "#ffffff"],
    ["%", "#0b0716", GOLD],
    ["WINNER STAYS ON", "#00b8d9", INK],
    ["FLOOR 40", GOLD, INK],
  ],
  cloth: [
    "WINNER STAYS ON",
    "NEXT!",
    "CAGE KINGS",
    "TOO HIGH TO MISS",
    "SOLD!",
    "NO ROOF NEEDED",
    "SING UP",
    "LAST LIFT DOWN",
  ],
  tifo: false,
  screens: [
    [0, 0, 6.4, 5, 5],
    [2, 0, 6, 5.7, 5],
    [6, 0, 6, 5.7, 5],
  ],
  masts: [
    [-LX - 2.4, -LZ - 1.8, 9.6],
    [LX + 2.4, -LZ - 1.8, 9.6],
    [-9, -LZ - 7, 10.6],
    [9, -LZ - 7, 10.6],
  ],
  lids: [],
  lidStripe: "",
  cage: true,
  far: {
    foot: -14,
    draw(g, r) {
      const lit = ["#ffd98a", "#ffb35c", "#8fe3ff", "#ff9fd2"];
      for (const [n, c, lo, hi, on] of [
        [44, "#4b1f5e", 130, 330, 0.22],
        [34, "#2c1444", 90, 250, 0.42],
      ] as const)
        for (let i = 0; i < n; i++) {
          const w = 4096 / n,
            x = i * w,
            top = 512 - 170 - lo - r() * (hi - lo) * 0.62;
          shape(g, c, box(g, x, top, w - 6, 512 - top), 0);
          if (r() < 0.4) shape(g, c, box(g, x + w * 0.42, top - 40, 6, 42), 0);
          for (let y = top + 10; y < 505; y += 13)
            for (let q = x + 8; q < x + w - 16; q += 13)
              if (r() < on) shape(g, lit[Math.floor(r() * 4)], box(g, q, y, 7, 7), 0);
        }
    },
  },
  cards: {
    // three towers with their signs, a tank, an airship
    ball: [
      0,
      0,
      512,
      1024,
      (g) => {
        tower(g, 512, 1024, 330, "#22123a", "#ffcf70", 3);
        g.shadowBlur = 40;
        for (const [q, c] of [
          [150, "#ff2e88"],
          [118, "#5df2ff"],
        ] as const) {
          g.strokeStyle = g.shadowColor = c;
          g.lineWidth = 16;
          g.beginPath();
          g.arc(256, 170, q, 0, TAU);
          g.stroke();
        }
        g.lineWidth = 12;
        g.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU - TAU / 4,
            b = a + TAU / 5;
          g.moveTo(256 + Math.cos(a) * 46, 170 + Math.sin(a) * 46);
          g.lineTo(256 + Math.cos(b) * 46, 170 + Math.sin(b) * 46);
          g.moveTo(256 + Math.cos(a) * 46, 170 + Math.sin(a) * 46);
          g.lineTo(256 + Math.cos(a) * 112, 170 + Math.sin(a) * 112);
        }
        g.stroke();
        g.shadowBlur = 0;
      },
    ],
    noodle: [
      512,
      0,
      384,
      1024,
      (g) => {
        tower(g, 384, 1024, 40, "#2d1a48", "#8fe3ff", 5);
        shape(g, "#0b0716", box(g, 96, 90, 192, 560, 20), 12);
        g.shadowBlur = 26;
        g.shadowColor = "#ffb020";
        "NOODLE".split("").forEach((c, i) => word(g, c, 192, 142 + i * 91, 104, "#ffd23f"));
        g.shadowBlur = 0;
      },
    ],
    late: [
      896,
      0,
      448,
      1024,
      (g) => {
        tower(g, 448, 1024, 250, "#1b1636", "#ff9fd2", 8);
        shape(g, "#0b0716", box(g, 14, 40, 420, 200, 20), 12);
        g.shadowBlur = 30;
        g.shadowColor = "#5df2ff";
        word(g, "OPEN", 224, 96, 110, "#b8fbff");
        g.shadowColor = "#ff2e88";
        word(g, "TILL LATE", 224, 192, 92, "#ff8fc0");
        g.shadowBlur = 0;
      },
    ],
    tank: [
      1344,
      0,
      384,
      512,
      (g) => {
        for (const x of [70, 180, 300]) shape(g, "#5a3f7d", box(g, x, 280, 18, 230), 7);
        shape(g, "#5a3f7d", poly(g, 76, 480, 300, 330, 312, 344, 88, 496), 6);
        shape(g, "#8a5a8f", box(g, 40, 110, 304, 186, 10), 11);
        shape(g, "#b277a6", box(g, 56, 118, 90, 170), 0);
        shape(g, "#5e3a70", poly(g, 24, 116, 192, 14, 360, 116), 11);
      },
    ],
    ship: [
      1344,
      512,
      704,
      320,
      (g) => {
        shape(g, "#ff2e88", poly(g, 60, 70, 20, 30, 20, 250, 60, 214, 160, 170));
        shape(g, "#6b5a86", box(g, 300, 254, 150, 48, 16));
        shape(g, "#d9cdf5", disc(g, 370, 142, 316, 122), 12);
        shape(
          g,
          "#a894d6",
          () => {
            g.ellipse(370, 142, 308, 114, 0, 0.12, Math.PI - 0.12);
            g.closePath();
          },
          0,
        );
        word(g, "BUY LOW", 372, 140, 104, "#2a0f52");
      },
    ],
  },
  place(add) {
    const z = -LZ - 24;
    for (const [n, x, dz, h, y] of [
      ["late", -45, 0, 30, -17],
      ["noodle", -30, -8, 32, -16],
      ["ball", -15, -4, 30, -16],
      ["late", 1, -22, 34, -17],
      ["noodle", 17, -6, 31, -17],
      ["ball", 32, -10, 32, -16],
      ["late", 47, 0, 30, -17],
    ] as const)
      add(n, x, z + dz, h, { y });
    add("tank", -20.5, -LZ - 8.5, 8);
    add("tank", 22, -LZ - 8.5, 8);
    for (const k of [1, -1]) {
      add("noodle", k * (LX + 25), -13, 36, { y: -14 });
      add("ball", k * (LX + 22), 9, 32, { y: -13 });
      add("late", k * (LX + 34), -1, 36, { y: -13 });
      add("tank", k * (LX + 9), -11.5, 7.6);
    }
    add("ship", -70, -76, 9, { y: 10.5, go: [140, 0, 0], at: 0.45 });
  },
};
function tower(g: G2, w: number, h: number, top: number, wall: string, light: string, seed: number) {
  shape(g, wall, box(g, 20, top, w - 40, h - top + 20), 12);
  shape(g, "rgba(255,120,200,.12)", box(g, 26, top + 6, 40, h), 0);
  for (let y = top + 30, j = 0; y < h - 20; y += 44, j++)
    for (let x = 78, i = 0; x < w - 60; x += 46, i++)
      shape(g, (i * 7 + j * 5 + i * j * seed) % 5 < 2 ? light : "#120a22", box(g, x, y, 26, 26), 0);
}

// ── noon by the sea, with a liner in to watch
const beach: Venue = {
  rows: [3, 0, 6, 0],
  step: [0.7, 0.46, 0.78],
  paint: ["#fff6e0", "#2f9fc4", "#ffe9b8"],
  empty: 0.04,
  night: false,
  sky: [[0.42, 0.78, 0.95], [0.04, 0.27, 0.78], 0],
  sun: [
    [0.55, 0.55, -1],
    [1, 0.95, 0.75],
  ],
  fog: ["#a9dcf0", 90, 260],
  haze: [[0.5, 0.8, 0.92], 0.14],
  hemi: ["#f2fbff", "#cbb98a", 1.9],
  key: ["#fff6de", 2.9, [8, 22, 7]],
  fans: [1.05, 0.92, [1.04, 1, 0.94]],
  turf: {
    mow: `float st = abs(fract((p.x + sin(p.y * .55) * 1.1) / 6.) * 2. - 1.), band = smoothstep(.5 - aa, .5 + aa, st);`,
    dark: [0.03, 0.23, 0.07],
    light: [0.075, 0.36, 0.09],
    line: [0.96, 0.97, 0.95],
    // sand, wet sand, foam that comes and goes, then open water
    out: `float shore = length(max(a - vec2(26., 14.), 0.)) - 15. - sin(p.x * .21) * 1.2 - sin(p.y * .17 + p.x * .06) + sin(uT * .8 + p.x * .05) * .7;
      vec3 o = mix(vec3(.72,.5,.25), vec3(.42,.27,.13), smoothstep(-2.2, -.4, shore));
      float chop = sin(p.x * .9 + uT * 1.1 + sin(p.y * .7)) * sin(p.y * 1.3 - uT * .9);
      vec3 w3 = mix(vec3(.06,.55,.6), vec3(.012,.2,.46), smoothstep(0., 22., shore)) + smoothstep(.75, 1., chop) * .22;
      o = mix(o, w3, smoothstep(-.1, .1, shore));
      o = mix(o, vec3(.9), smoothstep(.55, .3, abs(shore - .3)));`,
    blades: 0.9,
    pool: [1.08, 0.96],
    size: [240, 240],
  },
  led: false,
  says: [
    ["ICE CREAM, TWO SCOOPS", "#ff6f91", "#ffffff"],
    ["BALLER STREET", "#1477c9", "#ffffff"],
    ["NO SWIMMING IN BOOTS", "#fff6e0", "#1477c9"],
    ["BUY LOW", GOLD, INK],
    ["SUN CREAM ON?", "#ff8a2b", INK],
    ["DECKCHAIRS FOR HIRE", "#12a594", "#ffffff"],
  ],
  cloth: [
    "SUN'S OUT, GOALS OUT",
    "ALL ABOARD",
    "SAND IN MY BOOTS",
    "SOLD!",
    "SHELL YEAH",
    "ONE MORE BID",
    "SING UP",
    "TIDE'S IN, WE WIN",
  ],
  tifo: true,
  screens: [],
  masts: [],
  lids: [],
  lidStripe: "",
  bunting: true,
  far: {
    foot: -1,
    draw(g, r) {
      const h = sea(-1);
      for (let i = 0; i < 12; i++) cloud(g, 170 + i * 341, 150 + r() * 130, 0.8 + r() * 0.9, "#ffffff", "#b9dff0");
      shape(
        g,
        "#3a8fc0",
        () => {
          for (const x of [500, 2300]) g.ellipse(x, h, 260, 70, 0, Math.PI, 0);
        },
        0,
      );
      shape(
        g,
        "#2f8a5b",
        () => {
          for (const [x, w, t] of [
            [1300, 170, 78],
            [1450, 120, 46],
            [3300, 210, 92],
            [3480, 130, 50],
          ]) {
            g.moveTo(x - w, h);
            g.quadraticCurveTo(x - w * 0.3, h - t * 1.7, x + w, h);
          }
        },
        0,
      );
      const a = g.createLinearGradient(0, h, 0, 512);
      a.addColorStop(0, "#1b6fb8");
      a.addColorStop(1, "#1f7dbd");
      g.fillStyle = a;
      g.fillRect(0, h, 4096, 512 - h);
      for (let i = 0; i < 260; i++)
        shape(g, "rgba(200,240,255,.5)", box(g, r() * 4080, h + 4 + r() * 90, 12 + r() * 26, 2), 0);
    },
  },
  cards: {
    liner: [
      0,
      0,
      1408,
      512,
      (g) => {
        for (const x of [560, 740, 920]) {
          shape(g, "#e5383b", poly(g, x, 160, x + 16, 30, x + 116, 30, x + 108, 160), 11);
          shape(g, "#1c2340", poly(g, x + 16, 30, x + 116, 30, x + 113, 62, x + 12, 62), 8);
        }
        shape(g, "#ffffff", box(g, 330, 206, 860, 90, 14), 11);
        shape(g, "#ffffff", box(g, 420, 140, 640, 72, 14), 11);
        for (let i = 0; i < 17; i++) shape(g, "#4aa6d6", box(g, 362 + i * 48, 236, 28, 26, 5), 5);
        for (let i = 0; i < 12; i++) shape(g, "#4aa6d6", box(g, 448 + i * 50, 162, 28, 24, 5), 5);
        shape(g, "#16325c", poly(g, 40, 260, 180, 292, 1290, 292, 1390, 250, 1320, 500, 170, 500), 12);
        shape(g, "#e5383b", poly(g, 136, 454, 1335, 454, 1320, 500, 170, 500), 8);
        shape(g, "#ffd23f", poly(g, 62, 300, 1366, 300, 1362, 316, 68, 316), 0);
        for (let i = 0; i < 20; i++) shape(g, "#bfe9ff", disc(g, 230 + i * 53, 372, 13), 6);
        for (let i = 0; i < 26; i++) {
          shape(g, ["#ff6f91", "#ffd23f", "#12a594", "#ffffff"][i % 4], box(g, 214 + i * 40, 268, 24, 30, 6), 4);
          shape(g, i % 3 ? "#d99a6c" : "#8a5638", disc(g, 226 + i * 40, 256, 12), 4);
        }
      },
    ],
    palm: [
      1408,
      0,
      448,
      512,
      (g) => {
        shape(g, "#a87440", () => {
          g.moveTo(196, 506);
          g.quadraticCurveTo(260, 330, 206, 160);
          g.lineTo(236, 156);
          g.quadraticCurveTo(306, 330, 250, 506);
          g.closePath();
        });
        for (let i = 0; i < 6; i++)
          shape(g, "rgba(90,50,20,.45)", box(g, 216 + Math.sin(i * 0.6) * 18, 220 + i * 44, 34, 7), 0);
        const leaf = (dx: number, dy: number, c: string) =>
          shape(g, c, () => {
            g.moveTo(222, 160);
            g.quadraticCurveTo(222 + dx * 0.5, 160 + dy - 90, 222 + dx, 160 + dy);
            g.quadraticCurveTo(222 + dx * 0.45, 160 + dy - 26, 222, 160);
          });
        for (const [x, y] of [
          [-190, 90],
          [190, 96],
          [-120, 170],
          [130, 172],
        ])
          leaf(x, y, "#1d8a4b");
        for (const [x, y] of [
          [-205, 0],
          [208, 4],
          [-110, -92],
          [120, -88],
        ])
          leaf(x, y, "#37b45c");
        for (const [x, y] of [
          [204, 176],
          [240, 180],
          [222, 196],
        ])
          shape(g, "#7a4a24", disc(g, x, y, 18), 7);
      },
    ],
    shade: [
      0,
      512,
      384,
      384,
      (g) => {
        shape(g, "#fff6e0", box(g, 185, 90, 14, 288), 6);
        for (let i = 0; i < 6; i++)
          shape(
            g,
            i % 2 ? "#ffffff" : "#ff4f6d",
            () => {
              g.moveTo(192, 26);
              g.quadraticCurveTo(12 + i * 60 + (i < 3 ? -8 : 20), 60, 12 + i * 60, 170);
              g.lineTo(72 + i * 60, 170);
              g.quadraticCurveTo(72 + i * 60 + (i < 2 ? -8 : i > 2 ? 14 : 0), 60, 192, 26);
            },
            7,
          );
      },
    ],
    bar: [
      384,
      512,
      640,
      512,
      (g) => {
        for (const x of [70, 550]) shape(g, "#a87440", box(g, x, 210, 24, 296), 8);
        shape(g, "#5a3a22", box(g, 90, 230, 466, 130), 0);
        for (const [x, c, s] of [
          [210, "#c98a5e", "#ff6f91"],
          [410, "#8a5638", "#ffd23f"],
        ] as const) {
          shape(g, s, box(g, x - 44, 300, 88, 80, 16), 7);
          shape(g, c, disc(g, x, 272, 32), 7);
        }
        shape(g, "#e8b768", box(g, 50, 356, 546, 150, 8), 11);
        word(g, "COCONUTS", 323, 434, 112, "#7a3b12");
        shape(g, "#d9a441", poly(g, 10, 226, 150, 40, 490, 40, 630, 226), 12);
        for (let i = 0; i < 13; i++)
          shape(g, i % 2 ? "#c48a2e" : "#edc25e", poly(g, 14 + i * 47, 214, 62 + i * 47, 214, 38 + i * 47, 262), 6);
      },
    ],
    gull: [
      1024,
      512,
      256,
      128,
      (g) => {
        shape(g, "#ffffff", () => {
          g.moveTo(128, 84);
          g.quadraticCurveTo(70, 6, 10, 44);
          g.quadraticCurveTo(76, 44, 108, 98);
          g.quadraticCurveTo(128, 116, 148, 98);
          g.quadraticCurveTo(180, 44, 246, 44);
          g.quadraticCurveTo(186, 6, 128, 84);
        });
      },
    ],
    duck: [
      1280,
      512,
      512,
      512,
      (g) => {
        // a blow-up duck the size of a bus
        shape(
          g,
          "#ffd23f",
          () => {
            g.moveTo(40, 300);
            g.bezierCurveTo(60, 250, 120, 330, 210, 300);
            g.lineTo(440, 300);
            g.bezierCurveTo(500, 330, 470, 490, 330, 492);
            g.lineTo(180, 492);
            g.bezierCurveTo(70, 490, 30, 400, 40, 300);
          },
          13,
        );
        shape(g, "#f5b52a", disc(g, 230, 390, 92, 52), 9);
        shape(
          g,
          "#ff7a1f",
          () => {
            g.moveTo(420, 150);
            g.quadraticCurveTo(505, 150, 500, 190);
            g.quadraticCurveTo(450, 224, 412, 204);
            g.closePath();
          },
          10,
        );
        shape(g, "#ffd23f", disc(g, 336, 170, 118), 13);
        shape(g, "#ffffff", disc(g, 366, 140, 26), 7);
        shape(g, INK, disc(g, 372, 142, 13), 0);
        shape(g, "rgba(255,255,255,.55)", disc(g, 284, 104, 34, 18), 0);
      },
    ],
  },
  place(add, r) {
    const z = -LZ - 7.5;
    add("liner", 3, -52, 15.5, { y: 0.2, sway: -0.18 });
    for (const x of [-30, -24.5, -15, -6.5, 8, 16.5, 25, 31])
      add("palm", x + r() * 2, z - r() * 4, 8 + r() * 2.4, { sway: 2 });
    add("bar", -19.5, z + 0.6, 6, { y: 1 });
    add("bar", 21, z + 0.6, 6, { y: 1 });
    for (const x of [-11, -3, 2.5, 12]) add("shade", x, z + 1.2, 4.2);
    for (const k of [1, -1]) {
      add("duck", k * (LX + 12.5), k * 1.5, 9.5, { y: 0.8, sway: -0.12 });
      for (const q of [-12, -8.5, 9.5, 12.5]) add("palm", k * (LX + 9.5 + r() * 2), q, 9 + r() * 2, { sway: 2 });
      add("shade", k * (LX + 3.6), -LZ - 3.4, 4);
    }
    for (let i = 0; i < 5; i++)
      add("gull", -50, -30 - i * 7, 1.1, { y: 11 + (i % 3) * 1.6, go: [100, 1, 0], at: i * 0.21 });
  },
};

// ── high in the mountains, the pitch swept just in time
const snow: Venue = {
  rows: [5, 4, 5, 0],
  step: [0.85, 0.5, 0.76],
  paint: ["#6b4128", "#7d5030", "#eef6ff"],
  empty: 0.03,
  night: false,
  sky: [[0.98, 0.62, 0.55], [0.13, 0.3, 0.68], 0],
  fog: ["#c3d3ec", 70, 200],
  haze: [[0.6, 0.72, 0.92], 0.25],
  hemi: ["#e6f0ff", "#b8c8e0", 1.95],
  key: ["#ffe9dc", 2.5, [-10, 18, 9]],
  fans: [0.95, 0.75, [0.96, 1, 1.08]],
  turf: {
    mow: `vec2 dg = vec2(p.x + p.y, p.x - p.y) / 9., q = abs(fract(dg) * 2. - 1.), s2 = smoothstep(vec2(.5 - aa), vec2(.5 + aa), q); float band = abs(s2.x - s2.y);`,
    dark: [0.05, 0.19, 0.035],
    light: [0.08, 0.27, 0.05],
    line: [1, 0.27, 0.02],
    // swept snow heaped along the boards; a dusting has blown back over the edges
    out: `vec3 o = vec3(.62,.74,.92) * (.86 + .14 * sin(p.x * .7 + sin(p.y * .9) * 2.));
      float drift = sin(p.x * .8 + sin(p.y * 1.1) * 1.7) * sin(p.y * .9 + p.x * .3) * .5 + bl - .5;
      g = mix(g, vec3(.55,.68,.84), smoothstep(-1.9, .5, out1 + drift * 1.8) * .55);`,
    blades: 0.8,
    pool: [1.06, 0.92],
    size: [240, 240],
  },
  led: true,
  says: [
    ["HOT CHOCOLATE HERE", "#7a3b1e", "#fff4d6"],
    ["%", "#0d1f3d", GOLD],
    ["BALLER STREET", "#1477c9", "#ffffff"],
    ["DO NOT EAT THE PITCH", "#ffffff", "#c2261f"],
    ["BUY LOW", "#c2261f", "#ffffff"],
    ["LAST LIFT AT FIVE", GOLD, INK],
  ],
  cloth: [
    "WARM UP BY SINGING",
    "SNOW WAY PAST",
    "THE COLD END",
    "SOLD!",
    "TWO PAIRS OF SOCKS",
    "ICE IN OUR VEINS",
    "SING UP",
    "NO REFUNDS",
  ],
  tifo: false,
  screens: [[0, 14.2, 5, 5.2, 4.6]],
  masts: [],
  lids: [[0, 0.2, 0.52, "#eef6ff", 5.7]],
  lidStripe: "#cbdcf3",
  snow: true,
  far: {
    foot: -1,
    draw(g, r) {
      for (const [n, base, tall, rock, shade, cap] of [
        [9, 400, 280, "#8fa5d6", "#7a8fc6", "#ffd9d6"],
        [12, 430, 220, "#6079b0", "#4c6399", "#ffffff"],
      ] as const)
        for (let i = 0; i < n; i++) {
          const w = 4096 / n,
            x = (i + 0.5) * w + (r() - 0.5) * 40,
            t = base - tall * (0.6 + r() * 0.42),
            q = Math.min(w * 0.72, x, 4096 - x) + 2,
            h = 470 - t,
            side = (k: number, f: number) => [x + k * q * f, t + h * f];
          shape(g, rock, poly(g, x, t, x + q, 470, x - q, 470), 0);
          shape(g, shade, poly(g, x, t, x + q, 470, x + q * 0.12, 470, x + q * 0.2, t + h * 0.5), 0);
          shape(
            g,
            cap,
            poly(
              g,
              x,
              t,
              ...side(1, 0.42),
              x + q * 0.24,
              t + h * 0.3,
              x + q * 0.1,
              t + h * 0.46,
              x - q * 0.1,
              t + h * 0.3,
              x - q * 0.24,
              t + h * 0.47,
              ...side(-1, 0.36),
            ),
            0,
          );
        }
      ridge(g, "#dbe8fa", 440, [
        [4, 14, 0],
        [9, 6, 1],
      ]);
      for (let i = 0; i < 150; i++) {
        const x = 14 + i * 27.2,
          y = 452 + r() * 22,
          s = 26 + r() * 26;
        shape(g, i % 3 ? "#2f5a62" : "#3d6e70", poly(g, x, y - s * 1.7, x + s * 0.48, y, x - s * 0.48, y), 0);
      }
      shape(g, "#dbe8fa", box(g, 0, 468, 4096, 44), 0);
    },
  },
  cards: {
    pine: [
      0,
      0,
      384,
      512,
      (g) => {
        shape(g, "#5d3a24", box(g, 172, 440, 40, 68), 9);
        for (const [y, w] of [
          [456, 176],
          [350, 142],
          [248, 106],
          [156, 72],
        ]) {
          shape(
            g,
            "#2a6b5c",
            poly(g, 192, y - 150, 192 + w, y, 192 + w * 0.4, y - 14, 192, y + 6, 192 - w * 0.4, y - 14, 192 - w, y),
            11,
          );
          shape(
            g,
            "#f4faff",
            poly(
              g,
              192,
              y - 146,
              192 + w * 0.62,
              y - 54,
              192 + w * 0.28,
              y - 64,
              192,
              y - 40,
              192 - w * 0.34,
              y - 66,
              192 - w * 0.62,
              y - 54,
            ),
            0,
          );
        }
      },
    ],
    cabin: [
      384,
      0,
      768,
      512,
      (g) => {
        shape(g, "#7a4a2a", box(g, 90, 236, 590, 270), 12);
        for (let i = 1; i < 6; i++) shape(g, "#5d3620", box(g, 96, 236 + i * 45, 578, 7), 0);
        for (const x of [150, 500]) {
          shape(g, "#ffd36b", box(g, x, 290, 120, 100, 8), 12);
          shape(g, "#5d3620", box(g, x + 55, 292, 9, 96), 0);
          shape(g, "#5d3620", box(g, x + 2, 336, 116, 9), 0);
        }
        shape(g, "#c2261f", box(g, 328, 306, 110, 200, 10), 11);
        shape(g, "#8d8d96", box(g, 540, 40, 74, 130), 11);
        shape(g, "#f4faff", box(g, 528, 26, 98, 36, 16), 9);
        shape(g, "#f4faff", poly(g, 24, 270, 60, 230, 384, 60, 708, 230, 744, 270, 700, 286, 384, 126, 68, 286), 13);
        word(g, "HOT CHOC", 384, 246, 74, "#ffe9b8");
      },
    ],
    man: [
      1152,
      0,
      448,
      512,
      (g) => {
        // the snowman the village builds every winter
        for (const [a, b, c, d] of [
          [110, 270, 10, 190],
          [338, 270, 438, 176],
        ]) {
          g.strokeStyle = "#5d3a24";
          g.lineWidth = 15;
          g.beginPath();
          g.moveTo(a, b);
          g.lineTo(c, d);
          g.stroke();
        }
        for (const [y, q] of [
          [404, 104],
          [268, 82],
          [152, 64],
        ]) {
          shape(g, "#ffffff", disc(g, 224, y, q * 1.12, q), 13);
          shape(
            g,
            "#cfe0f5",
            () => {
              g.ellipse(224, y, q * 1.04, q * 0.92, 0, -0.5, 1.7);
              g.quadraticCurveTo(224 + q * 0.6, y + q * 0.5, 224 + q * 0.9, y - q * 0.44);
            },
            0,
          );
        }
        for (const y of [250, 296, 372]) shape(g, INK, disc(g, 224, y, 11), 0);
        for (const x of [198, 250]) shape(g, INK, disc(g, x, 138, 9), 0);
        shape(g, "#ff7a1f", poly(g, 222, 150, 312, 168, 222, 174), 7);
        shape(g, "#c2261f", box(g, 148, 198, 152, 32, 14), 9);
        shape(g, "#c2261f", poly(g, 262, 222, 306, 226, 298, 320, 258, 316), 9);
        shape(g, "#1c2340", box(g, 134, 84, 180, 22, 8), 9);
        shape(g, "#1c2340", box(g, 168, 10, 112, 78, 8), 9);
        shape(g, GOLD, box(g, 170, 64, 108, 18), 0);
      },
    ],
    car: [
      1600,
      0,
      320,
      384,
      (g) => {
        shape(g, INK, box(g, 155, 0, 10, 130), 0);
        shape(g, "#c2261f", box(g, 24, 124, 272, 236, 34), 13);
        shape(g, "#bfe9ff", box(g, 48, 160, 224, 96, 14), 10);
        for (const [x, c] of [
          [100, "#d99a6c"],
          [160, "#8a5638"],
          [220, "#f2c49d"],
        ] as const) {
          shape(g, c, disc(g, x, 214, 22), 6);
          shape(g, GOLD, () => g.arc(x, 206, 23, Math.PI, 0), 6);
        }
        shape(g, "#fff4d6", box(g, 30, 284, 260, 24), 0);
        shape(g, "#f4faff", box(g, 14, 104, 292, 34, 17), 9);
      },
    ],
  },
  place(add, r) {
    const z = -LZ - 9;
    for (const x of [-34, -29, -25, 8, 11, 19.5, 24, 28, 34])
      add("pine", x + r(), z - r() * 5, 8 + r() * 3, { sway: 0.5 });
    add("cabin", -17, z - 2.5, 9.4);
    add("man", 1.6, z + 0.6, 9.8);
    for (const k of [1, -1]) {
      add("man", k * (LX + 10.5), 0, 11);
      for (const q of [-13, -9, -6, 6.4, 9.6, 13]) add("pine", k * (LX + 11 + r() * 3), q, 9 + r() * 3, { sway: 0.5 });
      add("cabin", k * (LX + 14), -16.5, 9);
    }
    // cable cars up to the peak
    for (let i = 0; i < 4; i++) add("car", -46, -40, 4.2, { y: 7, go: [92, 9, 0], at: i / 4 });
  },
};

// ── the one everybody dreams of
export const arena: Venue = {
  rows: [6, 6, 6, 11],
  step: [1.15, 0.46, 0.78],
  paint: ["#10183a", "#141c40", "#26315f"],
  empty: 0.025,
  night: true,
  sky: [[0.1, 0.09, 0.3], [0.008, 0.016, 0.07], 1],
  fog: ["#101a3c", 45, 140],
  haze: [[0.035, 0.06, 0.16], 0.55],
  hemi: ["#dbe7ff", "#6f9a5a", 1.75],
  key: ["#fffaf0", 2.6, [11, 20, 9]],
  fans: [0.7, 0.3, [0.88, 0.94, 1.12]],
  turf: {
    mow: stripes,
    dark: [0.03, 0.165, 0.045],
    light: [0.058, 0.262, 0.058],
    line: [0.86, 0.9, 0.88],
    out: `vec3 o = vec3(.016,.075,.05);
      g = mix(g, vec3(.15,.16,.06), smoothstep(3., .3, length(vec2((a.x - ${LX - 0.8}) * 1.3, p.y * .9))) * .35);`,
    blades: 1,
    pool: [1.3, 0.62],
    size: [96, 76],
  },
  led: true,
  says: [
    ["BALLER STREET", "#0b2fd6", "#ffffff"],
    ["%", "#05070f", GOLD],
    ["BUY LOW", GOLD, INK],
    ["SIGN HIM UP", "#e5243f", "#ffffff"],
    ["%", "#05070f", GOLD],
    ["GOING, GOING, GONE", "#0fae83", "#04231b"],
  ],
  cloth: [
    "HERE FOR THE GOALS",
    "SOLD!",
    "THE 12TH MAN",
    "90 MINUTES OF NOISE",
    "ONE MORE BID",
    "WE SIGNED A LEGEND",
    "SING UP",
    "NO REFUNDS",
  ],
  tifo: true,
  screens: [
    [0, -12.5, 7.4, 5.75, 4.5],
    [0, 12.5, 7.4, 5.75, 4.5],
    [2, 0, 8.2, 5.75, 4.5],
    [6, 0, 8.2, 5.75, 4.5],
  ],
  masts: [],
  lids: [],
  lidStripe: "",
  cards: {
    cup: [
      0,
      0,
      512,
      640,
      (g) => {
        for (const k of [1, -1])
          for (const [w, c] of [
            [52, INK],
            [30, "#ffb91f"],
          ] as const) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(256 + k * 130, 110);
            g.bezierCurveTo(256 + k * 260, 90, 256 + k * 240, 300, 256 + k * 90, 300);
            g.stroke();
          }
        shape(g, "#1c2340", box(g, 126, 548, 260, 86, 12), 13);
        word(g, "THE CUP", 256, 594, 66, GOLD);
        shape(g, "#e89a12", poly(g, 226, 370, 286, 370, 300, 500, 350, 548, 162, 548, 212, 500), 13);
        const bowl = () => {
          g.moveTo(108, 46);
          g.lineTo(404, 46);
          g.bezierCurveTo(404, 260, 350, 380, 256, 384);
          g.bezierCurveTo(162, 380, 108, 260, 108, 46);
        };
        shape(g, GOLD, bowl, 14);
        g.save();
        g.beginPath();
        bowl();
        g.clip();
        shape(g, "#fff3b0", box(g, 142, 40, 40, 300, 20), 0);
        shape(g, "#e89a12", box(g, 330, 40, 90, 350), 0);
        g.restore();
        shape(g, "#fff3b0", box(g, 92, 28, 328, 36, 18), 12);
      },
    ],
  },
  // on the lip of the top tier, between the screens
  place: (add) => add("cup", 0, -LZ - 2.6 - 4.2, 5.2, { y: 5.9 }),
};

export const OURS: Record<VenueId, Venue> = { park, roof, beach, snow, arena };

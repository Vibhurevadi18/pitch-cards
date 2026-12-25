/* The famous grounds: our big bowl in each one's colours, songs and landmark. Written in daylight; `lit` turns any
   ground, ours too, into day or night. */
import { darkAt, type GroundId, type LegendId } from "../engine/rivals";
import {
  arena,
  box,
  disc,
  GOLD,
  INK,
  OURS,
  poly,
  shape,
  stripes,
  word,
  type G2,
  type RGB,
  type Venue,
} from "./venues3d";

const mix = (hex: string, to: string, k: number) => {
  const n = [hex, to].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  return `#${n[0]
    .map((a, i) =>
      Math.round(a + (n[1][i] - a) * k)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};
const SUN: Pick<Venue, "night" | "sky" | "sun" | "fog" | "haze" | "hemi" | "key" | "fans" | "dim"> = {
  night: false,
  sky: [[0.42, 0.72, 0.95], [0.04, 0.24, 0.72], 0],
  sun: [
    [0.5, 0.5, -1],
    [1, 0.95, 0.75],
  ],
  fog: ["#b9dcf2", 70, 220],
  haze: [[0.5, 0.74, 0.92], 0.14],
  hemi: ["#f4fbff", "#a9b98a", 1.9],
  key: ["#fff6de", 2.9, [8, 22, 7]],
  fans: [1.05, 0.82, [1.03, 1, 0.95]],
  dim: 1,
};
// after dark every ground goes cyberpunk: cyan and magenta tubes over violet stands
const MOON = {
  night: true,
  neon: ["#12e6ff", "#ff2bd0"],
  sky: [[0.62, 0.06, 0.5], [0.02, 0.012, 0.11], 1],
  sun: undefined,
  fog: ["#2a0f52", 60, 180],
  haze: [[0.16, 0.03, 0.3], 0.5],
  hemi: ["#d9ccff", "#7a5cc0", 1.5],
  key: ["#e6f4ff", 2.4, arena.key[2]],
  fans: [0.8, 0.42, [1, 0.84, 1.3]],
  dim: 0.5,
} satisfies Partial<Venue>;
/** A ground by day or by night. */
export function lit(id: GroundId, night: boolean): Venue {
  const v = ALL[id];
  // as it was drawn; the rooftop was born neon
  if (!(id in LEGENDARY) && night === darkAt(id) && id !== "arena") return v;
  const paint = (cs: string[]) =>
    cs.map((c) => (night ? mix(c, "#12082e", v.night ? 0.3 : 0.62) : v.night ? mix(c, "#cfe0f2", 0.42) : c));
  return {
    ...v,
    ...(night ? { ...MOON, neon: v.tubes ?? MOON.neon } : SUN),
    paint: paint(v.paint) as Venue["paint"],
    bowl: v.bowl && (paint(v.bowl) as Venue["bowl"]),
    lids: v.lids.map(([s, a, b, c, y]) => [s, a, b, paint([c])[0], y]),
    lidStripe: v.lidStripe && paint([v.lidStripe])[0],
    turf: {
      ...v.turf,
      // indigo, so shirts of every colour stand out on it
      ...(night && {
        dark: [0.022, 0.018, 0.095] as RGB,
        light: [0.045, 0.034, 0.17] as RGB,
        line: [0.9, 0.95, 1] as RGB,
      }),
      pool: night ? [1.02, 0.42] : [1.2, 1.05],
      // afternoon sun: the big roof throws its shadow across the far side
      out: v.turf.out + (night || !v.rows[3] ? "" : "g *= mix(.5, 1., smoothstep(-.25, .25, p.y + 4.5 + p.x * .16));"),
    },
  };
}

type Card = Venue["cards"][string];
/** A big painted sign for the lip of the top tier: 1600 x 400. */
const sign = (text: string, bg: string, fg: string, edge = fg): Card => [
  0,
  0,
  1600,
  400,
  (g) => {
    shape(g, bg, box(g, 20, 30, 1560, 340, 40), 18);
    g.strokeStyle = edge;
    g.lineWidth = 12;
    g.beginPath();
    box(g, 48, 58, 1504, 284, 26)();
    g.stroke();
    let px = 230;
    do word(g, text, 800, -900, px, fg);
    while (g.measureText(text).width > 1400 && (px -= 6));
    word(g, text, 800, 208, px, fg);
  },
];
const at = (w: number, h: number, draw: (g: G2) => void): Card => [0, 420, w, h, draw];
/** The cup with the big ears: 512 x 600. */
const bigEars = (g: G2) => {
  for (const k of [1, -1])
    for (const [w, c] of [
      [62, INK],
      [36, "#dfe6f2"],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(256 + k * 104, 84);
      g.bezierCurveTo(256 + k * 280, 20, 256 + k * 250, 330, 256 + k * 84, 390);
      g.stroke();
    }
  const body = () => {
    g.moveTo(140, 40);
    g.lineTo(372, 40);
    g.bezierCurveTo(350, 180, 400, 330, 316, 450);
    g.lineTo(336, 580);
    g.lineTo(176, 580);
    g.lineTo(196, 450);
    g.bezierCurveTo(112, 330, 162, 180, 140, 40);
  };
  shape(g, "#dfe6f2", body, 14);
  shape(g, "#ffffff", box(g, 178, 90, 34, 260, 17), 0);
  shape(g, "#9fb0c9", box(g, 312, 90, 26, 270, 13), 0);
  shape(g, "#ffffff", box(g, 122, 22, 268, 36, 18), 12);
};
type Spec = {
  /** crowd at this end and that; seats; roof */
  fans: [string, string];
  seats: string;
  roof: string;
  steel?: string;
  rows?: Venue["rows"];
  climb?: number;
  mow?: string;
  grass?: [RGB, RGB];
  boards: [string, string, string][];
  songs: string[];
  cards: Venue["cards"];
  place: Venue["place"];
  tubes?: Venue["tubes"];
  ring?: boolean;
};
const legend = (o: Spec): Venue => ({
  ...arena,
  ...SUN,
  rows: o.rows ?? arena.rows,
  step: [1.15, o.climb ?? 0.46, 0.78],
  paint: [mix(o.seats, "#ffffff", 0.12), mix(o.seats, INK, 0.35), o.seats],
  bowl: [mix(o.seats, INK, 0.35), o.seats, o.roof, mix(o.roof, INK, 0.45), o.steel ?? mix(o.roof, "#ffffff", 0.4)],
  colours: o.fans,
  turf: {
    ...arena.turf,
    mow: o.mow ?? stripes,
    dark: o.grass?.[0] ?? [0.04, 0.2, 0.05],
    light: o.grass?.[1] ?? [0.075, 0.31, 0.07],
    line: [0.93, 0.95, 0.93],
  },
  says: [
    o.boards[0],
    ["%", "#05070f", GOLD],
    ["BALLER STREET", "#0b2fd6", "#ffffff"],
    o.boards[1],
    ["%", "#05070f", GOLD],
    o.boards[2],
  ],
  cloth: o.songs,
  cards: o.cards,
  place: o.place,
  tubes: o.tubes,
  ring: o.ring,
});
const Z = arena.place, // the lip between the two screens
  // where the cup stands in the arena, read off it so there is one number
  lip = (() => {
    let z = 0;
    Z((_, __, q) => (z = q), Math.random);
    return z;
  })(),
  Y = 5.9,
  checks = `vec2 q = abs(fract(p / 6.) * 2. - 1.), s2 = smoothstep(vec2(.5 - aa), vec2(.5 + aa), q); float band = abs(s2.x - s2.y);`,
  slant = `float st = abs(fract((p.x + p.y) / 9.) * 2. - 1.), band = smoothstep(.5 - aa, .5 + aa, st);`,
  diamonds = `vec2 q = abs(fract(vec2(p.x + p.y, p.x - p.y) / 11.) * 2. - 1.), s2 = smoothstep(vec2(.5 - aa), vec2(.5 + aa), q); float band = abs(s2.x - s2.y);`,
  rings = `float band = smoothstep(.5 - aa, .5 + aa, abs(fract(length(p) / 6.) * 2. - 1.));`;

const LEGENDARY: Record<LegendId, Venue> = {
  bernabeu: legend({
    fans: ["#ffffff", "#8d7ad6"],
    seats: "#2f56b5",
    roof: "#d8dee9",
    rows: [6, 6, 6, 12],
    tubes: ["#ffd98a", "#8f5bff"],
    ring: true,
    mow: diamonds,
    boards: [
      ["SANTIAGO BERNABÉU", "#ffffff", "#2a2766"],
      ["HALA MADRID", "#5a3fb0", "#ffffff"],
      ["90 MINUTES IS A LONG TIME", GOLD, INK],
    ],
    songs: [
      "HALA MADRID",
      "Y NADA MÁS",
      "KINGS OF EUROPE",
      "90 MINUTI",
      "UN, DOS, TRES",
      "COMEBACK CITY",
      "VAMOS",
      "SOLD!",
    ],
    cards: {
      // fifteen European Cups, counted out under the name
      sign: [
        0,
        0,
        1600,
        400,
        (g) => {
          shape(g, "#ffffff", box(g, 20, 20, 1560, 360, 44), 18);
          shape(g, "#2a2766", box(g, 46, 236, 1508, 120, 24), 0);
          g.strokeStyle = GOLD;
          g.lineWidth = 12;
          g.beginPath();
          box(g, 46, 46, 1508, 310, 28)();
          g.stroke();
          word(g, "HALA MADRID", 800, 148, 176, "#2a2766");
          for (let i = 0; i < 15; i++) {
            g.save();
            g.translate(94 + i * 96, 242);
            g.scale(0.17, 0.17);
            bigEars(g);
            g.restore();
          }
        },
      ],
      cup: at(512, 600, bigEars),
      crown: [
        520,
        420,
        640,
        360,
        (g) => {
          shape(g, GOLD, poly(g, 90, 330, 40, 96, 190, 210, 320, 40, 450, 210, 600, 96, 550, 330), 18);
          shape(g, "#fff3c4", poly(g, 136, 268, 110, 186, 196, 250, 320, 122, 330, 268), 0);
          shape(g, "#7b4dff", box(g, 84, 276, 472, 62, 14), 16);
          for (const [x, y] of [
            [40, 92],
            [320, 38],
            [600, 92],
          ])
            shape(g, "#ffffff", disc(g, x, y, 26), 13);
          for (const x of [190, 320, 450]) shape(g, "#ffffff", disc(g, x, 307, 15), 7);
        },
      ],
    },
    place(add) {
      add("sign", 0, lip, 3.4, { y: Y + 0.1 });
      add("crown", 0, lip, 1.7, { y: Y + 3.45 });
      for (const x of [-22, -18.4, 18.4, 22]) add("cup", x, lip + 0.6, 4.4, { y: Y - 0.2 });
    },
  }),
  campnou: legend({
    fans: ["#1f4fb8", "#c01f45"],
    seats: "#b51f42",
    roof: "#5c6b86",
    rows: [6, 6, 6, 13],
    mow: checks,
    boards: [
      ["CAMP NOU", "#a50044", "#ffd23f"],
      ["MÉS QUE UN CLUB", "#004d98", "#ffd23f"],
      ["TIKI-TAKA SPOKEN HERE", GOLD, "#7a1030"],
    ],
    songs: [
      "VISCA BARÇA",
      "TOTS UNITS FEM FORÇA",
      "BARÇA! BARÇA! BARÇA!",
      "ONE MORE PASS",
      "TIKI-TAKA",
      "LA MASIA",
      "CULERS",
      "SOLD!",
    ],
    cards: {
      // the seats that spell it out
      sign: [
        0,
        0,
        1600,
        400,
        (g) => {
          for (let i = 0; i < 10; i++) shape(g, i % 2 ? "#a50044" : "#004d98", box(g, 20 + i * 156, 24, 156, 352), 0);
          g.strokeStyle = INK;
          g.lineWidth = 18;
          g.strokeRect(20, 24, 1560, 352);
          for (const [dy, c] of [
            [8, INK],
            [0, "#ffd23f"],
          ] as const)
            word(g, "MÉS QUE UN CLUB", 800, 208 + dy, 210, c);
        },
      ],
    },
    place(add) {
      add("sign", 0, lip, 4.1, { y: Y + 0.1 });
    },
  }),
  oldtrafford: legend({
    fans: ["#d81f2a", "#f4f4f4"],
    seats: "#c4202b",
    roof: "#eef1f5",
    steel: "#ffffff",
    boards: [
      ["OLD TRAFFORD", "#c4202b", "#ffffff"],
      ["THEATRE OF DREAMS", "#111318", GOLD],
      ["FERGIE TIME", GOLD, INK],
    ],
    songs: [
      "GLORY GLORY",
      "STRETFORD END",
      "UNITED! UNITED!",
      "FERGIE TIME",
      "HE'S RED",
      "TAKE ME HOME",
      "KEEP THE RED FLAG FLYING",
      "SOLD!",
    ],
    cards: {
      sign: sign("THEATRE OF DREAMS", "#c4202b", "#ffffff", GOLD),
      clock: at(420, 420, (g) => {
        shape(g, "#111318", box(g, 14, 14, 392, 392, 40), 14);
        shape(g, "#ffffff", disc(g, 210, 210, 160), 12);
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          shape(g, INK, disc(g, 210 + Math.sin(a) * 132, 210 - Math.cos(a) * 132, i % 3 ? 7 : 13), 0);
        }
        g.strokeStyle = "#c4202b";
        g.lineWidth = 20;
        g.beginPath();
        g.moveTo(210 - 60, 210 - 26);
        g.lineTo(210, 210);
        g.lineTo(210 + 40, 210 - 104);
        g.stroke();
      }),
    },
    place(add) {
      add("sign", 0, lip, 3.4, { y: Y + 0.1 });
      for (const k of [1, -1]) add("clock", k * 26.5, lip + 1, 4.2, { y: Y - 0.1 });
    },
  }),
  anfield: legend({
    fans: ["#c8102e", "#e8b730"],
    seats: "#b10f28",
    roof: "#8f1022",
    steel: "#f3f3f3",
    rows: [6, 6, 6, 9],
    boards: [
      ["ANFIELD", "#c8102e", "#ffffff"],
      ["THE KOP IS SINGING", "#f6eb61", "#7d0a1e"],
      ["NEVER WALK ALONE", "#00806c", "#ffffff"],
    ],
    songs: [
      "NEVER WALK ALONE",
      "THE KOP",
      "ALLEZ ALLEZ ALLEZ",
      "WALK ON",
      "ISTANBUL 2005",
      "THIS IS ANFIELD",
      "BOOM!",
      "SOLD!",
    ],
    cards: {
      sign: sign("THIS IS ANFIELD", "#c8102e", "#ffffff"),
      scarf: at(1000, 260, (g) => {
        for (let i = 0; i < 5; i++) shape(g, i % 2 ? "#ffffff" : "#c8102e", box(g, 60 + i * 176, 40, 176, 170), 0);
        g.strokeStyle = INK;
        g.lineWidth = 14;
        g.strokeRect(60, 40, 880, 170);
        for (const x of [24, 948])
          for (let i = 0; i < 6; i++) shape(g, "#f6eb61", box(g, x, 46 + i * 28, 34, 16, 6), 5);
      }),
    },
    place(add) {
      add("sign", 0, lip, 3.4, { y: Y + 0.1 });
      for (const k of [1, -1]) add("scarf", k * 25.6, lip + 1, 2.1, { y: Y + 0.7, sway: 1 });
    },
  }),
  sansiro: legend({
    fans: ["#1c54c8", "#d3202c"],
    seats: "#8d99ad",
    roof: "#b9281f",
    steel: "#e0432f",
    rows: [6, 6, 6, 13],
    climb: 0.5,
    boards: [
      ["SAN SIRO", "#b9281f", "#ffffff"],
      ["LA SCALA OF FOOTBALL", "#111318", "#ffffff"],
      ["TWO CLUBS, ONE HOME", "#1746b0", "#ffffff"],
    ],
    songs: ["FORZA", "CURVA NORD", "CURVA SUD", "IL DERBY", "CIAO CIAO", "CATENACCIO", "SAN SIRO", "SOLD!"],
    cards: {
      sign: sign("SAN SIRO", "#b9281f", "#ffffff"),
      // the round towers with ramps winding up them
      tower: at(300, 600, (g) => {
        shape(g, "#c9ccd2", box(g, 50, 50, 200, 545, 20), 14);
        for (let i = 0; i < 9; i++) {
          shape(
            g,
            i % 2 ? "#8f96a3" : "#a7adb8",
            poly(g, 50, 92 + i * 56, 250, 66 + i * 56, 250, 92 + i * 56, 50, 118 + i * 56),
            5,
          );
        }
        shape(g, "#e0432f", box(g, 16, 14, 268, 54, 12), 13);
      }),
    },
    place(add) {
      add("sign", 0, lip, 3.4, { y: Y + 0.1 });
      for (const x of [-28, -22.5, 22.5, 28]) add("tower", x, lip + 0.6, 6.4, { y: Y - 0.9 });
    },
  }),
  maracana: legend({
    fans: ["#f7d417", "#1a9a4b"],
    seats: "#e8c21c",
    roof: "#f2f5f7",
    rows: [6, 6, 6, 10],
    climb: 0.42,
    mow: slant,
    boards: [
      ["MARACANÃ", "#009b4d", "#ffe11a"],
      ["JOGO BONITO", "#ffe11a", "#0a3a8a"],
      ["SAMBA AT HALF TIME", "#0a3a8a", "#ffffff"],
    ],
    songs: ["JOGO BONITO", "OLÉ OLÉ OLÉ", "SAMBA!", "GOOOOOL", "RIO", "ALEGRIA", "VAI BRASIL", "SOLD!"],
    cards: {
      sign: sign("JOGO BONITO", "#009b4d", "#ffe11a"),
      // arms wide over the hill
      hill: at(640, 600, (g) => {
        shape(
          g,
          "#2f7d3c",
          () => {
            g.moveTo(10, 596);
            g.bezierCurveTo(150, 560, 210, 330, 320, 320);
            g.bezierCurveTo(430, 330, 490, 560, 630, 596);
            g.closePath();
          },
          14,
        );
        shape(g, "#f4f1e6", poly(g, 292, 330, 298, 120, 342, 120, 348, 330), 11);
        shape(
          g,
          "#f4f1e6",
          poly(g, 130, 124, 300, 112, 340, 112, 510, 124, 510, 146, 350, 172, 290, 172, 130, 146),
          11,
        );
        shape(g, "#f4f1e6", disc(g, 320, 84, 27, 32), 11);
      }),
    },
    place(add) {
      add("sign", 0, lip, 3.4, { y: Y + 0.1 });
      for (const k of [1, -1]) add("hill", k * 26.5, lip + 1, 6, { y: Y - 0.6 });
    },
  }),
  wembley: legend({
    fans: ["#f2f4f8", "#d4213d"],
    seats: "#c22335",
    roof: "#e9edf2",
    rows: [6, 6, 6, 12],
    mow: checks,
    boards: [
      ["WEMBLEY", "#0b1f4b", "#ffffff"],
      ["THE HOME OF FOOTBALL", "#ffffff", "#c22335"],
      ["IT'S COMING HOME", "#c22335", "#ffffff"],
    ],
    songs: [
      "IT'S COMING HOME",
      "THREE LIONS",
      "WEMBLEY WAY",
      "CUP FINAL DAY",
      "1966",
      "SWEET CAROLINE",
      "UP FOR THE CUP",
      "SOLD!",
    ],
    cards: {
      sign: sign("WEMBLEY", "#0b1f4b", "#ffffff"),
      arch: [
        0,
        420,
        2000,
        600,
        (g) => {
          for (const [w, c] of [
            [44, INK],
            [24, "#ffffff"],
          ] as const) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(30, 640);
            g.bezierCurveTo(300, -140, 1700, -140, 1970, 640);
            g.stroke();
          }
          g.strokeStyle = "#aab6cc";
          g.lineWidth = 5;
          for (let i = 1; i < 34; i++) {
            const t = i / 34,
              u = 1 - t,
              x = u ** 3 * 30 + 3 * u * u * t * 300 + 3 * u * t * t * 1700 + t ** 3 * 1970,
              y = (u ** 3 + t ** 3) * 640 - 140 * 3 * u * t;
            g.beginPath();
            g.moveTo(x - 14, y - 12);
            g.lineTo(x + 14, y + 12);
            g.stroke();
          }
        },
      ],
    },
    place(add) {
      add("arch", 0, lip - 0.4, 6.4, { y: Y });
      add("sign", 0, lip, 3, { y: Y + 0.1 });
    },
  }),
  dortmund: legend({
    fans: ["#ffe100", "#ffe100"],
    seats: "#e8c900",
    roof: "#23252c",
    steel: "#ffe100",
    climb: 0.52,
    boards: [
      ["WESTFALENSTADION", "#ffe100", "#111318"],
      ["DIE GELBE WAND", "#111318", "#ffe100"],
      ["LOUDER!", "#ffffff", "#111318"],
    ],
    songs: [
      "DIE GELBE WAND",
      "ECHTE LIEBE",
      "HEJA BVB",
      "25,000 STANDING",
      "LAUTER!",
      "SÜDTRIBÜNE",
      "YELLOW WALL",
      "SOLD!",
    ],
    cards: {
      sign: sign("THE YELLOW WALL", "#ffe100", "#111318"),
      // the yellow masts the roof hangs from
      mast: at(300, 600, (g) => {
        for (const [a, b, c, d] of [
          [70, 590, 130, 30],
          [230, 590, 170, 30],
          [84, 470, 216, 470],
          [100, 330, 200, 330],
          [116, 190, 184, 190],
          [84, 470, 200, 330],
          [100, 330, 184, 190],
        ])
          for (const [w, col] of [
            [34, INK],
            [18, "#ffe100"],
          ] as const) {
            g.strokeStyle = col;
            g.lineWidth = w;
            g.lineCap = "round";
            g.beginPath();
            g.moveTo(a, b);
            g.lineTo(c, d);
            g.stroke();
          }
      }),
    },
    place(add) {
      add("sign", 0, lip, 3.4, { y: Y + 0.1 });
      for (const x of [-28, -22.5, 22.5, 28]) add("mast", x, lip + 0.6, 6.4, { y: Y - 0.8 });
    },
  }),
  bombonera: legend({
    fans: ["#1d4fb0", "#f7c600"],
    seats: "#f0bf00",
    roof: "#12397f",
    steel: "#f7c600",
    rows: [6, 6, 6, 12],
    climb: 0.62,
    mow: rings,
    boards: [
      ["LA BOMBONERA", "#12397f", "#f7c600"],
      ["IT DOESN'T SHAKE, IT BEATS", "#f7c600", "#12397f"],
      ["LA 12", "#12397f", "#ffffff"],
    ],
    songs: ["LA 12", "DALE DALE DALE", "NO TIEMBLA, LATE", "VAMOS", "LA MITAD MÁS UNO", "OLÉ OLÉ", "D10S", "SOLD!"],
    cards: {
      sign: sign("LA BOMBONERA", "#12397f", "#f7c600"),
      // the name means a box of chocolates
      sweets: at(560, 420, (g) => {
        shape(g, "#12397f", box(g, 24, 170, 512, 230, 26), 14);
        shape(g, "#f7c600", box(g, 24, 256, 512, 60), 9);
        for (const [i, c] of ["#7a4326", "#f3e3c0", "#4b2614", "#a8643a"].entries()) {
          shape(g, c, disc(g, 98 + i * 122, 150, 58, 62), 11);
          shape(g, "rgba(255,255,255,.45)", disc(g, 80 + i * 122, 122, 15, 10), 0);
        }
        shape(g, "#12397f", box(g, 24, 178, 512, 36, 12), 9);
      }),
    },
    place(add) {
      add("sign", 0, lip, 3.4, { y: Y + 0.1 });
      for (const k of [1, -1]) add("sweets", k * 26, lip + 1, 4.4, { y: Y - 0.1 });
    },
  }),
};
const ALL: Record<GroundId, Venue> = { ...OURS, ...LEGENDARY };

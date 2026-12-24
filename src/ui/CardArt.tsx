/* The drawing behind the player: hand-inked scenes, all made from a few path helpers, no pictures.
   Every scene lives on a 100 x 140 sheet and leaves the spot behind the face (HX, HY) flat and quiet.
   Colours are classes (cards-art.css), so club kits and print jobs recolour the same drawing. */
import { memo, type ReactElement } from "react";
import type { Card, Tier } from "../engine/catalog";
import { POS_GROUP } from "../engine/ratings";
import { sat, themeVars } from "./CardView";

type Pt = [number, number];
type Rnd = (a: number, b: number) => number;
const HX = 63,
  HY = 47;
const n = (v: number) => Math.round(v * 10) / 10;
const pt = ([x, y]: Pt) => `${n(x)} ${n(y)}`;
const line = (p: Pt[]) => `M${p.map(pt).join("L")}`;
const poly = (p: Pt[]) => `${line(p)}Z`;
/** The point `r` away from the head (or x, y) at an angle in degrees; -90 is up. */
const at = (r: number, deg: number, x = HX, y = HY): Pt => [
  x + r * Math.cos((deg * Math.PI) / 180),
  y + r * Math.sin((deg * Math.PI) / 180),
];
const fromHead = (x: number, y: number) => Math.hypot(x - HX, y - HY);
const range = (k: number) => Array.from({ length: k }, (_, i) => i);
const join = (k: number, f: (i: number) => string) => range(k).map(f).join("");
const circle = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`;

/** A pen stroke: thin at both ends, `w` thick in the middle, bent by `bend`. */
function pen(a: Pt, b: Pt, w: number, bend = 0) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = Math.hypot(dx, dy) || 1,
    mid = (k: number): Pt => [(a[0] + b[0]) / 2 - (dy / l) * k, (a[1] + b[1]) / 2 + (dx / l) * k];
  return `M${pt(a)}Q${pt(mid(bend + w))} ${pt(b)}Q${pt(mid(bend - w))} ${pt(a)}Z`;
}
/** A brush ring: two circles off centre, so the line swells on one side. Needs the "er" class. */
const ring = (r: number, w: number, x = HX, y = HY) => circle(x, y, r) + circle(x + w * 0.3, y - w * 0.3, r - w * 0.6);
/** Wedges flying out from the head. */
const rays = (k: number, from: number, w: number, R: Rnd, off = 0) =>
  join(k, (i) => {
    const a = off + (i * 360) / k + R(-5, 5),
      half = w * R(0.4, 1.3);
    return poly([at(from + R(-3, 9), a), at(125, a - half), at(125, a + half)]);
  });
const star = (x: number, y: number, r: number, out: number, k: number, R: Rnd, off = 0) =>
  poly(range(k * 2).map((i) => at(i % 2 ? r * R(0.9, 1.1) : out * R(0.8, 1.2), off + (i * 180) / k, x, y)));
const spark = (x: number, y: number, r: number) => {
  const c = pt([x, y]);
  return `M${pt([x, y - r])}Q${c} ${pt([x + r * 0.7, y])}Q${c} ${pt([x, y + r])}Q${c} ${pt([x - r * 0.7, y])}Q${c} ${pt([x, y - r])}Z`;
};
/** Halftone: a turned grid of dots; `size` gives each dot's radius, too small drops it. */
function dots(x0: number, y0: number, x1: number, y1: number, size: (x: number, y: number) => number, step = 3.6) {
  let d = "";
  for (let y = y0, k = 0; y <= y1; y += step / 2, k++)
    for (let x = x0 + (k % 2) * (step / 2); x <= x1; x += step) {
      const r = Math.min(size(x, y), step * 0.42);
      if (r > 0.25) d += circle(x, y, r);
    }
  return d;
}
/** Shade climbing from the bottom edge. */
const shade = (y0: number, k = 0.035) => dots(4, y0, 96, 118, (_x, y) => (y - y0) * k);
/** Net with a bulge where the ball hits it. */
function net(x: number, y: number, push: number, step: number, slant: number) {
  const bend = (px: number, py: number): Pt => {
    const dx = px - x,
      dy = py - y,
      f = 1 + push * Math.exp(-(dx * dx + dy * dy) / 420);
    return [x + dx * f, y + dy * f + px * slant];
  };
  let d = "";
  for (let u = 0; u <= 104; u += step) d += line(range(17).map((i) => bend(u, i * 8 + 4)));
  for (let v = 8; v <= 126; v += step) d += line(range(14).map((i) => bend(i * 8, v)));
  return d;
}
/** Flames or aura: curling tongues standing on the bottom edge. */
const tongues = (k: number, top: number, w: number, R: Rnd, lean: number) =>
  join(k, (i) => {
    const x = 4 + (i * 87) / (k - 1), // tall ones beside the player, not behind him
      h = (128 - top) * (i % 2 ? R(0.6, 0.75) : R(0.9, 1.05)),
      half = w * R(0.9, 1.2),
      l = lean * (i % 2 ? -0.6 : 1),
      p = (dx: number, up: number) => pt([x + dx, 130 - h * up]);
    return `M${p(-half, 0)}C${p(-half * 2.2, 0.32)} ${p(-half - l, 0.5)} ${p(-l * 0.5, 0.68)}Q${p(l * 0.4, 0.82)} ${p(l * 1.4, 1)}C${p(l * 2, 0.76)} ${p(half * 0.6 + l, 0.62)} ${p(half * 0.9, 0.52)}C${p(half * 1.6, 0.34)} ${p(half * 1.7, 0.18)} ${p(half, 0)}Z`;
  });
const BOLT: Pt[] = [
  [3, 0],
  [-3, 9],
  [0.5, 9],
  [-3, 19],
  [5, 6.5],
  [1.5, 6.5],
  [6, 0],
];
const bolt = (x: number, y: number, s: number) => poly(BOLT.map(([a, b]) => [x + a * s, y + b * s]));
const crack = (x: number, y: number, deg: number, len: number, w: number, R: Rnd) => {
  const a: Pt[] = [],
    b: Pt[] = [];
  for (let i = 0; i <= 6; i++) {
    const [px, py] = at((len * i) / 6, deg + R(-13, 13), x, y),
      t = w * (1 - i / 6);
    a.push([px - t * 0.7, py + t]);
    b.unshift([px + t * 0.7, py - t]);
  }
  return poly([...a, ...b]);
};
/** Heads and raised arms along the bottom. */
const crowd = (y: number, R: Rnd) =>
  `M0 140L0 ${y}L100 ${y - 6}L100 140Z${join(17, (i) => {
    const x = i * 6.3,
      top = y - i * 0.35 - R(1, 4);
    return circle(x, top, 2.5) + (R(0, 1) > 0.5 ? pen([x + 2, top + 6], [x + R(1, 6), top - R(7, 12)], 1.5) : "");
  })}`;
/** Rows of made-up newspaper print. */
const print = (x: number, y: number, w: number, k: number, R: Rnd) =>
  join(k, (i) => `M${x} ${n(y + i * 2.6)}h${n(i % 5 === 4 ? w * R(0.4, 0.7) : w)}`);

const P = (c: string, d: string, dx = 0, dy = 0) => (
  <path className={c} d={d} transform={dx || dy ? `translate(${dx} ${dy})` : undefined} />
);
/** Colour printed a little off its ink line, as on a cheap press. */
const inked = (c: string, d: string, w = "s") => (
  <>
    {P(c, d, -1.1, 1)}
    {P(w, d)}
  </>
);
const ball = (x: number, y: number, r: number, turn: number) => (
  <>
    {P("w s", circle(x, y, r))}
    {P(
      "k",
      poly(range(5).map((i) => at(r * 0.4, turn + i * 72, x, y))) +
        join(5, (i) => {
          const a = turn + i * 72;
          return (
            pen(at(r * 0.35, a, x, y), at(r * 0.8, a, x, y), r * 0.13) +
            poly([at(r * 0.7, a, x, y), at(r * 1.02, a - 24, x, y), at(r * 1.02, a + 24, x, y)])
          );
        }),
    )}
  </>
);
/** Flat light behind the head, fading out in dots. */
const glow = (c: string, r = 28) => (
  <>
    {P(c, circle(HX, HY, r))}
    {P(
      `${c} fn`,
      dots(16, 14, 98, 92, (x, y) => (fromHead(x, y) < r - 1 ? 0 : 1.7 - (fromHead(x, y) - r) * 0.1)),
    )}
  </>
);
/** Feathered shadow strokes in the corners. */
const hatch = (R: Rnd) =>
  P(
    "k fn",
    join(9, (i) => pen([5, 117 - i * 3.4], [5 + R(12, 26) - i, 119 - i * 3.4 - R(3, 6)], 0.8)) +
      join(7, (i) => pen([96, 14 + i * 3], [96 - R(8, 16) + i, 15 + i * 3 + R(1, 4)], 0.7)),
  );
const BLACK = P("k", "M0 0H100V140H0Z");

/** Where a ball or a hit can sit without touching the face, the badges or the name. */
const SPOT: Pt[] = [
  [33, 46],
  [87, 28],
  [30, 60],
];
type Scene = (R: Rnd, v: number) => ReactElement;

const KEEPER: Scene[] = [
  // the save: a dive drawn as one brush arc, net behind
  (R, v) => (
    <>
      {P("nk", net(50, 60, 0, 8.5, -0.07), 0.9, 0.9)}
      {P("nw", net(50, 60, 0, 8.5, -0.07))}
      {glow("m")}
      {inked("b", `M4 116C16 ${70 + v * 5} 24 34 88 ${19 + v}C44 40 32 72 23 122Z`)}
      {P("k", pen([14, 112], [60, 30], 1, -13) + pen([20, 116], [46, 48], 0.8, -7))}
      {ball(35 - v * 2, 42 + v * 3, 8, R(0, 70))}
    </>
  ),
  // the frame of the goal, ball turned away at the post
  (R, v) => (
    <>
      {P("nk", net(...SPOT[0], 0.7, 7, -0.05), 0.8, 0.8)}
      {P("nw", net(...SPOT[0], 0.7, 7, -0.05))}
      {glow("h", 27)}
      {inked("w", `M24 27L94 20V25L29.5 31.5L${31 + v} 120H26Z`)}
      {P("b s", star(...SPOT[0], 8, 15, 9, R))}
      {ball(...SPOT[0], 7, R(0, 70))}
    </>
  ),
  // shutter: blades closing round the keeper
  (_R, v) => {
    const blade = (o: number) =>
      join(4, (i) => {
        const a = v * 15 + o + i * 90;
        return poly([at(30, a), at(30, a + 45), at(120, a + 78), at(120, a + 33)]);
      });
    return (
      <>
        {inked("b", blade(0))}
        {inked("d", blade(45))}
        {P("h", circle(HX, HY, 30))}
        {P("k er", ring(31.5, 2.6))}
        {P(
          "w fn",
          join(8, (i) => pen(at(35, v * 15 + i * 45 + 8), at(70, v * 15 + i * 45 + 26), 0.7)),
        )}
      </>
    );
  },
];
const DEFENDER: Scene[] = [
  // a wall, cracked but standing
  (R, v) => {
    const wall = (pick: number) =>
      join(12, (r) =>
        join(8, (c) => {
          if (((r * 7 + c * 5 + v * 3) % 6) % 3 !== pick) return "";
          const x = c * 17 - (r % 2) * 8.5 - 4,
            y = 18 + r * 8.8 - x * 0.07,
            j = () => R(-0.4, 0.4);
          return poly([
            [x + j(), y + j()],
            [x + 15.5 + j(), y - 1.1],
            [x + 15.5, y + 6.3 + j()],
            [x + j(), y + 7.4],
          ]);
        }),
      );
    return (
      <>
        {BLACK}
        {P("a", wall(0))}
        {P("m", wall(1))}
        {P("b", wall(2))}
        {P(
          "k",
          join(5, (i) => crack(HX, HY, 100 + v * 9 + i * 36, 66, 4, R)),
        )}
        {glow("h", 27)}
        {P("k fn", shade(80))}
      </>
    );
  },
  // shield
  (R, v) => {
    const shape = (g: number) =>
      `M${17 + g} ${24 + g}Q40 ${26 + g} 57 ${13 + g}Q74 ${22 + g} ${97 - g} ${18 + g}V${70 - g / 2}Q${94 - g} ${104 - g} 57 ${126 - g}Q${20 + g} ${104 - g} ${17 + g} ${70 - g / 2}Z`;
    return (
      <>
        {P("d", rays(16, 40, 5, R, v * 8))}
        {inked("b", shape(4), "s2")}
        {P("a s", shape(10))}
        {P("h", v % 2 ? "M57 24L87 27V70Q84 96 57 113Z" : "M27 72H87Q82 98 57 113Q32 98 27 72ZM57 24V72H27V34Z")}
        {P("k", crack(24, 50 + v * 8, 38, 34, 2.4, R) + crack(24, 50 + v * 8, 80, 22, 1.6, R))}
        {P("k", [38, 62, 84].map((y) => circle(24.3, y, 1.3)).join(""))}
        {P("w fn", pen([31, 42], [32, 78], 1) + pen([90, 28], [90, 60], 0.8))}
      </>
    );
  },
  // broken slabs flying out
  (R, v) => {
    const cells = ["", "", ""],
      rr = [27, 41, 60, 88, 125];
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 11; k++) {
        const a = k * 32.7 + i * 14 + v * 11,
          g = 2.4 / (i + 1);
        cells[(i * 2 + k * (v + 2)) % 3] += poly([
          at(rr[i] + R(1, 4), a + g),
          at(rr[i] + R(1, 4), a + 30 - g),
          at(rr[i + 1] - R(1, 3), a + 30 - g + R(-5, 3)),
          at(rr[i + 1] - R(1, 3), a + g + R(-3, 5)),
        ]);
      }
    return (
      <>
        {BLACK}
        {P("a", cells[0])}
        {P("m", cells[1])}
        {P("b", cells[2])}
        {P("h", star(HX, HY, 25, 30, 12, R))}
        {P("k fn", shade(78))}
      </>
    );
  },
];
const MIDFIELD: Scene[] = [
  // radar
  (R, v) => {
    const a = 150 + v * 22;
    return (
      <>
        {glow("m", 27)}
        {P("b", poly([at(20, a + 14), at(120, a), at(120, a + 38)]))}
        {P("h", poly([at(20, a + 18), at(120, a + 38), at(120, a + 52)]))}
        {P("k er", ring(29, 2.4) + ring(41, 1.7) + ring(54, 2.6) + ring(70, 1.8))}
        {[at(35, 172 - v * 8), at(47, 148), at(33, 324)].map(([x, y], i) => (
          <g key={i}>
            {P("k", circle(x, y, 4.4))}
            {P(i ? "w" : "b", circle(x, y, 2.9))}
          </g>
        ))}
        {P(
          "k fn",
          dots(4, 72, 60, 118, (x, y) => (y - 72 - x * 0.3) * 0.04),
        )}
        {P("w", spark(88, 24, R(3, 6)))}
      </>
    );
  },
  // the pass nobody else saw, over a pitch in perspective
  (R, v) => {
    const from: Pt = [16, 104],
      mid: Pt = [31 + v * 2, 62 - v * 6],
      to: Pt = [89, 32 + v * 3];
    return (
      <>
        {P(
          "m",
          join(5, (i) => `M${-70 + i * 52} 140h24L${38 + i * 10} 57h-5Z`),
        )}
        {P("d", "M0 0H100V52L0 60Z")}
        {P("nw", "M0 60L100 52M18 84L112 75M50 59L30 140M-12 102a30 11 -5 1 0 60 -5a30 11 -5 1 0 -60 5")}
        {glow("h", 27)}
        {P("k", pen(from, mid, 3.2, -8) + pen(mid, to, 3.4, -30 - v * 3))}
        {P("b", pen(from, mid, 1.9, -8) + pen(mid, to, 2, -30 - v * 3))}
        {[from, mid, to].map(([x, y], i) => (
          <g key={i}>
            {P("k", circle(x, y, 5))}
            {P(i === 1 ? "w" : "b", circle(x, y, 3.3))}
          </g>
        ))}
        {hatch(R)}
      </>
    );
  },
  // the tactics board
  (R, v) => {
    const cross = (x: number, y: number, s: number) =>
      pen([x - s, y - s], [x + s, y + s], 2.2) + pen([x + s, y - s * 1.1], [x - s, y + s], 2.2);
    const u = v * 3;
    return (
      <>
        {P("nd", join(9, (i) => `M0 ${22 + i * 12}L100 ${15 + i * 12}`) + join(8, (i) => `M${6 + i * 13} 0V140`))}
        {glow("m")}
        {inked(
          "b",
          `M10 ${112 - u}C${6 + v * 4} 74 30 76 33 ${52 - u}L27 ${53 - u}L36 ${37 - u}L43 ${52 - u}L38 ${52 - u}C36 84 18 84 18 ${113 - u}Z`,
        )}
        {P("w", cross(29, 92, 4.5) + cross(88, 26, 4.5))}
        {P("w er", ring(6, 2.6, 88, 58) + ring(5, 2.2, 13, 74))}
        {hatch(R)}
      </>
    );
  },
];
const FORWARD: Scene[] = [
  // top corner: the net bulges round the ball
  (R, v) => {
    const [x, y] = SPOT[v];
    return (
      <>
        {P("nk", net(x, y, 1.1, 7.5, -0.06), 0.9, 0.9)}
        {P("nw", net(x, y, 1.1, 7.5, -0.06))}
        {glow("m")}
        {inked("b", star(x, y, 10, 20, 11, R, v * 9))}
        {P("w", star(x, y, 8, 13, 9, R))}
        {ball(x, y, 7.5, R(0, 70))}
      </>
    );
  },
  // on fire
  (R, v) => {
    const big = tongues(7, 22 + v * 5, 8, R, v === 1 ? -5 : 4),
      small = tongues(7, 56 + v * 4, 5, R, v === 1 ? -3 : 3);
    return (
      <>
        {P("d", rays(14, 34, 4, R, v * 10))}
        {P("s3", big)}
        {P("b", big)}
        {P("s2", small)}
        {P("h", small)}
        {P("h", circle(HX, HY, 26))}
      </>
    );
  },
  // impact
  (R, v) => (
    <>
      {P("m", rays(18, 40, 4.5, R, v * 7))}
      {P("k", rays(13, 50, 1.6, R, v * 11))}
      {P("k", star(HX + 1.5, HY + 2, 37, 58, 13, R, v * 9))}
      {P("b", star(HX, HY, 34, 53, 13, R, v * 9))}
      {P("w", star(HX, HY, 29, 39, 13, R, v * 9 + 6))}
      {P("k fn", shade(74, 0.03))}
    </>
  ),
  // the strike: a ball leaving a tail of ink
  (R, v) => {
    const [x, y] = SPOT[v ? 0 : 1],
      tail = (w: number) =>
        poly([
          [x - 7, y - w],
          [x + 6, y + w],
          [-22 + w, 146],
          [-34 - w * 3, 118],
        ]);
    return (
      <>
        {P(
          "m",
          join(8, (i) => pen([-10, 60 + i * 13], [104, -26 + i * 15 + R(-4, 4)], R(1, 3.5))),
        )}
        {glow("h", 27)}
        {inked("b", tail(5))}
        {P("w", tail(1.5))}
        {P(
          "k",
          join(5, (i) => pen([-4, 128 - i * 8], [x - 6 + i * 3, y + 14 - i * 2], R(0.6, 1.4), R(-2, 2))),
        )}
        {P("w s", star(x, y, 10, 15, 10, R))}
        {ball(x, y, 7.5, R(0, 70))}
      </>
    );
  },
];

const pylon = (x: number, y: number, foot: number) => (
  <>
    {P(
      "k",
      `M${x - 1} ${y}h2L${x + 3.5} ${foot}h-7ZM${x - 8} ${y - 6}L${x + 8} ${y - 7.5}V${y + 5}L${x - 8} ${y + 6}Z`,
    )}
    {P(
      "w",
      join(8, (i) => circle(x - 5.6 + (i % 4) * 3.7, y - 3 + Math.floor(i / 4) * 5 - (i % 4) * 0.3, 1.45)),
    )}
  </>
);
const crowdWithFlag = (y: number, R: Rnd) => (
  <>
    {P("k", crowd(y, R))}
    {P("b", `M20 ${n(74 + R(-4, 3))}q5 -3 10 0t9 -1v8q-5 2 -9 1t-10 1Z`)}
    {P("k", "M19.2 68h1.2V104h-1.2Z")}
  </>
);
const planet = (x: number, y: number, r: number) => (
  <>
    {P("b s", circle(x, y, r))}
    {P("k", pen(at(r, 60, x, y), at(r, -50, x, y), r * 0.25, r * 0.35))}
    {P("w s1", pen([x - r * 1.9, y + r * 0.7], [x + r * 1.9, y - r * 0.8], r * 0.35, r * 0.5))}
  </>
);

/* ── scenes of their own for the special cards ── */
const SPECIAL: Partial<Record<Tier, Scene[]>> = {
  icon: [
    // halftone stadium under a poster sun
    (R, v) => (
      <>
        {P("m", rays(18, 30, 5.5, R, v * 6))}
        {P("a", circle(HX, HY, 32))}
        {P("k er", ring(34, 2.2))}
        {P("m", "M0 56Q52 84 104 48V140H0Z")}
        {P(
          "k",
          join(5, (i) => pen([-4, 57 + i * 9], [106, 48 + i * 9], 0.9, 11)),
        )}
        {P(
          "k",
          dots(
            2,
            60,
            98,
            104,
            (x, y) => (y > 60 + 18 * Math.sin((x * Math.PI) / 104) - x * 0.06 ? 0.75 + ((x * 7 + y * 3) % 5) * 0.1 : 0),
            3.4,
          ),
        )}
        {pylon(33, 34 + v * 3, 74)}
      </>
    ),
    // museum poster: arches and laurels
    (R, v) => {
      const arches = (y: number) => join(8, (i) => `M${i * 14 + 2} ${y + 22}V${y + 7}a5 5 0 0 1 10 0V${y + 22}Z`);
      const leaves = join(22, (i) => {
        const left = i % 2,
          turn = left ? 1 : -1,
          a = (left ? 128 : 52) + turn * Math.floor(i / 2) * 13.5;
        return pen(at(31, a), at(40, a + turn * 24), 3.1) + pen(at(31, a), at(25, a + turn * 20), 2);
      });
      return (
        <>
          {P("m", "M0 60H100V140H0Z")}
          {P("k", `${arches(64)}${arches(91)}M0 58h100v2.2H0ZM0 87h100v1.8H0Z`)}
          {P("w", circle(HX, HY, 41))}
          {P(v ? "b" : "a", circle(HX, HY, 28))}
          {inked("a", leaves, "s1")}
          {hatch(R)}
        </>
      );
    },
    // yesterday's paper
    (R, v) => (
      <>
        {P("nk", print(24, 33, 17, 26, R) + print(7, 74, 15, 18, R))}
        {P("k", "M32 26L100 20V118H36Z", 1.4, 1.6)}
        {P("a", "M32 26L100 20V118H36Z")}
        {P(
          "m",
          dots(34, 24, 98, 118, (x, y) => (fromHead(x, y) - 24) * 0.05, 4),
        )}
        {P("w", circle(HX, HY, 27))}
        {P("b er", v ? rays(9, 31, 2.4, R) : ring(32, 4))}
      </>
    ),
  ],
  goat: [
    // the moon over the ground
    (R, v) => (
      <>
        {P("a", "M0 66Q50 84 100 58V140H0Z")}
        {P(
          "w",
          join(16, (i) => spark(24 + ((i * 29) % 72), 16 + ((i * 17) % 48), i % 4 ? 1.3 : 3.6)),
        )}
        {P("b", circle(HX, HY, 33))}
        {P("w", circle(HX + 2, HY - 1, 28.5))}
        {pylon(33, 38 + v * 3, 100)}
        {pylon(90, 28 + v * 2, 90)}
        {crowdWithFlag(88, R)}
      </>
    ),
    // floodlights crossing
    (R, v) => (
      <>
        {P("w beam", "M30 40L100 -10V22ZM30 40L36 -10H62ZM30 42L-10 80L12 120ZM91 30L40 118H78ZM91 30L30 8L50 -10Z")}
        {glow("b", 29)}
        {P("w", circle(HX, HY, 26))}
        {pylon(33, 38 + v * 3, 100)}
        {pylon(91, 28, 90)}
        {P(
          "w",
          join(9, (i) => spark(26 + ((i * 37) % 70), 17 + ((i * 11) % 40), i % 3 ? 1.4 : 3.2)),
        )}
        {crowdWithFlag(85, R)}
      </>
    ),
    // fireworks
    (R, v) => {
      const pop = (x: number, y: number, r: number, k: number) =>
        join(k, (i) => pen(at(r * 0.25, (i * 360) / k, x, y), at(r * R(0.8, 1.1), (i * 360) / k, x, y), r * 0.075));
      return (
        <>
          {P("a", circle(HX, HY, 44))}
          {P("m", circle(HX, HY, 30))}
          {P("b", pop(33, 44 + v * 4, 17, 14) + pop(HX, HY, 52, 22))}
          {P("w", pop(33, 44 + v * 4, 10, 10) + pop(88, 26, 13, 12) + spark(48, 24, 3) + spark(26, 70, 3))}
          {crowdWithFlag(88, R)}
        </>
      );
    },
  ],
  toty: [
    // galaxy
    (_R, v) => {
      const arms = (o: number, w: number) =>
        join(3, (k) => {
          const a: Pt[] = [],
            b: Pt[] = [];
          for (let i = 0; i <= 12; i++) {
            const deg = o + k * 120 + v * 40 + i * 17;
            a.push(at(24 + i * 6.5, deg));
            b.unshift(at(24 + i * 6.5 + w * Math.sin((i / 12) * Math.PI), deg));
          }
          return poly([...a, ...b]);
        });
      return (
        <>
          {P("a", arms(0, 26))}
          {P("m", arms(18, 11))}
          {P("w", arms(28, 3))}
          {glow("h", 27)}
          {P(
            "w",
            join(18, (i) => spark(8 + ((i * 31) % 90), 16 + ((i * 23) % 98), i % 5 ? 1.2 : 4)),
          )}
          {planet(35, 42 + v * 6, 5.5)}
          {P("b s", circle(89, 27, 3.6))}
        </>
      );
    },
    // big bang
    (R, v) => (
      <>
        {P("a", rays(16, 30, 7, R, v * 9))}
        {P("w", rays(22, 42, 1.1, R, v * 5))}
        {P("b", rays(9, 36, 2.2, R, 12 + v * 9))}
        {inked("b", star(HX, HY, 29, 46, 8, R, 22))}
        {P("w", star(HX, HY, 27, 35, 16, R))}
        {planet(35, 62 - v * 9, 5.5)}
        {P("k fn", shade(78))}
      </>
    ),
  ],
  future: [
    // neon skyline
    (R, v) => {
      const towers = range(10).map((i) => [i * 10.5 - 3, 38 + R(0, 26), R(8, 13)].map(n));
      return (
        <>
          {P(
            "a",
            join(9, (i) => `M${i * 12 - 4} 140V${40 + ((i * 13 + v * 7) % 22)}h9V140Z`),
          )}
          {P("m", circle(HX, HY, 36))}
          {P("b er", ring(36, 3) + ring(43, 1.4))}
          {P("k", towers.map(([x, y, w]) => `M${x} 140V${y}l${w} -3V140Z`).join(""))}
          {P("c", towers.map(([x, y, w]) => `M${x} ${y}l${w} -3v1.6l${-w} 3ZM${x} ${y}h1V140h-1Z`).join(""))}
          {P(
            "b",
            towers
              .map(([x, y], k) =>
                join(12, (i) =>
                  (i * 5 + k * 3) % 4
                    ? `M${n(x + 2.4 + (i % 2) * 3.4)} ${n(y + 5 + Math.floor(i / 2) * 6)}h2v2.6h-2Z`
                    : "",
                ),
              )
              .join(""),
          )}
          {P("h", circle(HX, HY, 27))}
        </>
      );
    },
    // night drive: a street of lit windows, light trails out of the vanishing point
    (R, v) => (
      <>
        {P("a", "M0 20L44 44V74L0 112ZM100 6L86 36V74L100 90Z")}
        {P(
          "c",
          join(12, (i) => {
            const c = i % 4,
              r = Math.floor(i / 4),
              y = (x: number, k: number) => n(20 + x * 0.55 + (k * (92 - x * 1.4)) / 3.6),
              x0 = 4 + c * 10;
            return (i + v) % 4
              ? `M${x0} ${y(x0, r + 0.5)}L${x0 + 6} ${y(x0 + 6, r + 0.5)}V${y(x0 + 6, r + 1)}L${x0} ${y(x0, r + 1)}Z`
              : "";
          }),
        )}
        {P("m", circle(HX, HY, 31))}
        {P("b er", ring(33, 3.6))}
        {P(
          "b",
          join(5, (i) => pen([HX - 10, 74], [-20, 88 + i * 11], R(0.8, 2), 5)),
        )}
        {P(
          "c",
          join(4, (i) => pen([HX - 10, 74], [-20, 94 + i * 12], R(0.6, 1.4), 7)),
        )}
        {P("w", spark(88, 24, 5) + spark(34, 34, 3))}
      </>
    ),
  ],
  flashback: [
    // sunset over the old ground
    (R, v) => (
      <>
        {P("a", "M0 0H100V34L0 41Z")}
        {P("m", rays(12, 36, 5, R, v * 8))}
        {P("w", circle(HX, HY + 4, 36))}
        {P(
          "m",
          join(6, (i) => `M20 ${54 + i * 6.5}H100v${n(0.9 + i * 0.75)}H20Z`),
        )}
        {P("c", "M0 88Q50 82 100 80V140H0Z")}
        {P("a s", `M-4 140V${66 + v * 3}Q14 ${76 + v * 3} 40 ${78 + v * 2}L46 140Z`)}
        {P(
          "k",
          join(4, (i) => pen([-4, 74 + v * 3 + i * 8], [44, 86 + v * 2 + i * 8], 1, 3)),
        )}
        {P(
          "k",
          pen([28, 46], [34, 43], 1.2, -3) +
            pen([34, 43], [41, 46], 1.2, -3) +
            pen([80, 26], [87, 23], 0.8, -2) +
            pen([87, 23], [94, 25], 0.8, -2),
        )}
      </>
    ),
    // seventies stripes
    (_R, v) => {
      const y = HY + v * 6,
        arch = (r: number) => `M${n(HX - r)} 140V${y}A${n(r)} ${n(r)} 0 0 1 ${n(HX + r)} ${y}V140Z`;
      return (
        <>
          {["k", "b", "k", "w", "k", "c", "k", "a"].map((c, i) => (
            <path key={i} className={c} d={arch(62 - i * 4.3 - (i % 2) * 0.7)} />
          ))}
          {P("h", arch(27))}
          {P("k fn", shade(74, 0.03))}
        </>
      );
    },
  ],
  evo: [
    // power rising
    (R, v) => {
      const out = tongues(7, 18 + v * 5, 8, R, v === 1 ? -5 : 4),
        mid = tongues(7, 54, 5, R, v === 1 ? -3 : 3);
      return (
        <>
          {P("a", rays(14, 30, 5, R, v * 10))}
          {P("s3", out)}
          {P("b", out)}
          {P("s2", mid)}
          {P("a", mid)}
          {P("h", circle(HX, HY, 27))}
          {P("w s", bolt(30, 30 + v * 6, 1.3) + bolt(86, 20, 1))}
        </>
      );
    },
    // new cells, bigger every time
    (R, v) => {
      const cells = [
        [14, 108, 4],
        [25, 99, 5],
        [13, 90, 6],
        [28, 82, 7.5],
        [15, 70, 7],
        [32, 60, 9],
        [36, 36, 11],
        [89, 28, 8],
        [92, 50, 6],
      ];
      const hex = (k: number) =>
        cells.map(([x, y, r]) => poly(range(6).map((i) => at(r * k, i * 60 + 30 + v * 8, x, y)))).join("");
      return (
        <>
          {P("m", rays(12, 32, 4, R, v * 9))}
          {glow("h", 27)}
          {P("s3", hex(1))}
          {P("b", hex(1))}
          {P("a", hex(0.68))}
          {P("w", hex(0.32))}
        </>
      );
    },
  ],
  prime: [
    // crystals growing round the player
    (R, v) => {
      let lit = "",
        dark = "";
      for (let i = 0; i < 9; i++) {
        const a = 128 + i * 35 + v * 7,
          l = R(44, 66),
          w = R(11, 16),
          root = at(20, a),
          tip = at(l, a + R(-4, 4)),
          waist = at(l - 9, a);
        lit += poly([root, at(l - 9, a + w), tip, waist]);
        dark += poly([root, at(l - 9, a - w), tip, waist]);
      }
      return (
        <>
          {P("a", rays(14, 40, 4, R, v * 12))}
          {P("s2", lit + dark)}
          {P("w", lit)}
          {P("c", dark)}
          {P("h", star(HX, HY, 24, 30, 10, R))}
          {P("w", spark(27, 34, 5) + spark(90, 20, 4) + spark(12, 78, 3.5))}
        </>
      );
    },
    // the summit
    (R, v) => {
      const y = 46 + v * 5;
      const snow = (sx: number, sy: number) => `M${sx} ${sy}l7 13l-4 -2l-2 7l-3.5 -7l-3.5 4Z`;
      return (
        <>
          {P("a", rays(16, 28, 5, R, v * 11))}
          {P("w", circle(HX, HY, 31))}
          {P("k er", ring(34, 2))}
          {inked("c", `M-4 140L20 ${y + 34}L33 ${y}L48 ${y + 38}L70 140ZM64 140L80 70L90 34L102 76V140Z`, "s2")}
          {P("k", `M33 ${y}L38 72L34 90L44 140H70L48 ${y + 38}ZM90 34L94 60L92 140H110V76Z`)}
          {P("w s1", snow(33, y) + snow(90, 34))}
          {P("k", `M32.2 ${y + 1}V${y - 15}h1V${y + 1}Z`)}
          {P("b s1", `M33 ${y - 15}q5 -2 10 1l-2.5 3l2 3.5q-5 -2 -9.5 0Z`)}
        </>
      );
    },
  ],
  totw: [
    // stop the press: a splash over the front page
    (R, v) => (
      <>
        {P("nk", print(24, 30, 16, 32, R) + print(7, 66, 14, 20, R) + print(84, 18, 14, 34, R))}
        {P(
          "k",
          star(HX + 1.8, HY + 2.4, 33, 45, 15, () => 1, v * 8),
        )}
        {P(
          "a",
          star(HX, HY, 32, 44, 15, () => 1, v * 8),
        )}
        {P("b er", ring(30, 2.6))}
        {P("k", "M4 96L40 78L44 96L4 118Z")}
        {P("b", "M4 98L38 81L41 94L4 114Z")}
      </>
    ),
    // torn page
    (R, v) => {
      const tear = poly([
        ...range(16).map((i): Pt => [(v ? 40 : 34) - i * 0.8 + (i % 2 ? R(-4, 0) : R(1, 5)), 10 + i * 9]),
        [104, 145],
        [104, 0],
      ]);
      return (
        <>
          {P("nk", print(7, 62, 26, 24, R) + print(24, 32, 14, 10, R))}
          {P("k", tear, -3.4, 1)}
          {P("w", tear, -2.2)}
          {P("a", tear)}
          {P("b", rays(12, 34, 3.4, R, v * 9))}
          {P("w", star(HX, HY, 27, 34, 14, R))}
        </>
      );
    },
  ],
};
const GROUP = { GK: KEEPER, DEF: DEFENDER, MID: MIDFIELD, ATT: FORWARD };

/** Gutters: a strip of the page cuts the panel in two. */
const GUTTER = [
  null,
  <>
    {P("b", "M0 72L56 140H0Z")}
    {P(
      "k fn",
      dots(4, 78, 40, 118, (x, y) => (y - 70 - x) * 0.05),
    )}
    {P("k", "M-2 68L60 140H49L-2 80Z")}
    {P("p", "M-2 71L57 140H52L-2 77Z")}
  </>,
  <>
    {P("k", "M81 0H87L84 140H74Z")}
    {P("p", "M82.8 0H85.4L82 140H77Z")}
  </>,
];
const hit = (r: number, out: number) => star(91.5, 27, r, out, 9, () => 1, 8);
/** Bits that leave the panel and print on the page itself. */
const POP = [
  null,
  <>
    {P("k", hit(5, 9.5), 0.9, 1)}
    {P("w s1", hit(5, 9.5))}
    {P("b", hit(2.4, 5))}
  </>,
  P("w s1", [-50, -37, -24].map((a) => poly([at(31, a), at(42, a - 4), at(42, a + 4)])).join("")),
  <>
    {P("k", "M77 19L99 17V36L79 38.5Z")}
    {P("p", "M78.4 20.4L97.7 18.6V34.8L80.2 37Z")}
    {P("a", "M79.8 21.7L96.4 20.2V33.7L81.4 35.5Z")}
    {P(
      "b",
      star(88.5, 27.8, 2.6, 6, 8, () => 1),
    )}
  </>,
];

/** Which drawing a card gets. Everything comes from its id, so a player always looks the same. */
export function artOf(card: Card) {
  let h = 2166136261;
  for (const c of card.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  const own = SPECIAL[card.tier],
    group = POS_GROUP[card.positions[0]] ?? "MID",
    plain = card.tier === "bronze" || card.tier === "silver",
    scenes = own ?? GROUP[group],
    kit = themeVars(card) as Record<string, string> | undefined,
    grey = (k: string) => sat(kit?.[k] ?? "#000000") < 40;
  return {
    set: own ? card.tier : group,
    scenes,
    scene: h % scenes.length,
    v: (h >>> 5) % 3,
    // second colourway: the lighter kit colour as background; a black or white one never wins over a real colour
    alt: !own && (grey("--k1") !== grey("--k2") ? grey("--k1") : (h >>> 9) % 2 === 1),
    gutter: own || plain ? 0 : (h >>> 11) % 3,
    pop: plain ? 0 : card.tier === "rare_gold" ? 1 + ((h >>> 14) % 3) : (h >>> 14) % (own ? 3 : 6), // 4, 5: none
  };
}
const drawn = new Map<string, ReactElement>();
function draw({ set, scene, v, scenes }: ReturnType<typeof artOf>) {
  const key = `${set}${scene}${v}`;
  let el = drawn.get(key);
  if (!el) {
    let s = 16807 * (scene * 97 + v * 31 + 7);
    const R: Rnd = (a, b) => {
      s = (s * 16807) % 2147483647;
      return a + (s / 2147483647) * (b - a);
    };
    el = scenes[scene](R, v);
    drawn.set(key, el);
  }
  return el;
}

export const CardArt = memo(function CardArt({ card, small }: { card: Card; small: boolean }) {
  const a = artOf(card);
  return (
    <>
      <div className="ih-panel">
        <div className={`ih-scene${a.alt ? " alt" : ""}`}>
          <svg className="ih-draw" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
            {draw(a)}
            {GUTTER[a.gutter]}
          </svg>
          <i className="ih-glint" />
        </div>
      </div>
      {!small && a.pop > 0 && (
        <svg className="ih-draw ih-pop" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
          {POP[a.pop]}
        </svg>
      )}
    </>
  );
});

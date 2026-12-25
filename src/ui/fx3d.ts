/* Match juice in inked cartoon strokes: trail, impacts, aim star, pass call. Every shape is one instance in one mesh. */
import * as THREE from "three";
import { BALL, BAR, FIRE, GOAL, GOLD, LX, type Kick } from "../engine/kick";
import type { Keep } from "./scene3d";

const CREAM = new THREE.Color("#fff6dc"),
  AMBER = new THREE.Color("#ffc21f"),
  FLAME = new THREE.Color("#ff6a1a"),
  RED = new THREE.Color("#f0402c"),
  MINT = new THREE.Color("#5fe0b4"),
  DUST = new THREE.Color("#ead3a2"),
  TURF = [new THREE.Color("#6fae36"), new THREE.Color("#a3d14e"), new THREE.Color("#4b8a2c")],
  PARTY = [AMBER, RED, MINT, CREAM, new THREE.Color("#3f8fe0")];
const INK = "#1c1a2b";
/** pictures in the sheet, 4 by 4 */
const POW = 0,
  PUFF = 1,
  DASH = 2,
  STAR = 3,
  FIRELICK = 4,
  RING = 5,
  BLADE = 6,
  RAYS = 7,
  PASS = 8,
  SPACE = 9,
  CROWN = 10;
/** lies on the grass; drawn over everything */
const FLAT = 1,
  TOP = 2;
type Path = (g: CanvasRenderingContext2D) => void;

/** The words as brush strokes, so no font has to load first. */
const LETTERS: Record<string, number[][]> = {
  P: [[0, 1, 0.05, 0, 0.6, 0.02, 0.75, 0.27, 0.55, 0.52, 0.06, 0.55]],
  A: [
    [0, 1, 0.38, 0, 0.8, 1],
    [0.18, 0.66, 0.64, 0.62],
  ],
  S: [[0.7, 0.1, 0.3, 0, 0.04, 0.25, 0.36, 0.48, 0.7, 0.72, 0.4, 1, 0, 0.88]],
  C: [[0.72, 0.14, 0.35, 0, 0.03, 0.45, 0.25, 0.97, 0.72, 0.86]],
  E: [
    [0.68, 0.02, 0.06, 0.05, 0.03, 0.98, 0.7, 0.94],
    [0.06, 0.5, 0.55, 0.46],
  ],
  "!": [
    [0.26, 0, 0.2, 0.62],
    [0.18, 0.95, 0.19, 0.97],
  ],
};

/** Red is ink (0) or paint (1), green how far the paint goes to white; the instance brings the colour. */
function sheet(keep: Keep) {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!;
  g.lineJoin = g.lineCap = "round";
  const cell = (i: number, draw: () => void) => {
    g.save();
    g.translate((i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 128);
    draw();
    g.restore();
  };
  const inked = (path: Path, fill = "#f00", line = 18) => {
    g.beginPath();
    path(g);
    g.lineWidth = line;
    g.strokeStyle = "#000";
    g.stroke();
    g.fillStyle = fill;
    g.fill();
  };
  const spikes =
    (n: number, out: number, inn: number, wob: number): Path =>
    (g) => {
      for (let i = 0; i < n * 2; i++) {
        const a = (i / n) * Math.PI - Math.PI / 2,
          r = (i % 2 ? inn : out) * (1 - wob * Math.abs(Math.sin(i * 2.3)));
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
    };
  cell(POW, () => {
    inked(spikes(11, 114, 58, 0.24));
    g.fillStyle = "#ff0";
    g.beginPath();
    spikes(11, 70, 36, 0.24)(g);
    g.fill();
  });
  cell(PUFF, () => {
    const blobs = [
      [-46, 18, 46],
      [44, 22, 48],
      [-14, -34, 54],
      [36, -30, 40],
      [0, 40, 50],
    ];
    for (const [fill, more, up] of [
      ["#000", 11, 0],
      ["#f00", 0, 0],
      ["#ff0", -16, -10],
    ] as const) {
      g.fillStyle = fill;
      for (const [x, y, r] of blobs) {
        g.beginPath();
        g.arc(x + up, y + up, r + more, 0, 7);
        g.fill();
      }
    }
  });
  cell(DASH, () => {
    inked((g) => {
      g.moveTo(-6, 118);
      g.quadraticCurveTo(-50, -30, -26, -108);
      g.quadraticCurveTo(4, -122, 28, -100);
      g.quadraticCurveTo(44, -20, -6, 118);
    }, "#ff0");
  });
  cell(STAR, () => {
    inked(spikes(5, 106, 50, 0), "#f00", 22);
    g.fillStyle = "#ff0";
    g.beginPath();
    g.ellipse(-22, -26, 20, 11, -0.7, 0, 7);
    g.fill();
  });
  const lick: Path = (g) => {
    g.moveTo(0, 104);
    g.bezierCurveTo(-104, 96, -84, -6, -34, -34);
    g.bezierCurveTo(-34, -4, -14, 0, -8, -14);
    g.bezierCurveTo(-18, -60, 0, -90, 26, -114);
    g.bezierCurveTo(18, -56, 84, -10, 72, 48);
    g.bezierCurveTo(66, 88, 36, 104, 0, 104);
  };
  cell(FIRELICK, () => {
    inked(lick);
    g.translate(2, 46);
    g.scale(0.5, 0.5);
    g.fillStyle = "#fc0";
    g.beginPath();
    lick(g);
    g.fill();
  });
  cell(RING, () => {
    for (const [w, col] of [
      [34, "#000"],
      [18, "#f00"],
    ] as const) {
      g.lineWidth = w;
      g.strokeStyle = col;
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const a = (i / 60) * Math.PI * 2,
          r = 100 + Math.sin(a * 5) * 3;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.stroke();
    }
  });
  cell(BLADE, () => {
    inked((g) => {
      g.moveTo(-22, 104);
      g.quadraticCurveTo(-34, -10, 28, -108);
      g.quadraticCurveTo(40, 10, 22, 104);
      g.closePath();
    });
  });
  cell(RAYS, () => {
    g.fillStyle = "#ff0";
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2,
        r = i % 2 ? 122 : 88;
      g.beginPath();
      g.moveTo(Math.cos(a - 0.09) * 34, Math.sin(a - 0.09) * 34);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      g.lineTo(Math.cos(a + 0.09) * 34, Math.sin(a + 0.09) * 34);
      g.fill();
    }
  });
  for (const [i, word] of [
    [PASS, "PASS!"],
    [SPACE, "SPACE!"],
  ] as const)
    cell(i, () => {
      inked(
        (g) => {
          g.moveTo(-14, 60);
          g.bezierCurveTo(-140, 66, -132, -76, -20, -74);
          g.bezierCurveTo(132, -84, 140, 58, 26, 60);
          g.lineTo(-6, 108);
          g.closePath();
        },
        "#ff0",
        14,
      );
      const step = 172 / word.length,
        w = step * 0.86;
      g.strokeStyle = "#000";
      g.lineWidth = 12;
      [...word].forEach((ch, n) => {
        const x0 = -84 + n * step,
          y0 = -38 + Math.sin(n * 2.1) * 5;
        for (const s of LETTERS[ch]) {
          g.beginPath();
          for (let q = 0; q < s.length; q += 2) g.lineTo(x0 + s[q] * w, y0 + s[q + 1] * 64);
          g.stroke();
        }
      });
    });
  cell(CROWN, () => {
    for (let i = 0; i < 10; i++) {
      g.save();
      g.rotate((i / 10) * Math.PI * 2);
      inked(
        (g) => {
          g.moveTo(-24, -72);
          g.lineTo(4, -112);
          g.lineTo(24, -72);
          g.closePath();
        },
        "#f00",
        12,
      );
      g.restore();
    }
  });
  const t = keep(new THREE.CanvasTexture(c));
  t.anisotropy = 4;
  return t;
}

const MAX = 320, // shapes on screen at once
  TAIL = 22; // trail points, one per 1/60 s
const REST = {
  pic: 0,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  /** pull down, and how fast it stops */
  g: 0,
  drag: 0,
  t: 0,
  life: 0,
  w: 1,
  h: 1,
  /** >0: swells and fades. 0: pops in and shrinks away */
  grow: 0,
  rot: 0,
  spin: 0,
  /** points along its flight */
  aim: false,
  col: CREAM,
};
type Bit = typeof REST;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Call `tick` once a picture with REAL seconds (not slowed ones). `slow` is what to multiply the match clock by. */
export function makeFx(scene: THREE.Scene, keep: Keep, calm: boolean) {
  // ── every shape
  const geo = keep(new THREE.InstancedBufferGeometry()),
    quad = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0],
    slot = (name: string, n: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
  geo.setAttribute("position", new THREE.Float32BufferAttribute(quad, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const aP = slot("aP", 4),
    aA = slot("aA", 4),
    aC = slot("aC", 4),
    aM = slot("aM", 3),
    ink = new THREE.Color(INK),
    base = { transparent: true, depthWrite: false, side: THREE.DoubleSide };
  const shapes = new THREE.Mesh(
    geo,
    keep(
      new THREE.ShaderMaterial({
        ...base,
        uniforms: { uS: { value: sheet(keep) }, uI: { value: ink } },
        vertexShader: `attribute vec4 aP, aA, aC; attribute vec3 aM; varying vec2 vU; varying vec4 vC;
          void main(){
            vec3 r, u;
            if (dot(aA.xyz, aA.xyz) > 1e-4) { u = normalize(aA.xyz); r = normalize(cross(u, cameraPosition - aP.xyz)); }
            else {
              bool flat_ = aM.z == 1.;
              vec3 a = flat_ ? vec3(1,0,0) : vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]),
                   b = flat_ ? vec3(0,0,-1) : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
              float c = cos(aM.y), s = sin(aM.y);
              r = a * c + b * s; u = b * c - a * s;
            }
            // bursts stand a step behind whoever made them, so they never cover him
            vec3 at = aP.xyz;
            if (aM.x == 0. || aM.x == 7.) at.xz -= normalize(cameraPosition.xz - at.xz) * 1.1;
            vU = (vec2(mod(aM.x, 4.), 3. - floor(aM.x / 4.)) + position.xy + .5) / 4.;
            vC = aC;
            gl_Position = projectionMatrix * viewMatrix * vec4(at + r * position.x * aP.w + u * position.y * aA.w, 1.);
            if (aM.z == 2.) gl_Position.z = -.98 * gl_Position.w;
          }`,
        fragmentShader: `uniform sampler2D uS; uniform vec3 uI; varying vec2 vU; varying vec4 vC;
          void main(){
            vec4 t = texture2D(uS, vU);
            float a = t.a * vC.a;
            if (a < .02) discard;
            gl_FragColor = vec4(mix(uI, mix(vC.rgb, vec3(1.,.98,.92), t.g), t.r), a);
            #include <colorspace_fragment>
          }`,
      }),
    ),
  );
  shapes.frustumCulled = false;
  shapes.renderOrder = 6;
  let n = 0;
  const put = (
    pic: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    col: THREE.Color,
    a = 1,
    rot = 0,
    mode = 0,
    ax = 0,
    ay = 0,
    az = 0,
  ) => {
    if (n >= MAX) return;
    aP.setXYZW(n, x, y, z, w);
    aA.setXYZW(n, ax, ay, az, h);
    aC.setXYZW(n, col.r, col.g, col.b, a);
    aM.setXYZ(n++, pic, rot, mode);
  };
  const bits: Bit[] = Array.from({ length: MAX - 24 }, () => ({ ...REST })); // the rest are for markers
  let next = 0;
  const add = (b: Partial<Bit>) => {
    Object.assign(bits[next], REST, b);
    next = (next + 1) % bits.length;
  };
  const pop = (pic: number, x: number, y: number, z: number, size: number, col: THREE.Color, life: number, grow = 0) =>
    add({ pic, x, y, z, w: size, h: size, col, life, grow, rot: rnd(0, 6) });
  /** Things thrown out from a point; `up` lifts them all. */
  const spray = (num: number, v: number, up: number, b: Partial<Bit>, cols: THREE.Color[]) => {
    for (let i = 0; i < num; i++) {
      const a = rnd(0, Math.PI * 2),
        s = v * rnd(0.45, 1),
        k = rnd(0.7, 1.25);
      add({
        ...b,
        vx: Math.cos(a) * s + (b.vx ?? 0),
        vz: Math.sin(a) * s + (b.vz ?? 0),
        vy: rnd(0.4, 1) * up,
        w: b.w! * k,
        h: b.h! * k,
        rot: rnd(0, 6),
        life: b.life! * rnd(0.7, 1.1),
        col: cols[i % cols.length],
      });
    }
  };

  // ── the trail
  const tail = Array.from({ length: TAIL }, () => ({ x: 0, y: 0, z: 0, t: 9 })),
    tg = keep(new THREE.BufferGeometry()),
    dyn = (name: string, size: number) => {
      const a = new THREE.BufferAttribute(new Float32Array(TAIL * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
      tg.setAttribute(name, a);
      return a;
    },
    tP = dyn("position", 3),
    tD = dyn("aD", 3),
    tU = dyn("aU", 2),
    tri: number[] = [];
  for (let i = 0; i < TAIL - 1; i++) tri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  tg.setIndex(tri);
  const tu = { uT: { value: 0 }, uK: { value: 0 }, uW: { value: 0 }, uI: { value: ink } },
    ribbon = new THREE.Mesh(
      tg,
      keep(
        new THREE.ShaderMaterial({
          ...base,
          uniforms: tu,
          vertexShader: `attribute vec3 aD; attribute vec2 aU; uniform float uW; varying vec2 vU;
            void main(){
              vU = aU;
              vec3 s = cross(aD, cameraPosition - position);
              gl_Position = projectionMatrix * viewMatrix * vec4(position + s / max(length(s), 1e-4) * aU.y * uW, 1.);
            }`,
          // uK 0 chalk, 1 gold, 2 on fire; the stroke is solid at the ball and breaks into bristles behind it
          fragmentShader: `uniform float uT, uK; uniform vec3 uI; varying vec2 vU;
            float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
            float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
              return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
            void main(){
              float u = vU.x, y = vU.y, fire = step(1.5, uK), gold = step(.5, uK);
              float wide = mix(.72, .95, fire) * (1. - u * mix(.7, .5, fire)) * sqrt(smoothstep(-.012, .09, u));
              y += sin(u * 13. - uT * 9.) * u * .3;
              wide -= fire * smoothstep(.08, .7, u) * .8 * n(vec2(u * 8. - uT * 16., y * 3. + uT * 2.)) + (1. - fire) * .1 * n(vec2(u * 12., y * 2.));
              float d = wide - abs(y);
              float dry = n(vec2(u * 4., y * 11. + 3.)) - smoothstep(.12, .95, u) * .95;
              if (d < 0. || (fire < .5 && dry < -.12) || u > .98) discard;
              vec3 c = mix(vec3(1., .95, .8), vec3(1., .56, .02), gold);
              if (gold > .5 && abs(y) < wide * .4) c = vec3(1., .86, .3);
              if (fire > .5) c = d > wide * .62 - u * .1 ? vec3(1., .85, .32) : d > wide * .32 ? vec3(1., .36, .02) : vec3(.86, .07, .03);
              c = mix(c, uI, step(d, .13) + (1. - fire) * step(dry, -.04) * .5);
              gl_FragColor = vec4(c, mix(.85, 1., gold));
              #include <colorspace_fragment>
            }`,
        }),
      ),
    );
  ribbon.frustumCulled = false;
  ribbon.renderOrder = 5;
  scene.add(ribbon, shapes);

  let time = 0,
    trauma = 0,
    punch = 0,
    stop = 0,
    bike = 0,
    beat = 0,
    gold = false,
    flying = false,
    said = -1,
    word = PASS,
    call = 0;
  const out = { shake: 0, slow: 1, punch: 0 };

  function trail(dt: number, k: Kick) {
    const b = k.ball,
      v = Math.hypot(b.vx, b.vy, b.vz),
      y = b.y + BALL * 0.35,
      on = k.owner < 0 && k.phase === "play" && v > 9,
      jump = Math.hypot(b.x - tail[0].x, b.z - tail[0].z) > 3;
    // a fresh kick starts a fresh stroke; one that ends dries up quickly
    for (const p of tail) p.t += jump || (on && !flying) ? 9 : on ? dt : dt * 3;
    flying = on;
    if (on) {
      // the first point rides on the ball; a new one is laid every 1/60 s
      if (tail[1].t >= 1 / 60) tail.unshift(tail.pop()!);
      Object.assign(tail[0], { x: b.x, y, z: b.z, t: 0 });
    }
    tu.uK.value = k.hot ? 2 : gold ? 1 : 0;
    tu.uW.value = k.hot ? 0.62 : gold ? 0.42 : 0.2 + clamp((v - 9) / 16) * 0.16;
    ribbon.visible = tail[1].t < TAIL / 60;
    if (!ribbon.visible) return;
    const len = Math.max(2, tail.filter((p) => p.t < TAIL / 60).length) - 1;
    for (let i = 0; i < TAIL; i++) {
      const p = tail[i],
        live = p.t < TAIL / 60,
        // dead points fold up onto the last live one
        q = live ? p : tail[Math.max(0, i - 1)],
        a = tail[Math.max(0, i - 1)],
        c = tail[Math.min(TAIL - 1, i + 1)],
        e = c.t < TAIL / 60 ? c : p;
      if (!live) Object.assign(p, { x: q.x, y: q.y, z: q.z });
      for (const s of [0, 1]) {
        tP.setXYZ(i * 2 + s, p.x, p.y, p.z);
        tD.setXYZ(i * 2 + s, a.x - e.x, a.y - e.y, a.z - e.z);
        tU.setXY(i * 2 + s, Math.min(1, i / len), s * 2 - 1);
      }
    }
    tP.needsUpdate = tD.needsUpdate = tU.needsUpdate = true;
  }

  function events(k: Kick) {
    const { x, y, z, vx, vz } = k.ball,
      has = (b: Kick["beats"][number]) => k.beats.includes(b),
      jolt = (shake: number, zoom = 0) => {
        trauma = Math.max(trauma, shake);
        punch = Math.max(punch, zoom);
      };
    if (has("kick") || has("pass")) gold = false;
    if (has("pass")) pop(POW, x, y + 0.1, z, 0.7, CREAM, 0.14);
    if (has("kick")) {
      const lit = k.hot,
        l = Math.hypot(vx, vz) || 1;
      pop(POW, x, y + 0.15, z, lit ? 3.2 : 1.7, lit ? FLAME : AMBER, lit ? 0.3 : 0.2);
      for (let i = 0; i < (lit ? 10 : 5); i++) {
        const s = rnd(4, 9);
        add({
          pic: DASH,
          x,
          y: y + 0.2,
          z,
          vx: (-vx / l) * s + rnd(-4, 4),
          vy: rnd(1, 5),
          vz: (-vz / l) * s + rnd(-4, 4),
          drag: 5,
          w: 0.16,
          h: 0.7,
          aim: true,
          life: rnd(0.16, 0.3),
          col: lit ? FLAME : CREAM,
        });
      }
      jolt(lit ? 0.7 : 0.3, lit ? 0.8 : 0.15);
      if (lit) {
        stop = Math.max(stop, 0.08);
        spray(12, 5, 6, { pic: FIRELICK, x, y, z, w: 0.6, h: 0.6, g: 5, drag: 2, life: 0.55 }, [FLAME, AMBER, RED]);
      }
    }
    if (has("gold")) {
      gold = true;
      if (!calm) pop(RAYS, x, y + 0.3, z, 4.6, AMBER, 0.24, 0.5);
      spray(8, 4, 5, { pic: STAR, x, y, z, w: 0.42, h: 0.42, g: 9, spin: 6, life: 0.55 }, [AMBER]);
      jolt(0.4, 0.45);
    }
    if (has("bicycle")) {
      bike = 0.45;
      pop(POW, x, y, z, 2.8, AMBER, 0.34);
      if (!calm) pop(RAYS, x, y, z, 5, CREAM, 0.4, 0.4);
      jolt(0.45, 0.7);
    }
    if (has("tackle")) {
      spray(7, 3, 2, { pic: PUFF, x, y: 0.35, z, w: 0.95, h: 0.95, drag: 4, life: 0.5 }, [DUST, CREAM]);
      spray(8, 3.5, 5, { pic: BLADE, x, y: 0.1, z, w: 0.18, h: 0.45, g: 14, spin: 9, life: 0.5 }, TURF);
      pop(POW, x, 0.6, z, 1.3, CREAM, 0.16);
      jolt(0.42);
    }
    if (has("post")) {
      const px = Math.sign(x) * LX;
      for (const [s, life] of [
        [1.1, 0.3],
        [1.9, 0.4],
      ])
        pop(RING, px, y, z, s, CREAM, life, 1.1);
      pop(POW, px, y, z, 1.6, AMBER, 0.2);
      spray(9, 6, 5, { pic: DASH, x: px, y, z, w: 0.11, h: 0.5, g: 8, aim: true, life: 0.35 }, [CREAM, AMBER]);
      jolt(0.5, 0.2);
    }
    if (has("goal")) {
      const s = Math.sign(x),
        lit = k.hot;
      stop = Math.max(stop, 0.1);
      jolt(1, 1);
      // the net throws sparks back at us, then the mouth of the goal goes up
      spray(16, 5, 6, { pic: DASH, x: s * (LX + 1), y, z, vx: -s * 4, w: 0.12, h: 0.6, g: 9, aim: true, life: 0.55 }, [
        CREAM,
        AMBER,
      ]);
      pop(POW, s * LX, 1.4, z * 0.6, lit ? 6.5 : 5, lit ? FLAME : AMBER, 0.42);
      if (!calm) pop(RAYS, s * LX, 1.4, z * 0.6, 8, CREAM, 0.4, 0.6);
      pop(RING, s * LX, 1.3, z * 0.6, 3.2, CREAM, 0.42, 1.2);
      for (const side of [-1, 0, 1]) {
        const at = { x: s * (LX + 0.2), z: side * GOAL, vx: -s * 3 };
        spray(7, 5.5, 11, { ...at, pic: STAR, y: 1, w: 0.62, h: 0.62, g: 11, drag: 0.5, spin: 5, life: 1.5 }, PARTY);
        spray(9, 6, 13, { ...at, pic: BLADE, y: 1.2, w: 0.2, h: 0.4, g: 8, drag: 1.1, spin: 11, life: 1.9 }, PARTY);
        spray(4, 3, 2, { ...at, pic: PUFF, y: 0.5, w: 1.3, h: 1.3, drag: 3, life: 0.8 }, [CREAM, DUST]);
        if (lit) spray(6, 3, 7, { ...at, pic: FIRELICK, y: 0.4, w: 1, h: 1.2, drag: 1, life: 0.9 }, [FLAME, RED]);
      }
    }
  }

  /** What men give off while they do something. `go` is how many 1/30 s have passed: usually 0 or 1. */
  function men(go: number, k: Kick) {
    k.men.forEach((m, i) => {
      const cx = Math.cos(m.dir),
        cz = Math.sin(m.dir),
        left = k.fire[m.side],
        live = k.phase !== "goal" && k.phase !== "over";
      if (left > 0 && live) {
        // it gutters before it goes out
        const a = left > 1.6 || Math.sin(time * 22) > 0 ? 1 : 0.35,
          s = (k.active[m.side] === i ? 2.3 : 1.8) * (1 + Math.sin(time * 9 + i) * 0.05);
        put(CROWN, m.x, 0.04, m.z, s, s, left > FIRE / 2 ? AMBER : FLAME, a, time * 1.6, FLAT);
      }
      for (let j = 0; j < go; j++) {
        if (m.burst > 0)
          for (let q = 0; q < 2; q++)
            add({
              pic: DASH,
              x: m.x - cx * rnd(0.5, 1.1) - cz * rnd(-0.5, 0.5),
              y: rnd(0.25, 1.7),
              z: m.z - cz * rnd(0.5, 1.1) + cx * rnd(-0.5, 0.5),
              vx: cx * 1.5,
              vz: cz * 1.5,
              w: 0.17,
              h: rnd(1.3, 2.3),
              aim: true,
              life: 0.24,
            });
        if (m.burst > 0.12) {
          const s = rnd(0.35, 0.85);
          add({
            pic: PUFF,
            x: m.x,
            y: rnd(0.15, 0.4),
            z: m.z,
            vy: 0.7,
            w: s,
            h: s,
            rot: rnd(0, 6),
            life: 0.35,
            col: DUST,
          });
        }
        if (m.slide > 0) {
          const s = rnd(0.25, 0.7),
            at = { x: m.x + cx * 0.6, z: m.z + cz * 0.6, vx: cx * 3.5, vz: cz * 3.5 };
          spray(4, 2.2, 5.5, { ...at, pic: BLADE, y: 0.08, w: 0.2, h: 0.5, g: 14, spin: 8, life: 0.55 }, TURF);
          add({
            pic: PUFF,
            x: m.x,
            y: 0.2,
            z: m.z + rnd(-0.3, 0.3),
            vy: 0.6,
            w: s,
            h: s,
            rot: rnd(0, 6),
            life: 0.35,
            col: DUST,
          });
        }
        if (left > 0 && live && Math.random() < 0.4) {
          const a = rnd(0, 6.3),
            star = Math.random() < 0.3,
            s = star ? 0.26 : rnd(0.3, 0.5);
          add({
            pic: star ? STAR : FIRELICK,
            x: m.x + Math.cos(a) * 0.55,
            y: 0.2,
            z: m.z + Math.sin(a) * 0.55,
            vy: rnd(1.4, 2.6),
            w: s,
            h: s * 1.25,
            life: rnd(0.4, 0.7),
            col: star ? AMBER : FLAME,
          });
        }
      }
    });
  }

  function markers(dt: number, k: Kick) {
    const c = k.charge[0],
      mine = k.phase === "play" && (k.owner === k.active[0] || k.spot === 1);
    if (c > 0 && mine) {
      // same sums as Kick.shoot, so the star is where a perfect strike goes
      const x = LX,
        y = Math.min(BAR - 0.2, 0.25 + c * 1.45),
        z = k.aim[0] * (k.goalHalf(0) - 0.4),
        sweet = c >= GOLD[0] && c <= GOLD[1],
        late = c > GOLD[1],
        s = sweet ? 1.15 + Math.sin(time * 30) * 0.08 : 0.95,
        r = 1.35 + Math.max(0, GOLD[0] - c) * 3.4;
      put(DASH, x, y / 2, z, 0.09, y, CREAM, 0.9, 0, TOP, 0, 1, 0);
      put(RING, x, 0.04, z, 0.6, 0.6, CREAM, 0.9, 0, FLAT);
      put(RING, x, y, z, r, r, sweet ? AMBER : late ? RED : CREAM, 1, time * 2, TOP);
      put(STAR, x, y, z, s, s, late ? RED : AMBER, 1, Math.sin(time * 5) * 0.12, TOP);
    }
    // `mate` can be left over from before a tackle, so only trust it while he has the ball
    const m = mine ? k.men[k.mate] : undefined,
      show = !!m && m.side === 0;
    if (!show || said !== k.mate) call = 0;
    said = k.mate;
    if (!show) return;
    const s = 1.55 + Math.sin(time * 6) * 0.07;
    put(RING, m.x, 0.05, m.z, s, s, k.free ? MINT : CREAM, k.free ? 1 : 0.7, 0, FLAT);
    if (k.free && !call) word = m.x - k.men[k.owner].x > 3.5 ? SPACE : PASS;
    call = clamp(call + (k.free ? dt : -dt) * 7);
    const q = 1.75 * call * (1 + Math.sin(call * Math.PI) * 0.25);
    if (call) put(word, m.x + 0.1, 3.05 + Math.sin(time * 7) * 0.05, m.z, q, q, CREAM, 1, 0.05, TOP);
  }

  return {
    tick(dt: number, k: Kick) {
      time += dt;
      n = 0;
      stop = Math.max(0, stop - dt);
      bike = Math.max(0, bike - dt);
      trauma = Math.max(0, trauma - dt * 2.2);
      punch = Math.max(0, punch - dt * 3.5);
      events(k);
      out.slow = calm ? 1 : stop ? 0.05 : bike ? 0.35 : 1;
      out.shake = calm ? 0 : trauma;
      out.punch = calm ? 0 : punch;
      trail(dt * out.slow, k);
      tu.uT.value = time;
      beat += dt * out.slow * 30;
      const go = Math.floor(beat);
      beat -= go;
      men(go, k);
      for (const b of bits) {
        if (b.t >= b.life) continue;
        const d = Math.exp(-b.drag * dt);
        b.t += dt;
        b.vx *= d;
        b.vz *= d;
        b.vy = b.vy * d - b.g * dt;
        b.x += b.vx * dt;
        b.y = Math.max(0.05, b.y + b.vy * dt);
        b.z += b.vz * dt;
        b.rot += b.spin * dt;
        const q = Math.min(1, b.t / b.life),
          s = b.grow
            ? 0.4 + q * (0.6 + b.grow)
            : Math.min(1, 0.45 + q * 5) * (q > 0.55 ? 1 - ((q - 0.55) / 0.45) ** 2 : 1),
          a = b.grow ? 1 - q * q : 1;
        if (b.aim) put(b.pic, b.x, b.y, b.z, b.w * s, b.h * s, b.col, a, 0, 0, b.vx, b.vy, b.vz);
        else put(b.pic, b.x, b.y, b.z, b.w * s, b.h * s, b.col, a, b.rot);
      }
      markers(dt, k);
      geo.instanceCount = n;
      for (const a of [aP, aA, aC, aM]) a.needsUpdate = true;
      return out;
    },
  };
}

/* Power-ups on the pitch and what they do to the men, in the same inked toon colours. Nothing here decides anything:
   every picture is laid out afresh from the match, into a handful of instanced meshes that hide when empty. */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { BAR, GOAL, LX, POWERS, type Kick, type Power } from "../engine/kick";
import { ramp } from "./body3d";
import type { Keep } from "./scene3d";

/** Must match the rules: seconds a pickup lies there, how much a goal widens, how big a giant is drawn. */
const STAY = 9,
  WIDER = 1.5,
  BIG = 1.35;
const FALL = 0.45;
const POWER_COLOR: Record<Power, string> = {
  rocket: "#ff5630",
  turbo: "#ffc81e",
  freeze: "#4fd2ff",
  giant: "#a45cf5",
  magnet: "#ff3f86",
  wide: "#3569ff",
};

type Part = [THREE.BufferGeometry, string];
/** x, y, x, y … */
const path = (p: number[]) => Array.from({ length: p.length / 2 }, (_, i) => new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
const slab = (pts: number[], deep = 0.2) => {
  const s = new THREE.Shape(path(pts));
  return new THREE.ExtrudeGeometry(s, {
    depth: deep,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
  }).translate(0, 0, -deep / 2);
};
const ball = (r: number, x: number, y: number, z = 0) => new THREE.SphereGeometry(r, 16, 12).translate(x, y, z);
/** A fat rod from one point to another. */
const rod = (r: number, x: number, y: number, X: number, Y: number) =>
  new THREE.CapsuleGeometry(r, Math.hypot(X - x, Y - y), 5, 12)
    .rotateZ(Math.atan2(Y - y, X - x) - Math.PI / 2)
    .translate((x + X) / 2, (y + Y) / 2, 0);
const both = (f: (s: number) => Part[]) => [-1, 1].flatMap(f);

/** Each about a metre across, facing +z. */
const ICONS: Record<Power, () => Part[]> = {
  rocket: () => {
    const hull = (pts: number[]) => new THREE.LatheGeometry(path(pts), 20),
      out: Part[] = [
        [hull([0, -0.32, 0.15, -0.32, 0.23, -0.12, 0.24, 0.08, 0.19, 0.27]), "#fffaf0"],
        [hull([0.2, 0.26, 0.13, 0.42, 0.05, 0.53, 0, 0.56]), "#ff4a2a"],
        [ball(0.11, 0, 0.09, 0.19), "#35b6ff"],
        [new THREE.ConeGeometry(0.15, 0.32, 14).rotateX(Math.PI).translate(0, -0.5, 0), "#ffb21e"],
      ];
    for (let i = 0; i < 4; i++)
      out.push([slab([0.17, -0.02, 0.42, -0.26, 0.42, -0.46, 0.13, -0.3], 0.07).rotateY((i * Math.PI) / 2), "#ff4a2a"]);
    for (const [g] of out) g.rotateZ(-0.5);
    return out;
  },
  turbo: () => [
    [slab([0.12, 0.56, -0.34, -0.06, -0.06, -0.06, -0.16, -0.56, 0.36, 0.12, 0.07, 0.12, 0.28, 0.56], 0.24), "#ffd21f"],
  ],
  freeze: () =>
    [0, 1, 2, 3, 4, 5].flatMap((i): Part[] =>
      (
        [
          [rod(0.07, 0, 0, 0, 0.46), "#f4fdff"],
          [rod(0.05, 0, 0.26, 0.15, 0.4), "#8be4ff"],
          [rod(0.05, 0, 0.26, -0.15, 0.4), "#8be4ff"],
        ] as Part[]
      ).map(([g, c]) => [g.rotateZ((i * Math.PI) / 3), c]),
    ),
  giant: () => [
    [ball(0.15, 0, 0.36), "#f0b58a"],
    [new THREE.SphereGeometry(0.157, 16, 8, 0, 7, 0, 1.3).translate(0, 0.37, -0.015), "#4a2a1c"],
    [slab([-0.3, 0.17, -0.15, -0.2, 0.15, -0.2, 0.3, 0.17], 0.22), "#a45cf5"],
    ...both((s) => [
      [rod(0.12, s * 0.3, 0.12, s * 0.46, 0.14), "#f0b58a"],
      [rod(0.095, s * 0.5, 0.14, s * 0.44, 0.4), "#f0b58a"],
      [ball(0.12, s * 0.4, 0.45), "#f0b58a"],
      [rod(0.11, s * 0.12, -0.24, s * 0.17, -0.42), "#fffaf0"],
      [ball(0.12, s * 0.19, -0.5, 0.04), "#2b2540"],
    ]),
  ],
  magnet: () => [
    [new THREE.TorusGeometry(0.3, 0.14, 12, 24, Math.PI).rotateZ(Math.PI).translate(0, -0.08, 0), "#f2303f"],
    ...both((s) => [
      [new THREE.CylinderGeometry(0.14, 0.14, 0.24, 16).translate(s * 0.3, 0.04, 0), "#f2303f"],
      [new THREE.CylinderGeometry(0.145, 0.145, 0.2, 16).translate(s * 0.3, 0.26, 0), "#fffaf0"],
    ]),
  ],
  wide: () => [
    [rod(0.055, -0.24, 0.32, 0.24, 0.32), "#fffaf0"],
    ...both((s) => [
      [rod(0.055, s * 0.24, -0.34, s * 0.24, 0.32), "#fffaf0"],
      [
        slab([0.34, 0.09, 0.46, 0.09, 0.46, 0.25, 0.7, 0, 0.46, -0.25, 0.46, -0.09, 0.34, -0.09]).rotateY(
          s < 0 ? Math.PI : 0,
        ),
        "#ffd21f",
      ],
    ]),
  ],
};

/** The parts in one coloured lump, and the same lump a little fatter for the ink line round it. */
function build(parts: Part[]) {
  const geo = mergeGeometries(
    parts.map(([src, col]) => {
      const g = src.index ? src.toNonIndexed() : src,
        c = new THREE.Color(col);
      g.deleteAttribute("uv");
      g.setAttribute(
        "color",
        new THREE.Float32BufferAttribute(
          Array.from({ length: g.getAttribute("position").count }, () => c.toArray()).flat(),
          3,
        ),
      );
      return g;
    }),
  )!;
  let fat = geo.clone();
  // corners must share a normal or the line splits open there
  for (const a of ["normal", "color"]) fat.deleteAttribute(a);
  fat = mergeVertices(fat, 1e-3);
  fat.computeVertexNormals();
  const p = fat.getAttribute("position"),
    n = fat.getAttribute("normal");
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, p.getX(i) + n.getX(i) * 0.04, p.getY(i) + n.getY(i) * 0.04, p.getZ(i) + n.getZ(i) * 0.04);
  return [geo, fat];
}

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  life: number;
  size: number;
  color: string;
  g: number;
}
type Lying = Kick["pickups"][number];

export function makePickups(scene: THREE.Scene, keep: Keep, calm: boolean) {
  const time = { value: 0 },
    o = new THREE.Object3D(),
    tint = new THREE.Color(),
    all: THREE.InstancedMesh[] = [];
  const many = (g: THREE.BufferGeometry, m: THREE.Material, max: number) => {
    const x = keep(new THREE.InstancedMesh(keep(g), m, max));
    x.setColorAt(0, tint.set("#ffffff"));
    g.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(max), 1));
    x.frustumCulled = false;
    x.count = 0;
    all.push(x);
    scene.add(x);
    return x;
  };
  /** One more copy of `m` in this frame's picture. */
  const put = (
    m: THREE.InstancedMesh,
    [x, y, z]: number[],
    [sx, sy, sz]: number[],
    yaw = 0,
    color = "#ffffff",
    alpha = 1,
  ) => {
    if (m.count >= m.instanceMatrix.count) return;
    o.position.set(x, y, z);
    o.rotation.y = yaw;
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    m.setMatrixAt(m.count, o.matrix);
    m.setColorAt(m.count, tint.set(color));
    m.geometry.getAttribute("aA").setX(m.count++, alpha);
  };
  /** See-through stuff: `glsl` sets `a` (and may touch `c`) from vU (uv), vF (1 facing us, 0 at the rim), vN and uT. */
  const glass = (glsl: string, side: THREE.Side = THREE.FrontSide) => {
    const m = keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side }));
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = time;
      const v = "varying vec2 vU; varying float vF, vA, vTop; varying vec3 vN;\n";
      s.vertexShader = `attribute float aA; ${v}${s.vertexShader}`.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vU = uv; vA = aA; vTop = normal.y; mat3 im = mat3(instanceMatrix);
        vN = normalize(normalMatrix * (im * (normal / vec3(dot(im[0],im[0]), dot(im[1],im[1]), dot(im[2],im[2])))));
        vF = abs(dot(vN, normalize(mvPosition.xyz)));`,
      );
      s.fragmentShader = `uniform float uT; ${v}${s.fragmentShader}`.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 c = diffuseColor.rgb; float a = 1.; ${glsl} diffuseColor = vec4(c, a * vA);`,
      );
    };
    m.customProgramCacheKey = () => glsl;
    return m;
  };
  const toon = keep(new THREE.MeshToonMaterial({ gradientMap: ramp(keep) })),
    paint = keep(new THREE.MeshToonMaterial({ gradientMap: toon.gradientMap, vertexColors: true })),
    ink = keep(new THREE.MeshBasicMaterial({ color: "#1c1a2b", side: THREE.BackSide })),
    icons = Object.fromEntries(
      POWERS.map((k) => {
        const [geo, fat] = build(ICONS[k]()),
          body = many(geo, paint, 4);
        body.castShadow = true;
        return [k, [body, many(fat, ink, 4)]];
      }),
    ) as Record<Power, THREE.InstancedMesh[]>,
    bubble = many(
      new THREE.SphereGeometry(0.86, 28, 20),
      glass(`a = .07 + .85 * smoothstep(.6, .22, vF);
        if (vF < .2) c *= .45;
        if (dot(vN, normalize(vec3(-.45,.62,.64))) > .978) { c = vec3(1.); a = .95; }`),
      8,
    ),
    beam = many(
      new THREE.CylinderGeometry(0.62, 0.5, 1, 24, 1, true).translate(0, 0.5, 0),
      glass(
        "a = pow(max(0., 1. - vU.y), 1.4) * .5 * smoothstep(0., .12, vU.y) * smoothstep(.05, .8, vF); c = mix(c, vec3(1.), .25);",
      ),
      8,
    ),
    ring = many(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      glass(`vec2 q = vU * 2. - 1.; float d = length(q), w = fract(uT * .7);
        float dash = step(.3, fract(atan(q.y, q.x) * 1.2732 + uT * .5));
        a = d > 1. ? 0. : max(max(step(.84, d) * dash, step(.68, d) * step(d, .76)), .3 * step(d, .68));
        a = max(a, step(abs(d - w), .05) * (1. - w));`),
      8,
    ),
    hoop = many(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), glass(""), 8),
    glow = many(new THREE.SphereGeometry(1, 16, 12), glass("a = vF * vF * vF; c = mix(c, vec3(1.,.95,.7), a * a);"), 4),
    // a tapering flash that trails off backwards
    streak = many(
      new THREE.ConeGeometry(1, 1, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5),
      glass("a = .9 * (1. - vU.y * .8);"),
      40,
    ),
    ice = many(
      new THREE.CylinderGeometry(0.92, 1.06, 2.25, 4, 1).rotateY(Math.PI / 4).translate(0, 1.1, 0),
      glass(`float side = fract(vU.x * 4.), e = min(min(side, 1. - side) * .9, min(vU.y, 1. - vU.y) * 2.);
        float s = side + vU.y * .7;
        if (vTop > .8) { e = .3; s = 0.; c = mix(c, vec3(1.), .35); } a = .38;
        if (e < .08 || s > .5 && s < .58 || s > .63 && s < .66) { c = vec3(.95,1.,1.); a = .85; }
        if (e < .03) { c = vec3(.1,.3,.5); a = .9; }`),
      8,
    ),
    arc = many(
      new THREE.TorusGeometry(1, 0.06, 6, 20, 1.7).rotateZ(Math.PI / 2 - 0.85).rotateX(Math.PI / 2),
      glass(""),
      12,
    ),
    mouth = many(
      new THREE.PlaneGeometry(1, 1),
      glass(
        `float x = abs(vU.x - .5) * 2., y = abs(vU.y - .5);
        float v = fract(x * 2.5 + y * 1.6 - uT * 1.1);
        a = .12 + step(.6, v) * (.3 + .35 * x); c = mix(c, vec3(1.), .3 * step(.6, v));
        if (x > .955 || vU.y > .92) { c = vec3(1.,.83,.2); a = .88 + .12 * sin(uT * 6. + x * 9.); }`,
        THREE.DoubleSide,
      ),
      2,
    ),
    bits = many(new THREE.IcosahedronGeometry(1, 1), toon, 160);
  // icons turn towards whichever camera is watching
  let face = 0;
  for (const k of POWERS)
    icons[k][0].onBeforeRender = (_r, _s, cam) => {
      face = Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]);
    };

  const live: Bit[] = [],
    pops: (Lying & { won: boolean; age: number })[] = [],
    steps: number[] = [];
  let was: Lying[] = [],
    iced = [false, false],
    warm = true;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const spray = (n: number, x: number, y: number, z: number, colors: string[], push: number, size: number, g = 9) => {
    for (let i = calm ? n * 0.6 : 0; i < n; i++) {
      const a = rnd(0, 7);
      live.push({
        p: new THREE.Vector3(x, y, z),
        v: new THREE.Vector3(Math.cos(a) * push * rnd(0.4, 1), push * rnd(0.1, 1), Math.sin(a) * push * rnd(0.4, 1)),
        t: 0,
        life: rnd(0.35, 0.75),
        size: size * rnd(0.5, 1),
        color: colors[i % colors.length],
        g,
      });
    }
    live.splice(0, live.length - 160);
  };
  const icon = (k: Power, at: number[], size: number[], yaw: number) => {
    for (const m of icons[k]) put(m, at, size, yaw);
  };

  function lying(k: Kick) {
    for (const p of k.pickups) {
      const col = POWER_COLOR[p.kind],
        old = was.find((w) => w.kind === p.kind && w.x === p.x && w.z === p.z),
        fall = calm ? 1 : Math.min(1, p.t / FALL),
        after = p.t - FALL,
        hop = calm || after < 0 ? 0 : after < 0.4 ? 0.8 * Math.sin((after / 0.4) * Math.PI) : 0,
        squash = calm || after < 0 || after > 0.12 ? 0 : 0.35 * (1 - after / 0.12),
        left = STAY - p.t,
        gone = left < 2.4 && (calm ? false : (left * 3) % 1 < 0.4),
        s = Math.min(1, calm ? p.t * 4 : 1, calm ? Math.max(0.35, left / 2.4) : 1),
        y = 1.12 + (1 - fall * fall) * 9 + hop + (after > 0.4 && !calm ? Math.sin(time.value * 2.6) * 0.08 : 0),
        turn = time.value * 2.4,
        // lingers face on, whips round the edge
        yaw = face + (calm ? 0.35 : turn - 0.42 * Math.sin(turn * 2));
      if (old && old.t < FALL && p.t >= FALL) spray(12, p.x, 0.15, p.z, ["#fff6de", col], 3.4, 0.16);
      put(ring, [p.x, 0.05, p.z], [1.35 * s, 1, 1.35 * s], 0, col);
      // from the top of the bubble up, so it never veils the icon
      put(beam, [p.x, 1.85, p.z], [1, 4.5, 1], 0, col, gone ? 0.35 : 1);
      if (gone) continue;
      const wide = s * (1 + squash);
      icon(p.kind, [p.x, y - squash, p.z], [wide * 1.25, s * (1 - squash) * 1.25, wide * 1.25], yaw);
      put(bubble, [p.x, y - squash, p.z], [wide, s * (1 - squash), wide], 0, col);
    }
    for (const w of was) {
      if (k.pickups.some((p) => p.kind === w.kind && p.x === w.x && p.z === w.z)) continue;
      const won = k.beats.includes("power") && k.got?.kind === w.kind;
      pops.push({ ...w, won, age: 0 });
      spray(won ? 34 : 8, w.x, 1.1, w.z, [POWER_COLOR[w.kind], "#fffaf0", "#ffd94a"], won ? 7 : 2.5, 0.17);
    }
    was = k.pickups.map((p) => ({ ...p }));
  }

  function men(k: Kick, active: number, dt: number) {
    k.men.forEach((m, i) => {
      const mine = k.powers[m.side],
        theirs = k.powers[m.side ? 0 : 1],
        v = Math.hypot(m.vx, m.vz),
        yaw = Math.atan2(Math.cos(m.dir), Math.sin(m.dir)),
        size = mine.giant ? BIG : 1,
        lead =
          i ===
          (k.men[k.owner]?.side === m.side ? k.owner : m.side === k.men[active]?.side ? active : k.active[m.side]);
      /** a spot beside and behind him */
      const by = (side: number, y: number, back: number) => [
        m.x - Math.cos(m.dir) * back * size - Math.sin(m.dir) * side * size,
        y * size,
        m.z - Math.sin(m.dir) * back * size + Math.cos(m.dir) * side * size,
      ];
      // a keeper is only slowed
      if (theirs.freeze && m.role) {
        const up = calm ? 1 : Math.min(1, 0.6 + theirs.freeze * 2);
        put(ice, [m.x, 0, m.z], [size, size * up, size], yaw, "#7fdcff");
      }
      if (mine.turbo && v > 1.5 && !theirs.freeze)
        for (const [side, y, back, n] of [
          [0.34, 0.5, 0.3, 0],
          [-0.34, 0.8, 0.3, 1],
          [0.3, 1.25, 0.25, 2],
          [-0.25, 1.5, 0.25, 3],
        ]) {
          const long = Math.min(2.6, v * 0.34) * (calm ? 0.8 : 0.7 + 0.3 * Math.sin(time.value * 23 + n * 2.1 + i));
          put(
            streak,
            by(side, y, back),
            [0.075, 0.075, long],
            yaw,
            n % 2 ? "#fffbe0" : "#ffc81e",
            Math.min(1, mine.turbo * 3),
          );
        }
      if (mine.rocket && lead)
        for (const s of [-0.15, 0.15]) {
          const beat = calm ? 1 : 1 + 0.18 * Math.sin(time.value * 19 + s * 20);
          put(glow, by(s, 0.16, 0), [0.62 * beat, 0.5 * beat, 0.62 * beat], yaw, "#ff5a1e");
          put(streak, by(s, 0.16, 0.05), [0.2, 0.2, 1.6 * beat], yaw, "#ff5a1e");
          put(streak, by(s, 0.17, 0.04), [0.11, 0.11, 1.05 * beat], yaw, "#ffe45c");
          if (!calm && Math.random() < dt * 9) spray(1, m.x, 0.2, m.z, ["#ffb21e", "#ff5a1e"], 1.6, 0.09, -1);
        }
      if (mine.magnet && lead) {
        const to = k.owner < 0 ? Math.atan2(k.ball.x - m.x, k.ball.z - m.z) : yaw;
        for (let n = 0; n < 3; n++) {
          const q = calm ? (n + 0.5) / 3 : (time.value * 0.8 + n / 3) % 1,
            r = 2.7 - q * 2.1;
          for (const back of [0, Math.PI])
            put(
              arc,
              [m.x, 0.18 + q * 0.5, m.z],
              [r, 1, r],
              to + back,
              n % 2 ? "#ffffff" : "#ff2f5f",
              Math.sin(q * Math.PI),
            );
        }
      }
      // one puff as each heavy boot lands
      const step = Math.floor((m.run * 2.35) / Math.PI);
      if (mine.giant && v > 1 && step !== steps[i]) spray(5, m.x, 0.12, m.z, ["#fff3d6", "#e6d3a8"], 2, 0.26, 1);
      steps[i] = step;
    });
    for (const side of [0, 1] as const) {
      const cold = !!k.powers[side ? 0 : 1].freeze;
      if (cold !== iced[side])
        for (const m of k.men)
          if (m.side === side) spray(cold ? 6 : 14, m.x, 1, m.z, ["#e9fbff", "#7fdcff"], cold ? 2.5 : 4.5, 0.17);
      iced[side] = cold;
      const wide = k.powers[side].wide;
      if (!wide) continue;
      const w = GOAL * WIDER * Math.min(1, 0.7 + wide * 0.6),
        x = (side ? -1 : 1) * LX;
      put(
        mouth,
        [x, (BAR * 1.12) / 2, 0],
        [w * 2, BAR * 1.12, 1],
        Math.PI / 2,
        POWER_COLOR.wide,
        Math.min(1, wide * 2),
      );
      if (!calm && Math.random() < dt * 14)
        spray(1, x, rnd(0.2, BAR), rnd(-w, w), ["#ffffff", "#8fb0ff"], 1, 0.09, -1.5);
    }
  }

  function flying(dt: number) {
    for (const p of pops) {
      p.age += dt;
      const q = p.age / 0.45,
        s = p.won ? 1 + q * 0.7 : 1 - q;
      if (q < 0.45) icon(p.kind, [p.x, 1.12 + q, p.z], [s, s, s], face);
      if (!p.won || q > 1) continue;
      const r = 0.6 + (1 - (1 - q) ** 3) * 2.6;
      put(hoop, [p.x, 0.07, p.z], [r, 1, r], 0, POWER_COLOR[p.kind], 1 - q);
      put(hoop, [p.x, 1.1, p.z], [r * 0.7, 1, r * 0.7], 0, "#ffffff", 1 - q);
    }
    while (pops[0]?.age > 0.45) pops.shift();
    for (const b of live) {
      b.t += dt;
      b.v.y -= b.g * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.06 && b.v.y < 0) b.v.multiplyScalar(0.5).setY(-b.v.y);
      const s = b.size * Math.max(0, 1 - (b.t / b.life) ** 2);
      if (s) put(bits, b.p.toArray(), [s, s, s], 0, b.color);
    }
    for (let i = live.length; i--; ) if (live[i].t > live[i].life) live.splice(i, 1);
  }

  return {
    /** `active`: the man you are moving. */
    tick(dt: number, k: Kick, active: number) {
      time.value += dt;
      for (const m of all) m.count = 0;
      lying(k);
      men(k, active, dt);
      flying(dt);
      for (const m of all) {
        // everything is "seen" once, empty, so no shader is built in the middle of play
        m.visible = warm || m.count > 0;
        if (!m.count) continue;
        for (const a of [m.instanceMatrix, m.instanceColor!, m.geometry.getAttribute("aA")]) a.needsUpdate = true;
      }
      warm = false;
    },
  };
}

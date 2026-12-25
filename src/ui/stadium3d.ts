/* A packed ground for the live match (kick3d.ts): pitch, boards, crowd, roof, lights and goal fireworks.
   What makes each ground different is written down in venues3d.ts and legends3d.ts; here are the parts.
   Everything that moves does so in shaders; the only per-frame work here is a handful of numbers.
   Side 0 attacks +x, so its fans fill that end: a goal is always scored in front of the people who want it. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GOAL, LX, LZ } from "../engine/kick";
import { mulberry32 } from "../engine/rng";
import type { GroundId } from "../engine/rivals";
import type { Keep } from "./scene3d";
import { lit } from "./legends3d";
import { FONT, GOLD, INK, type Place, type Seg } from "./venues3d";

type G2 = CanvasRenderingContext2D;
type Line = [number, number, string][];

// ── the bowl: a rounded rectangle that grows with every row. d = metres back from the front wall
const A = LX + 3.5,
  B = LZ + 2.6,
  R0 = 4,
  SX = A - R0,
  SZ = B - R0;
const FAR: Seg[] = [7, 0, 1],
  NEAR: Seg[] = [3, 4, 5];
const span = (s: Seg, d: number) => (s % 2 ? ((R0 + d) * Math.PI) / 2 : s % 4 ? SZ * 2 : SX * 2);
/** Where you are k (0..1) along a side, d metres back: x, z and which way is out. */
function at(s: Seg, k: number, d: number): [number, number, number, number] {
  const q = k * 2 - 1;
  if (s === 0) return [q * SX, -B - d, 0, -1];
  if (s === 2) return [A + d, q * SZ, 1, 0];
  if (s === 4) return [-q * SX, B + d, 0, 1];
  if (s === 6) return [-A - d, -q * SZ, -1, 0];
  const a = ((s - 1) / 2 - 1 + k) * (Math.PI / 2),
    c = Math.cos(a),
    n = Math.sin(a);
  return [(s < 4 ? SX : -SX) + c * (R0 + d), (s === 1 || s === 7 ? -SZ : SZ) + n * (R0 + d), c, n];
}
/** Pulls an outline (back, up, colour) round the given sides, or along part of one. u runs in metres, v from 0 to 1
    over each strip. */
function sweep(line: Line, sides: Seg[], from = 0, to = 1) {
  const pos: number[] = [],
    col: number[] = [],
    uv: number[] = [],
    c = new THREE.Color();
  for (let i = 0; i + 1 < line.length; i++) {
    const [d0, y0] = line[i],
      [d1, y1, tint] = line[i + 1];
    c.set(tint);
    let u = 0;
    for (const s of sides) {
      const n = s % 2 ? 8 : 1,
        step = (span(s, d0) * (to - from)) / n,
        k = (j: number) => from + ((to - from) * j) / n;
      for (let j = 0; j < n; j++, u += step) {
        const a = at(s, k(j), d0),
          b = at(s, k(j + 1), d0),
          e = at(s, k(j), d1),
          f = at(s, k(j + 1), d1);
        pos.push(a[0], y0, a[1], b[0], y0, b[1], f[0], y1, f[1], a[0], y0, a[1], f[0], y1, f[1], e[0], y1, e[1]);
        uv.push(u, 0, u + step, 0, u + step, 1, u, 0, u + step, 1, u, 1);
        for (let v = 0; v < 6; v++) col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

const high = (i: number) => [5.5 + i * 0.76, 5.75 + i * 0.63];
const glsl = (c: number[]) => `vec3(${c.map((x) => x.toFixed(3)).join()})`;

/** Shared by everything that always faces the camera. */
const FACE = `
  vec4 face(vec3 p, vec2 q){ vec4 m = modelViewMatrix * vec4(p, 1.); m.xy += q; return projectionMatrix * m; }
  float h1(float x){ return fract(sin(x * 91.17) * 43758.5453); }`;

export function stadium(
  scene: THREE.Scene,
  keep: Keep,
  phone: boolean,
  opts: { home: string; away: string; names: [string, string]; calm: boolean; venue: GroundId; night: boolean },
) {
  const v = lit(opts.venue, opts.night),
    dim = v.dim ?? 1,
    // painted scenery under coloured light; the signs of the big bowls are lit from inside
    shade = v.neon ? (v.rows[3] ? "vec3(1.05)" : "vec3(.62, .42, .95)") : `vec3(${dim.toFixed(2)})`,
    [CYAN, PINK] = (v.neon ?? ["#8fb2ff", "#8fb2ff"]).map((c) => new THREE.Color(c)),
    [HRISE, HTREAD, ROOF, UNDER, STEEL] = v.bowl ?? ["#10173a", "#1f2952", "#0d1433", "#1b2550", "#8496cc"],
    [LONG, CORNER, END, HIGH] = v.rows,
    [Y0, RISE, DEEP] = v.step,
    rowsOn = (s: Seg) => (s % 2 ? CORNER : s % 4 ? END : LONG),
    low = (i: number) => [0.55 + i * DEEP, Y0 + i * RISE],
    HAZE = `vec3 haze(vec3 c, float d){ return mix(c, ${glsl(v.haze[0])}, smoothstep(26., 80., d) * ${v.haze[1].toFixed(2)}); }`,
    r = mulberry32(29),
    pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)],
    { calm } = opts,
    // a black or navy kit would vanish into a night crowd
    lift = (css: string) => {
      const c = new THREE.Color(css),
        h = { h: 0, s: 0, l: 0 };
      c.getHSL(h, THREE.SRGBColorSpace);
      return h.l < 0.36 ? c.setHSL(h.h, h.s, 0.36, THREE.SRGBColorSpace) : c;
    },
    kits = [lift(opts.home), lift(opts.away)],
    css = kits.map((c) => `#${c.getHexString()}`),
    inkOn = (c: THREE.Color) => (c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.32 ? INK : "#ffffff"),
    names = opts.names.map((n) => n.toUpperCase()),
    U = {
      uT: { value: 0 },
      uJoy: { value: new THREE.Vector2() },
      uHype: { value: 0 },
      uWave: { value: new THREE.Vector2() }, // strength, how far round
      uBoom: { value: new THREE.Vector2(99, 1) }, // seconds since the goal, which end
      uHome: { value: v.colours ? lift(v.colours[0]) : kits[0] },
      uAway: { value: v.colours ? lift(v.colours[1]) : kits[1] },
      uCalm: { value: calm ? 1 : 0 },
      uTall: { value: 0 },
    };
  // near-side things stand between a touchline camera and the pitch: shown only to the camera behind the goal
  const near = new THREE.Group();
  scene.add(near);
  const put = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = scene) => {
    const x = new THREE.Mesh(keep(g), m);
    x.matrixAutoUpdate = false;
    to.add(x);
    return x;
  };
  const sheet = (w: number, h: number, draw: (g: G2) => void, size = 1) => {
    const c = document.createElement("canvas");
    c.width = w * size;
    c.height = h * size;
    const g = c.getContext("2d")!,
      t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    g.scale(size, size);
    draw(g);
    return Object.assign(t, {
      again() {
        g.clearRect(0, 0, w, h);
        draw(g);
        t.needsUpdate = true;
      },
    });
  };
  const fit = (g: G2, s: string, px: number, max: number, style = "800") => {
    do g.font = `${style} ${px--}px ${FONT}`;
    while (px > 12 && g.measureText(s).width > max);
  };
  const shader = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
    keep(
      new THREE.ShaderMaterial({
        ...more,
        uniforms: { ...U, ...more.uniforms },
        vertexShader: FACE + vertexShader,
        fragmentShader: HAZE + fragmentShader,
      }),
    );
  /** One quad drawn many times; `data` holds the numbers each copy gets. */
  const many = (data: Record<string, [number, number[]]>, base?: THREE.BufferGeometry) => {
    const b = keep(base ?? new THREE.PlaneGeometry(1, 1)),
      g = new THREE.InstancedBufferGeometry();
    g.index = b.index;
    g.setAttribute("position", b.getAttribute("position"));
    g.setAttribute("uv", b.getAttribute("uv"));
    for (const [k, [n, xs]] of Object.entries(data))
      g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(xs), n));
    const [n, xs] = data.iP,
      box = new THREE.Box3(),
      v = new THREE.Vector3();
    for (let i = 0; i < xs.length; i += n) box.expandByPoint(v.fromArray(xs, i));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingSphere.radius += 3;
    return g;
  };

  // ── sky and light
  scene.background = new THREE.Color(v.fog[0]);
  scene.fog = new THREE.Fog(...v.fog);
  scene.add(new THREE.HemisphereLight(...v.hemi));
  const key = new THREE.DirectionalLight(v.key[0], v.key[1]);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  keep(key.shadow);
  put(
    new THREE.SphereGeometry(130, 24, 12),
    shader(
      "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      `varying vec3 vD; uniform float uT;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.);
        vec3 c = mix(${glsl(v.sky[0])}, ${glsl(v.sky[1])}, smoothstep(0., ${v.night ? ".6" : ".32"}, y));
        ${v.sun ? `float sun = max(dot(d, normalize(${glsl(v.sun[0])})), 0.); c = mix(c, ${glsl(v.sun[1])}, pow(sun, 24.) * .6); c = mix(c, vec3(1.,.97,.86), smoothstep(.9972, .9978, sun));` : ""}
        vec2 g = vec2(atan(d.z, d.x) * 60., d.y * 70.), i = floor(g), f = fract(g) - .5;
        float s = h(i);
        c += step(.965, s) * smoothstep(.22, 0., length(f)) * (.5 + .5 * sin(uT * (1. + s) + s * 90.)) * smoothstep(.1, .4, y) * ${v.sky[2].toFixed(2)};
        gl_FragColor = vec4(c, 1.); }`,
      { side: THREE.BackSide, depthWrite: false },
    ),
  ).renderOrder = -2;
  const { far } = v;
  if (far) {
    const t = sheet(4096, 512, (g) => far.draw(g, r), phone ? 0.5 : 1),
      x = put(
        new THREE.CylinderGeometry(100, 100, 512 / 13, 48, 1, true).translate(0, far.foot + 256 / 13, 0),
        keep(
          new THREE.MeshBasicMaterial({
            map: t,
            color: v.neon ? new THREE.Color(0.62, 0.42, 0.95) : new THREE.Color(dim, dim, dim),
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
            fog: false,
          }),
        ),
      );
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = -2; // seen from the inside
    x.renderOrder = -1;
  }

  // ── grass: stripes and lines are worked out per pixel, so they stay crisp at any distance
  const blades = sheet(512, 512, (g) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      g.strokeStyle = pick(["#9a9a9a", "#6c6c6c", "#a8a8a8", "#747474"]);
      g.globalAlpha = 0.55;
      g.lineWidth = 1 + r() * 1.6;
      const x = r() * 512,
        y = r() * 512;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 7, y - 5 - r() * 10);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
  blades.colorSpace = THREE.NoColorSpace;
  blades.wrapS = blades.wrapT = THREE.RepeatWrapping;
  blades.repeat.set(v.turf.size[0] / 3.5, v.turf.size[1] / 2.75);
  const glow = { value: new THREE.Color() },
    turf = keep(new THREE.MeshLambertMaterial({ map: blades }));
  turf.onBeforeCompile = (s) => {
    s.uniforms.uGlow = glow;
    s.uniforms.uT = U.uT;
    s.vertexShader = `varying vec2 vW;\n${s.vertexShader}`.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvW = position.xz;",
    );
    s.fragmentShader = `varying vec2 vW; uniform vec3 uGlow; uniform float uT;
      float ink(float d){ float w = fwidth(d); return (1. - smoothstep(.055 - w * .5, .055 + w, d)) * min(1., .16 / max(w, .001)); }
      ${s.fragmentShader}`
      .replace(
        "#include <map_fragment>",
        `float bl = texture2D(map, vMapUv).r; vec2 p = vW, a = abs(p);
        float out1 = max(a.x - ${LX.toFixed(1)}, a.y - ${LZ.toFixed(1)}), inside = step(out1, 0.);
        float aa = fwidth(p.x) / 3. + .001;
        ${v.turf.mow}
        vec3 g = mix(${glsl(v.turf.dark)}, ${glsl(v.turf.light)}, band) * (1. + step(.5, fract(p.y / 5. + .25)) * .035);
        ${v.turf.out}
        g = mix(o, g, inside);
        g *= mix(1., .4 + bl * 1.2, ${v.turf.blades.toFixed(2)});
        float ln = ink(abs(out1)), at = length(vec2(a.x - ${LX.toFixed(1)}, p.y));
        ln = max(ln, inside * max(ink(a.x), max(ink(abs(length(p) - 3.)), ink(length(p) - .1))));
        ln = max(ln, inside * max(ink(abs(at - 6.)), ink(length(vec2(a.x - ${(LX - 4.6).toFixed(1)}, p.y)) - .06)));
        ln = max(ln, inside * ink(abs(max(${LX.toFixed(1)} - a.x - 1.7, a.y - ${(GOAL + 1).toFixed(1)}))));
        ln = max(ln, inside * ink(abs(length(a - vec2(${LX.toFixed(1)}, ${LZ.toFixed(1)})) - .8)));
        g = mix(g, ${glsl(v.turf.line)}, ln * .94);
        // brightest in the middle, where all the floodlights meet
        g *= mix(${v.turf.pool.map((x) => x.toFixed(2)).join()}, smoothstep(2., 28., length(p * vec2(.85, 1.3))));
        diffuseColor.rgb = g;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight += uGlow * (.05 + bl * .16) * exp(-abs(out1 + .1) * 1.15);
        ${
          v.neon
            ? `// tubes in the grass: a bright line and the light it spills
        float nd = min(abs(out1), min(a.x, abs(length(p) - 3.)));
        nd = min(nd, min(abs(at - 6.), abs(max(${LX.toFixed(1)} - a.x - 1.7, a.y - ${(GOAL + 1).toFixed(1)}))) + (1. - inside) * 9.);
        vec3 tube = mix(${glsl([CYAN.r, CYAN.g, CYAN.b])}, ${glsl([PINK.r, PINK.g, PINK.b])}, smoothstep(3.5, 5., a.x));
        outgoingLight = mix(outgoingLight, tube * 1.5 + .22, ln) + tube * (.42 * exp(-nd * 3.2) + .07 * exp(-nd * .6)) * (.4 + bl);`
            : ""
        }
        #include <opaque_fragment>`,
      );
  };
  const ground = put(new THREE.PlaneGeometry(...v.turf.size).rotateX(-Math.PI / 2), turf);
  ground.receiveShadow = true;

  // ── the stands
  const paintwork = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })),
    [WALL, RISER, TREAD] = v.paint,
    /** A magenta tube along an edge. */
    tube = (d: number, y: number): Line =>
      v.neon
        ? [
            [d, y, v.neon[1]],
            [d, y + 0.14, v.neon[1]],
          ]
        : [],
    /** One side seen from its end: the front wall, a step for each row, and the tier above. */
    profile = (n: number) => {
      const rows: Line = [
        [0, 0, WALL],
        [0, Y0, WALL],
      ];
      for (let i = 0; i < n; i++) {
        const [d, y] = low(i);
        rows.push([d - DEEP / 2, y, RISER], [d + DEEP / 2, y, TREAD]);
      }
      const [d, y] = low(n - 1);
      if (!HIGH)
        rows.push([d + DEEP / 2, y + 0.5, WALL], [d + DEEP / 2 + 0.12, y + 0.5, WALL], [d + DEEP / 2 + 0.12, 0, RISER]);
      else {
        rows.push([5.9, 3.9, "#0a1026"], [5.9, 4.6, "#0a1026"], [4.75, 4.6, "#070b1c"], ...tube(4.75, 5.55), [
          4.75,
          5.75,
          HTREAD,
        ]);
        for (let i = 0; i < HIGH; i++) {
          const [d, y] = high(i);
          rows.push([d - 0.38, y, HRISE], [d + 0.38, y, HTREAD]);
        }
        rows.push([BACK, TOP + 0.5, UNDER]);
      }
      return rows;
    },
    [BACK, TOP] = high(HIGH).map((x, i) => x + i * 0.6),
    // the lip of the roof: far enough back to leave the top rows in the picture
    LIP = 6.4,
    EDGE = 12.3,
    roof: Line = [
      [BACK, TOP + 0.5, UNDER],
      [LIP + 0.2, EDGE, UNDER],
      [LIP, EDGE, v.neon ? v.neon[0] : "#8fb2ff"],
      [LIP, EDGE + 0.2, v.neon ? v.neon[0] : "#dfeaff"],
      ...tube(LIP, EDGE + 0.5),
      [LIP, EDGE + 0.9, ROOF],
      [BACK + 0.8, TOP + 1.4, ROOF],
    ];
  /** A bar from a to b: roof steelwork. */
  const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number, tint: string) => {
    const box = new THREE.BoxGeometry(w, w, a.distanceTo(b)),
      c = new THREE.Color(tint);
    box.setIndex([...box.index!.array].slice(0, 24)); // nobody sees the two ends
    const g = box.toNonIndexed(),
      m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0.01)).setPosition(a.clone().lerp(b, 0.5));
    g.applyMatrix4(m);
    g.deleteAttribute("normal");
    g.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(
        Array.from({ length: g.getAttribute("position").count }, () => [c.r, c.g, c.b]).flat(),
        3,
      ),
    );
    return g;
  };
  const P = (s: Seg, k: number, d: number, y: number) => {
    const [x, z] = at(s, k, d);
    return new THREE.Vector3(x, y, z);
  };
  const lamps: { p: THREE.Vector3; s: Seg; nx: number; nz: number }[] = [];
  /** The end wall of a stand, from its steps down to the ground. */
  const gable = (line: Line, s: Seg, k: number) => {
    const pos: number[] = [],
      c = new THREE.Color(WALL);
    for (let i = 0; i + 1 < line.length; i++) {
      const [d0, y0] = line[i],
        [d1, y1] = line[i + 1],
        [x0, z0] = at(s, k, d0),
        [x1, z1] = at(s, k, d1);
      if (d1 > d0) pos.push(x0, 0, z0, x1, 0, z1, x1, y1, z1, x0, 0, z0, x1, y1, z1, x0, y0, z0);
    }
    const g = new THREE.BufferGeometry(),
      n = pos.length / 3;
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array(n).fill([c.r, c.g, c.b]).flat(), 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    return g;
  };
  const build = (sides: Seg[], to: THREE.Object3D) => {
    const parts: THREE.BufferGeometry[] = [];
    for (const s of sides) {
      const n = rowsOn(s);
      if (!n) continue;
      const line = profile(n);
      parts.push(sweep(line, [s]));
      // close the end of a stand that stops at an open corner, or stands higher than its neighbour
      for (const [k, next] of [
        [0, (s + 7) % 8],
        [1, (s + 1) % 8],
      ] as [number, Seg][])
        if (rowsOn(next) < n) parts.push(gable(line, s, k));
      for (const [q, from, till, tint, y] of v.lids) {
        if (q !== s) continue;
        const back = low(n - 1)[0] + 0.6,
          wide = span(s, 0) * (till - from),
          posts = Math.ceil(wide / 5);
        // laid in sheets of two shades, or it is a blank slab
        for (let i = 0, n = posts * 3; i < n; i++) {
          const c = i % 2 ? tint : v.lidStripe;
          parts.push(
            sweep(
              [
                [0.35, y - 0.35, c],
                [0.35, y, c],
                [back + 0.4, y + 0.9, c],
                [back + 0.4, y + 0.6, WALL],
                [0.35, y - 0.35, RISER],
              ],
              [s],
              from + ((till - from) * i) / n,
              from + ((till - from) * (i + 1)) / n,
            ),
          );
        }
        for (let i = 0; i <= posts; i++) {
          const k = from + ((till - from) * i) / posts;
          parts.push(
            bar(P(s, k, 0.45, 0), P(s, k, 0.45, y), 0.14, WALL),
            bar(P(s, k, back, 0), P(s, k, back, y + 0.7), 0.14, WALL),
          );
        }
      }
    }
    if (HIGH) parts.push(sweep(roof, sides));
    for (const s of HIGH ? sides : []) {
      const n = Math.round(span(s, LIP) / 4);
      for (let i = 0; i < n; i++) {
        const k = i / n,
          e = (i + 1) / n;
        if (to === near) break; // never in the picture
        // the truss along the edge of the roof, and the ribs that hold it up
        parts.push(
          bar(P(s, k, LIP - 0.1, EDGE + 0.25), P(s, e, LIP - 0.1, EDGE + 0.25), 0.12, STEEL),
          bar(P(s, k, LIP - 0.1, EDGE + 1.5), P(s, e, LIP - 0.1, EDGE + 1.5), 0.14, STEEL),
          bar(P(s, k, LIP - 0.1, EDGE + 0.25), P(s, (k + e) / 2, LIP - 0.1, EDGE + 1.5), 0.08, STEEL),
          bar(P(s, (k + e) / 2, LIP - 0.1, EDGE + 1.5), P(s, e, LIP - 0.1, EDGE + 0.25), 0.08, STEEL),
          bar(P(s, k, LIP + 0.2, EDGE - 0.1), P(s, k, BACK - 0.2, TOP + 0.3), 0.16, "#34427c"),
        );
        if (i % 2 === 0) {
          const [, , nx, nz] = at(s, (k + e) / 2, 0);
          lamps.push({ p: P(s, (k + e) / 2, LIP - 0.3, EDGE + 0.1), s, nx, nz });
        }
      }
    }
    if (to === scene)
      for (const [x, z, y] of v.masts) {
        const l = Math.hypot(x, z),
          foot = new THREE.Vector3(x, 0, z);
        parts.push(bar(foot, new THREE.Vector3(x, y + 0.5, z), 0.26, "#5a6180"));
        lamps.push({ p: foot.clone().setY(y), s: 0, nx: x / l, nz: z / l });
      }
    if (!parts.length) return;
    put(mergeGeometries(parts)!, paintwork, to);
    for (const p of parts) p.dispose();
  };
  const withFans = (sides: Seg[]) => sides.filter(rowsOn),
    HOME: Seg[] = [2],
    AWAY: Seg[] = [6];
  build([6, ...FAR, 2], scene);
  build(NEAR, near);

  // ── LED boards: one long strip of words, slid along in the shader. Row 0 talk, row 1 GOAL
  let score = "0 - 0";
  const words = sheet(4096, 192, (g) => {
    g.fillStyle = "#05070f";
    g.fillRect(0, 0, 4096, 192);
    g.textAlign = "center";
    g.textBaseline = "middle";
    // "%" is where the score goes
    const says = v.says.map(([s, ...c]) => [s === "%" ? `${names[0]}  ${score}  ${names[1]}` : s, ...c]),
      w = 4096 / says.length;
    says.forEach(([s, bg, fg], i) => {
      g.fillStyle = bg;
      g.fillRect(i * w, 0, w, 96);
      g.fillStyle = fg;
      fit(g, s, 84, w - 50);
      g.fillText(s, (i + 0.5) * w, 52);
    });
    if (!v.led) g.drawImage(g.canvas, 0, 0, 4096, 96, 0, 96, 4096, 96); // painted wood says the same all day
    for (let i = 0; v.led && i < 12; i++) {
      g.fillStyle = i % 2 ? "#ffffff" : "#000000";
      g.fillRect((i * 4096) / 12, 96, 4096 / 12, 96);
      g.fillStyle = i % 2 ? "#000000" : "#ffffff";
      g.font = `800 92px ${FONT}`;
      g.fillText("GOAL!", ((i + 0.5) * 4096) / 12, 148);
    }
  });
  words.wrapS = THREE.RepeatWrapping;
  const party = { value: new THREE.Vector4(1, 1, 1, 0) }, // kit colour, on or off
    led = (speed: number, metres: number, power: number) =>
      shader(
        "varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position,1.); vD = -m.z; gl_Position = projectionMatrix * m; }",
        `varying vec2 vU; varying float vD; uniform sampler2D uW; uniform float uT; uniform vec4 uParty;
        void main(){
          float on = uParty.a * ${v.led ? "1." : "0."}, x = (vU.x + uT * mix(${(v.led ? speed : 0).toFixed(2)}, 5., on)) / ${metres.toFixed(1)};
          vec2 uv = vec2(x, (clamp(vU.y, .01, .99) + (on > .5 ? 0. : 1.)) * .5);
          // the strip wraps, so read its slope before the jump
          vec3 c = textureGrad(uW, vec2(fract(x), uv.y), dFdx(vec2(x, vU.y * .5)), dFdy(vec2(x, vU.y * .5))).rgb;
          if (on > .5) c = mix(uParty.rgb, vec3(1.), c.r);
          vec2 g = fract(vU * vec2(26., 22.)) - .5;
          float dots = ${v.led ? "mix(1.18 - dot(g, g) * 1.6, 1., smoothstep(10., 26., vD))" : ".92"};
          gl_FragColor = vec4(haze(c * dots * ${power.toFixed(2)} + .012, vD), 1.); }`,
        { uniforms: { uW: { value: words }, uParty: party }, side: THREE.DoubleSide },
      ),
    boards = led(1.1, 38, 1.05);
  const HIGHB = 0.88;
  const hut: THREE.BufferGeometry[] = []; // small painted things: rails, dugouts, screen frames, all one draw
  /** A board from one point to another, its screen facing the pitch, with a rail on top. */
  const board = (list: [number, number, number, number][], to: THREE.Object3D) => {
    const pos: number[] = [],
      uv: number[] = [],
      rail: THREE.BufferGeometry[] = [];
    let u = 0;
    for (const [x0, z0, x1, z1] of list) {
      const l = Math.hypot(x1 - x0, z1 - z0);
      pos.push(x0, 0.03, z0, x1, 0.03, z1, x1, HIGHB, z1, x0, 0.03, z0, x1, HIGHB, z1, x0, HIGHB, z0);
      uv.push(u, 0, u + l, 0, u + l, 1, u, 0, u + l, 1, u, 1);
      u += l + 5;
      const ox = ((z1 - z0) / l) * 0.09,
        oz = (-(x1 - x0) / l) * 0.09;
      rail.push(
        bar(
          new THREE.Vector3(x0 + ox, HIGHB, z0 + oz),
          new THREE.Vector3(x1 + ox, HIGHB, z1 + oz),
          0.15,
          v.led ? "#2b3766" : WALL,
        ),
      );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    put(g, boards, to);
    if (to === scene) hut.push(...rail);
    else {
      put(mergeGeometries(rail)!, paintwork, to);
      for (const x of rail) x.dispose();
    }
  };
  const e = 0.1,
    gap = GOAL + 0.3;
  board(
    [
      [-LX - e, -LZ - e, LX + e, -LZ - e],
      [LX + e, -LZ - e, LX + e, -gap],
      [LX + e, gap, LX + e, LZ + e],
      [-LX - e, LZ + e, -LX - e, gap],
      [-LX - e, -gap, -LX - e, -LZ - e],
      [LX + 2.3, -gap - 1.2, LX + 2.3, gap + 1.2],
      [-LX - 2.3, gap + 1.2, -LX - 2.3, -gap - 1.2],
    ],
    scene,
  );
  board([[LX + e, LZ + e, -LX - e, LZ + e]], near);
  // the ribbon between the tiers
  const ribbon = led(-2.2, 34, 0.9);
  if (v.ring)
    put(
      sweep(
        [
          [LIP - 0.04, EDGE - 1.35, "#fff"],
          [LIP - 0.04, EDGE - 0.05, "#fff"],
        ],
        [6, ...FAR, 2],
      ),
      led(2.6, 60, 1.1),
    );
  const strip: Line = [
    [4.7, 4.72, "#fff"],
    [4.7, 5.5, "#fff"],
  ];
  if (HIGH) {
    put(sweep(strip, [6, ...FAR, 2]), ribbon);
    put(sweep(strip, NEAR), ribbon, near);
  }

  // ── cloth hung over the front wall
  const cloth = sheet(4096, 128, (g) => {
    const says = v.cloth;
    const w = 4096 / says.length;
    says.forEach((s, i) => {
      const k = i % 3;
      g.fillStyle = "#0f1738";
      g.fillRect(i * w, 0, w, 128);
      g.fillStyle = k === 2 ? "#f4efe2" : "#ff00ff"; // pink becomes the kit colour of that end
      g.fillRect(i * w + 14, 8, w - 28, 108);
      g.strokeStyle = INK;
      g.lineWidth = 6;
      g.strokeRect(i * w + 14, 8, w - 28, 108);
      g.textAlign = "center";
      g.textBaseline = "middle";
      fit(g, s, 82, w - 70);
      g.fillStyle = k === 2 ? INK : "#ffffff";
      if (k !== 2) {
        g.lineWidth = 12;
        g.lineJoin = "round";
        g.strokeText(s, (i + 0.5) * w, 66);
      }
      g.fillText(s, (i + 0.5) * w, 66);
    });
  });
  cloth.wrapS = THREE.RepeatWrapping;
  const KIT = `vec3 kit(vec3 c, vec3 k){ float m = smoothstep(.12, .45, (min(c.r, c.b) - c.g) / max(max(c.r, c.b), .03)); return mix(c, k * max(c.r, c.b), m); }`,
    drape = shader(
      "varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      `${KIT} varying vec2 vU; varying vec3 vP; uniform sampler2D uM; uniform vec3 uHome, uAway;
      void main(){ vec3 c = texture2D(uM, vec2(vU.x / 33., vU.y)).rgb;
        c = kit(c, vP.x > 0. ? uHome : uAway);
        gl_FragColor = vec4(c * (${v.night ? ".62" : ".84"} + .12 * sin(vU.x * 3.1)), 1.); }`,
      { uniforms: { uM: { value: cloth } }, side: THREE.DoubleSide },
    ),
    hem: Line = [
      [-0.03, 0.12, "#fff"],
      [-0.03, Math.max(0.95, Y0 - 0.02), "#fff"],
    ];
  put(sweep(hem, withFans([6, ...FAR, 2])), drape);
  put(sweep(hem, withFans(NEAR)), drape, near);

  // ── the crowd: inked cartoon people on cards, eight of them in three moods, plus the staff
  const people = sheet(1024, 768, (g) => {
    const skins = ["#f2c49d", "#8a5638", "#d99a6c", "#f5d0ae", "#6b4029", "#c98a5e", "#edb98c", "#a56a45"],
      hairs = ["#2a1c17", "#171219", "#c98b36", "#6b3f22", "#171219", "#8d8d96", "#a8442a", "#2a1c17"];
    g.lineJoin = g.lineCap = "round";
    const limb = (xs: number[], w: number, c: string) => {
      for (const [q, col] of [
        [w + 8, INK],
        [w, c],
      ] as const) {
        g.strokeStyle = col;
        g.lineWidth = q;
        g.beginPath();
        g.moveTo(xs[0], xs[1]);
        for (let i = 2; i < xs.length; i += 2) g.lineTo(xs[i], xs[i + 1]);
        g.stroke();
      }
    };
    const blob = (c: string, draw: () => void) => {
      g.beginPath();
      draw();
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 5;
      g.stroke();
    };
    const one = (i: number, row: number, o: { shirt: string; sleeve: string; pose: number; staff?: string }) => {
      const skin = skins[(i + (row === 3 ? 3 : 0)) % 8],
        hair = hairs[i % 8];
      g.save();
      g.translate(i * 128 + 64, row * 192);
      g.beginPath();
      g.rect(-62, 7, 124, 175); // room all round, or small copies pick up the feet of the row above
      g.clip();
      limb([-11, 140, -12, 192], 17, "#232a4d");
      limb([11, 140, 12, 192], 17, "#232a4d");
      if (o.pose === 1) {
        limb([-22, 96, -40, 62, -36, 24], 13, o.sleeve);
        limb([22, 96, 42, 66, 40, 26], 13, o.sleeve);
        for (const x of [-36, 40]) blob(skin, () => g.arc(x, 20, 9, 0, 7));
      } else if (o.pose === 0) {
        limb([-24, 98, -33, 124, -8, 126], 13, o.sleeve);
        limb([24, 98, 33, 124, 8, 124], 13, o.sleeve);
      }
      blob(o.shirt, () => g.roundRect(-27, 84, 54, 68, 15));
      g.fillStyle = "rgba(0,0,0,.2)";
      g.fillRect(9, 90, 15, 58);
      if (row < 3 && i % 4 === 1) {
        g.fillStyle = "#fff4dc";
        for (const x of [-18, -4]) g.fillRect(x, 88, 7, 60);
      }
      if (row < 3 && i % 4 === 3) {
        g.fillStyle = "#fff4dc";
        g.fillRect(-24, 108, 48, 12);
      }
      if (o.pose === 0 || o.pose === 4) blob(skin, () => g.ellipse(0, 125, 12, 9, 0, 0, 7));
      if (o.staff === "back") {
        blob(hair, () => g.ellipse(0, 58, 24, 26, 0, 0, 7));
        g.restore();
        return;
      }
      // head
      if (i === 6 && row < 3) blob(hair, () => g.ellipse(0, 66, 30, 34, 0, 0, 7));
      blob(skin, () => g.ellipse(0, 60, 23, 25, 0, 0, 7));
      g.fillStyle = INK;
      const loud = o.pose === 1 || o.pose === 2;
      for (const x of [-9, 9]) {
        g.beginPath();
        g.ellipse(x, 58, 3, loud ? 2 : 4, 0, 0, 7);
        g.fill();
      }
      g.beginPath();
      if (loud) g.ellipse(0, 72, 8, 8, 0, 0, 7);
      else g.ellipse(0, 72, 6, 2.5, 0, 0, 7);
      g.fill();
      if (i === 5 && row < 3) {
        g.fillStyle = "#ff00ff";
        g.fillRect(-20, 62, 9, 7);
        g.fillRect(11, 62, 9, 7);
      }
      if (i === 2 || i === 7)
        blob(row === 3 ? hair : "#ff00ff", () => {
          g.arc(0, 52, 25, Math.PI, 0); // a woolly hat, or a cap
          g.closePath();
        });
      else if (i !== 5)
        blob(hair, () => {
          g.arc(0, 54, 25, Math.PI * 0.98, Math.PI * 0.02);
          g.quadraticCurveTo(6, 38, -6, 47);
          g.closePath();
        });
      if (i === 2 && row < 3) blob("#fff4dc", () => g.arc(0, 26, 7, 0, 7));
      if (row < 3 && (i === 0 || i === 4) && o.pose !== 2) limb([-20, 88, 0, 95, 20, 88], 9, "#ff00ff");
      if (o.pose === 2) {
        // a scarf held high
        limb([-22, 96, -44, 70, -46, 34], 13, o.sleeve);
        limb([22, 96, 44, 70, 46, 34], 13, o.sleeve);
        blob("#ff00ff", () => g.roundRect(-58, 14, 116, 21, 4));
        g.fillStyle = "#fff4dc";
        for (const x of [-46, -22, 2, 26]) g.fillRect(x, 17, 12, 15);
        for (const x of [-46, 46]) blob(skin, () => g.arc(x, 34, 8, 0, 7));
      }
      if (o.staff === "camera") {
        limb([-22, 98, -36, 104, -14, 78], 12, o.sleeve);
        limb([22, 98, 36, 104, 14, 78], 12, o.sleeve);
        blob("#2b2f45", () => g.roundRect(-21, 48, 42, 28, 5));
        blob("#5d6a94", () => g.arc(0, 62, 14, 0, 7));
        blob("#141726", () => g.arc(0, 62, 8, 0, 7));
      }
      if (o.staff === "steward") {
        g.fillStyle = "#e9f3ff";
        g.fillRect(-24, 112, 48, 9);
      }
      g.restore();
    };
    for (let i = 0; i < 8; i++) {
      const own = i % 4 !== 2,
        shirt = own ? "#ff00ff" : "#ffffff";
      for (const pose of [0, 1, 2]) one(i, pose, { shirt, sleeve: i % 4 === 1 ? "#fff4dc" : shirt, pose });
    }
    const vest = "#d8f23a";
    one(0, 3, { shirt: vest, sleeve: "#2b3560", pose: 4, staff: "steward" });
    one(1, 3, { shirt: "#39426e", sleeve: "#39426e", pose: 3, staff: "camera" });
    one(2, 3, { shirt: "#ff8a2b", sleeve: "#2b3560", pose: 3, staff: "camera" });
    one(3, 3, { shirt: "#ff00ff", sleeve: "#ff00ff", pose: 0 });
    one(4, 3, { shirt: "#1b2036", sleeve: "#1b2036", pose: 0 });
    one(6, 3, { shirt: "#ff8a2b", sleeve: "#2b3560", pose: 3, staff: "back" });
    one(5, 3, { shirt: "#ff00ff", sleeve: "#ff00ff", pose: 1 });
  });
  const fans = shader(
    `attribute vec3 iP; attribute vec4 iA; varying vec2 vU; varying vec3 vK; varying float vS, vD;
    uniform float uT, uHype, uCalm, uTall; uniform vec2 uJoy, uWave; uniform vec3 uHome, uAway;
    void main(){
      float seed = iA.x, r2 = h1(seed * 7.3), staff = step(7.5, iA.y), side = iA.z;
      // from behind the goal you see the photographers' backs
      float who = uTall > .5 && iP.x < 0. && abs(iA.y - 9.5) < 1. ? 14. : iA.y;
      float joy = side < .5 ? uJoy.x : uJoy.y, sad = side < .5 ? uJoy.y : uJoy.x;
      float w = uWave.x * smoothstep(.055, 0., abs(fract(iA.w - uWave.y + .5) - .5)) * (1. - staff);
      float loud = max(joy, max(uHype * (1. - sad), 0.) * .9);
      float up = step(.3 + r2 * .55, max(loud, w * 1.2));
      float row = staff > .5 ? 3. : up > .5 ? (r2 > .87 ? 2. : 1.) : (r2 > .93 && sad < .5 ? 2. : 0.);
      float hop = joy * abs(sin(uT * (6.5 + seed * 2.) + seed * 31.)) * .5 + (1. - joy) * loud * abs(sin(uT * 6.2 + seed * 1.1)) * .2;
      vec3 p = iP; p.y += (hop * (1. - staff * .8) * (1. - uCalm)) + w * .3 - sad * .12 * (1. - staff);
      float size = (.93 + r2 * .14), lean = sin(uT * 1.7 + iP.x * .35 + iP.z * .35 + seed * 1.6) * .07 * (1. - uCalm) * (1. - staff);
      vec2 q = vec2(position.x * 1.22 + lean * (position.y + .5), position.y + .5) * vec2(size) * vec2(1., 1.83);
      gl_Position = face(p, q);
      vU = vec2((mod(who, 8.) + mix(.01, .99, uv.x)) / 8., (3. - row + mix(.015, .985, uv.y)) / 4.);
      vK = side < .5 ? uHome : uAway;
      // not everyone owns a shirt
      if (seed > .82 && staff < .5) vK = seed > .94 ? vec3(.8,.78,.7) : seed > .88 ? vec3(.10,.14,.3) : vec3(.3,.32,.42);
      vK *= .8 + r2 * .4;
      // the lower rows catch the light off the pitch; the back rows sit in the dark
      vS = (staff > .5 ? .95 : mix(${v.fans[0].toFixed(2)}, ${v.fans[1].toFixed(2)}, smoothstep(1., ${HIGH ? "12." : "5."}, iP.y))) * (.86 + .28 * h1(seed * 3.1)) * (1. - sad * .25) + joy * .2;
      vD = gl_Position.w; }`,
    `${KIT} varying vec2 vU; varying vec3 vK; varying float vS, vD; uniform sampler2D uM;
    void main(){ vec4 c = texture2D(uM, vU); float a = (c.a - .5) / max(fwidth(c.a), .0001) + .5;
      if (a < .05) discard;
      gl_FragColor = vec4(haze(kit(c.rgb, vK) * vS * ${glsl(v.fans[2])}, vD), clamp(a, 0., 1.)); }`,
    { uniforms: { uM: { value: people } }, alphaToCoverage: true },
  );
  const lights: { p: THREE.Vector3; a: number[] }[] = [], // see sparks, below
    flags = { iP: [] as number[], iA: [] as number[] };
  const round = (x: number, z: number) => (Math.atan2(z / B, x / A) / Math.PI / 2 + 1) % 1,
    sideOf = (x: number) => (x + (r() - 0.5) * 3 > 0 ? 0 : 1);
  const crowd = (sides: Seg[], to: THREE.Object3D) => {
    const iP: number[] = [],
      iA: number[] = [];
    const add = (x: number, y: number, z: number, who: number, side: number) => {
      iP.push(x, y, z);
      iA.push(r(), who, side, round(x, z));
    };
    for (const s of sides) {
      const LOW = rowsOn(s);
      for (let i = 0; i < LOW + HIGH; i++) {
        const up = i >= LOW,
          [d, y] = up ? high(i - LOW) : low(i),
          l = span(s, d),
          n = Math.floor(l / 0.66);
        for (let j = 0; j < n; j++) {
          const k = (j + 0.5 + (r() - 0.5) * 0.35) / n,
            m = (k - 0.5) * l;
          // stairways, and nobody sits behind a screen
          if (Math.abs((((m + 200) % 8.2) + 8.2) % 8.2) < 0.75 || r() < v.empty) continue;
          if (up && i < LOW + 5 && v.screens.some(([q, c, w]) => q === s && Math.abs(m - c) < w / 2 + 0.1)) continue;
          if (v.tifo && i < LOW - 1 && s % 4 === 2 && Math.abs(m) < 6.5) continue; // under the big banner
          const [x, z] = at(s, k, d);
          add(x, y - 0.12, z, Math.floor(r() * 8), sideOf(x));
          if (v.night && r() < 0.085)
            lights.push({ p: new THREE.Vector3(x, y + 1.15, z), a: [0, 0.4 + r() * 0.35, r(), x > 0 ? 0 : 1] });
          else if (r() < (HIGH ? 0.02 : 0.04) && !(up && i < LOW + 2)) {
            flags.iP.push(x, y + 0.7, z);
            flags.iA.push(r(), 0.8 + r() * 0.5, x > 0 ? 0 : 1);
          }
        }
      }
    }
    if (to === scene && sides.includes(0)) {
      // staff along the far touchline: two benches, a manager each, and stewards
      for (const k of [1, -1]) {
        const side = k > 0 ? 0 : 1;
        for (let i = 0; i < 6; i++) add(k * 5.5 + (i - 2.5) * 0.78, -0.35, -LZ - 1.35, 11, side);
        add(k * 2.1, 0, -LZ - 0.9, 12, side);
        add(k * 9.3, 0, -LZ - 0.9, 13, side);
        for (const x of [13, 17.5, 22]) add(k * x, 0, -LZ - 1.5, 8, side);
      }
    }
    if (sides[0] === 2 || sides[0] === 6) {
      const k = sides[0] === 2 ? 1 : -1;
      for (const z of [-11.8, -9.4, -7.4, -4.5, 4.3, 6.2, 8.3, 11.2]) {
        const x = k * (LX + 0.95 + r() * 0.3);
        add(x, -0.32, z, r() < 0.5 ? 9 : 10, k > 0 ? 0 : 1);
        lights.push({ p: new THREE.Vector3(x - k * 0.25, 0.98, z), a: [2, 2.2, r(), k > 0 ? 0 : 1] });
      }
    }
    if (iP.length) put(many({ iP: [3, iP], iA: [4, iA] }), fans, to);
  };
  for (const s of [FAR, HOME, AWAY]) crowd(s, scene);
  crowd(NEAR, near);

  // ── dugouts
  for (const k of [1, -1]) {
    const c = css[k > 0 ? 0 : 1],
      z = -LZ - 2.42,
      v = (x: number, y: number, dz: number) => new THREE.Vector3(k * 5.5 + x, y, z + dz);
    for (const x of [-2.6, 2.6])
      hut.push(bar(v(x, 0, 0), v(x, 1.55, 0), 0.1, "#dfe8ff"), bar(v(x, 1.55, 0), v(x, 1.8, 1.05), 0.1, "#dfe8ff"));
    for (let i = 0; i < 5; i++)
      hut.push(bar(v(-2.6, 1.57 + i * 0.05, i * 0.24), v(2.6, 1.57 + i * 0.05, i * 0.24), 0.2, i % 2 ? "#e9efff" : c));
    hut.push(
      bar(v(-2.6, 0.55, 0), v(2.6, 0.55, 0), 0.12, "#8fa4dc"),
      bar(v(-2.6, 1.05, 0), v(2.6, 1.05, 0), 0.12, "#8fa4dc"),
    );
  }

  // ── flags in the crowd and on the corners
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      flags.iP.push(x * LX, 0, z * LZ);
      flags.iA.push(0.5, 0.62, 2);
    }
  const pole = new THREE.PlaneGeometry(0.05, 2.3).translate(0, 1.15, 0),
    sail = new THREE.PlaneGeometry(1.7, 1.05, 8, 1).translate(0.87, 1.75, 0);
  for (const [g, u] of [
    [pole, -1],
    [sail, 0],
  ] as const) {
    const a = g.getAttribute("uv");
    if (u) for (let i = 0; i < a.count; i++) a.setX(i, -1);
  }
  const wave = shader(
    `attribute vec3 iP, iA; varying vec2 vU; varying vec3 vK; varying float vL, vA; uniform float uT, uHype, uCalm, uTall; uniform vec2 uJoy; uniform vec3 uHome, uAway;
    void main(){ float big = step(iA.z, 1.5), joy = (iA.z < .5 ? uJoy.x : uJoy.y) * big, t = uT * mix(1., .25, uCalm);
      vec2 p = position.xy; float c = max(uv.x, 0.);
      float f = sin(t * (5. + joy * 3.) - c * 5. + iA.x * 20.);
      p.y += f * .13 * c; p.x -= c * .16;
      float a = sin(t * (1.6 + uHype + joy * 2.5) + iA.x * 40.) * (.32 + joy * .3) * big;
      p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p * iA.y;
      gl_Position = face(iP, p); if (iP.z > ${LZ}.3 && uTall < .5) gl_Position = vec4(2., 2., 2., 1.); // behind the touchline camera
      vU = uv; vA = iA.x; vL = .74 + .26 * cos(t * 5. - c * 5. + iA.x * 20.);
      vK = iA.z < .5 ? uHome : iA.z < 1.5 ? uAway : vec3(1.,.62,.06); }`,
    `varying vec2 vU; varying vec3 vK; varying float vL, vA;
    void main(){ if (vU.x < -.5) { gl_FragColor = vec4(.55,.58,.66,1.); return; }
      vec3 w = vec3(.92,.89,.8); float k = floor(vA * 4.), m = 0.;
      if (k < 1.) m = step(.34, vU.y) * step(vU.y, .67);
      else if (k < 2.) m = step(.5, fract((vU.x + vU.y * .6) * 2.));
      else if (k < 3.) m = step(length((vU - .5) * vec2(1.6, 1.)), .27);
      vec2 e = min(vU, 1. - vU) * vec2(1.7, 1.05);
      gl_FragColor = vec4(mix(vK, w, m) * vL * .85 * step(.045, min(e.x, e.y)) + vec3(.01,.008,.02), 1.); }`,
    { side: THREE.DoubleSide },
  );
  const poles = put(many({ iP: [3, flags.iP], iA: [3, flags.iA] }, mergeGeometries([pole, sail])!), wave);
  poles.frustumCulled = false;

  // ── a giant banner over the seats behind each goal
  const tifo = () =>
    sheet(1024, 1024, (g) => {
      for (const i of [0, 1]) {
        const y = i * 512,
          ink = inkOn(kits[i]);
        g.save();
        g.translate(512, y + 256);
        g.beginPath();
        g.rect(-512, -256, 1024, 512);
        g.clip();
        g.fillStyle = css[i];
        g.fillRect(-512, -256, 1024, 512);
        g.fillStyle = "rgba(255,255,255,.2)";
        for (let k = 0; k < 16; k++) {
          g.beginPath();
          g.moveTo(0, 90);
          g.arc(0, 90, 900, (k * Math.PI) / 8, ((k + 0.5) * Math.PI) / 8);
          g.fill();
        }
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.lineJoin = "round";
        fit(g, names[i], 300, 900);
        g.lineWidth = 34;
        g.strokeStyle = ink === INK ? "#ffffff" : INK;
        g.strokeText(names[i], 0, -30);
        g.fillStyle = ink;
        g.fillText(names[i], 0, -30);
        g.fillStyle = GOLD;
        g.fillRect(-512, 146, 1024, 80);
        g.fillStyle = INK;
        g.font = `800 70px ${FONT}`;
        g.fillText(i ? "PAID IN FULL, WORTH IT" : "BOUGHT, SOLD, ADORED", 0, 190);
        g.restore();
      }
    });
  const banner = v.tifo ? tifo() : undefined;
  if (banner) {
    const sheets = [1, -1].map((k) => {
      const g = new THREE.PlaneGeometry(1, 1, 16, 8),
        p = g.getAttribute("position"),
        u = g.getAttribute("uv");
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i),
          b = p.getY(i) + 0.5;
        u.setY(i, (u.getY(i) + (k > 0 ? 1 : 0)) / 2);
        p.setXYZ(i, k * (A + 0.2 + b * 3.9), Y0 + 0.35 + b * 2.8, a * k * 12.8);
      }
      return g;
    });
    put(
      mergeGeometries(sheets)!,
      shader(
        `varying vec2 vU; varying float vL; uniform float uT, uCalm; uniform vec2 uJoy;
      void main(){ vU = uv; vec3 p = position; float j = p.x > 0. ? uJoy.x : uJoy.y, t = uT * (1. - uCalm * .8), a = p.z * 1.1 - t * 2.4 + p.y;
        p.y += sin(a) * (.09 + j * .16); vL = .74 + .13 * cos(a) + j * .12;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
        "varying vec2 vU; varying float vL; uniform sampler2D uM; void main(){ gl_FragColor = vec4(texture2D(uM, vU).rgb * vL, 1.); }",
        { uniforms: { uM: { value: banner } }, side: THREE.DoubleSide },
      ),
    );
    for (const g of sheets) g.dispose();
  }

  // ── the big screens
  let clock = "",
    cheer: 0 | 1 | null = null;
  const screen = sheet(512, 288, (g) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (cheer !== null) {
      g.fillStyle = css[cheer];
      g.fillRect(0, 0, 512, 288);
      g.fillStyle = inkOn(kits[cheer]);
      g.font = `800 190px ${FONT}`;
      g.fillText("GOAL!", 256, 118);
      g.font = `800 66px ${FONT}`;
      g.fillText(`${names[0]} ${score} ${names[1]}`, 256, 240, 490);
      return;
    }
    const a = g.createLinearGradient(0, 0, 0, 288);
    a.addColorStop(0, v.neon ? "#5a0f8c" : "#142b8c");
    a.addColorStop(1, v.neon ? "#12062e" : "#070d30");
    g.fillStyle = a;
    g.fillRect(0, 0, 512, 288);
    g.fillStyle = GOLD;
    g.font = `800 54px ${FONT}`;
    g.fillText(clock, 256, 38);
    g.fillStyle = "#ffffff";
    g.font = `800 176px ${FONT}`;
    g.fillText(score, 256, 146);
    [0, 1].forEach((i) => {
      g.fillStyle = css[i];
      g.fillRect(i * 256 + 8, 224, 240, 54);
      g.fillStyle = inkOn(kits[i]);
      fit(g, names[i], 46, 222);
      g.fillText(names[i], i * 256 + 128, 253);
    });
  });
  const faces: THREE.BufferGeometry[] = [];
  for (const [s, m, w, foot, back] of v.screens) {
    const k = 0.5 + m / span(s, back),
      [x, z, nx, nz] = at(s, k, back),
      h = (w * 288) / 512,
      y = foot + h / 2,
      place = (g: THREE.BufferGeometry, off: number) =>
        g.rotateY(Math.atan2(-nx, -nz)).translate(x - nx * off, y, z - nz * off);
    faces.push(place(new THREE.PlaneGeometry(w, h), 0.16));
    const f = place(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.3), 0).toNonIndexed();
    f.deleteAttribute("normal");
    f.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(new Float32Array(f.getAttribute("position").count * 3).fill(0.03), 3),
    );
    hut.push(f);
    for (const q of HIGH ? [] : [-1, 1]) {
      const leg = P(s, k + (q * w * 0.36) / span(s, back), back + 0.1, 0),
        post = bar(leg, leg.clone().setY(foot), 0.22, WALL);
      hut.push(post);
    }
  }
  if (faces.length) {
    put(mergeGeometries(faces)!, keep(new THREE.MeshBasicMaterial({ map: screen, fog: false })));
  }
  put(mergeGeometries(hut)!, paintwork);
  for (const g of [...faces, ...hut]) g.dispose();

  // ── floodlights: a bank of bulbs, its glare, and a shaft of lit air
  const bulbs = sheet(256, 96, (g) => {
    g.fillStyle = "#1b2446";
    g.fillRect(0, 0, 256, 96);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(24 + (i % 6) * 41.6, 18 + Math.floor(i / 6) * 30, 13, 0, 7);
      g.fill();
    }
  });
  const banks: THREE.BufferGeometry[] = [],
    beam = { iP: [] as number[], iD: [] as number[] };
  for (const { p, s, nx, nz } of lamps) {
    if (NEAR.includes(s)) continue; // nobody ever looks back at these
    if (HIGH && !v.night) continue; // switched off in the daytime
    banks.push(
      new THREE.PlaneGeometry(2.7, 1.05)
        .rotateX(0.45)
        .rotateY(Math.atan2(-nx, -nz))
        .translate(p.x - nx * 0.2, p.y, p.z - nz * 0.2),
    );
    lights.push({ p: p.clone().add(new THREE.Vector3(-nx * 0.5, 0, -nz * 0.5)), a: [1, 5.2, r(), 0] });
    if (!v.night) continue;
    beam.iP.push(...p);
    beam.iD.push(-nx * 0.34, -1, -nz * 0.34);
  }
  if (banks.length) put(mergeGeometries(banks)!, keep(new THREE.MeshBasicMaterial({ map: bulbs, fog: false })));
  for (const g of banks) g.dispose();
  if (v.night)
    put(
      many({ iP: [3, beam.iP], iD: [3, beam.iD] }, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)),
      shader(
        `attribute vec3 iP, iD; varying vec2 vU; varying vec3 vC;
      void main(){ vU = uv; vC = mod(floor(iP.x / 5.), 2.) < .5 ? ${glsl([CYAN.r, CYAN.g, CYAN.b])} : ${glsl([PINK.r, PINK.g, PINK.b])}; vec4 a = modelViewMatrix * vec4(iP, 1.), d = modelViewMatrix * vec4(iD * 9., 0.);
        vec3 s = normalize(cross(d.xyz, a.xyz)); a.xyz += d.xyz * uv.y + s * position.x * mix(1.6, 7.5, uv.y);
        gl_Position = projectionMatrix * a; }`,
        `varying vec2 vU; varying vec3 vC; void main(){ float x = max(0., 1. - abs(vU.x * 2. - 1.)); // smoothed edges can read just past 0 and 1
        gl_FragColor = vec4(${v.neon ? "vC * 3." : "vec3(.62,.76,1.)"} * x * x * (3. - 2. * x) * pow(max(0., 1. - vU.y), 1.5) * .2, 1.); }`,
        { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide },
      ),
    ).frustumCulled = false;

  // ── every small light in one draw: 0 phone torch, 1 floodlight glare, 2 camera flash, 3 flare, 4 its smoke, 5 flame
  for (const k of [1, -1]) {
    const side = k > 0 ? 0 : 1,
      burn = (x: number, y: number, z: number) => {
        lights.push({ p: new THREE.Vector3(x, y + 1.7, z), a: [3, 2.6, r(), side] });
        for (let i = 0; i < 9; i++)
          lights.push({ p: new THREE.Vector3(x, y + 1.8, z), a: [4, 1.5, (i + r() * 0.6) / 9, side] });
      };
    for (const [s, q, i] of [
      [0, 0.62, 3],
      [0, 0.76, 1],
      [0, 0.94, 4],
      [2, 0.12, 2],
      [2, 0.84, 3],
    ] as [Seg, number, number][]) {
      const [d, y] = low(Math.min(i, rowsOn(s) - 1)),
        [x, z] = at(s, q, d);
      burn(x * k, y, z);
    }
    for (const [x, z] of [
      [LX + 1.2, -LZ - 0.6],
      [LX - 5, -LZ - 0.9],
      [LX - 10, -LZ - 0.9],
      [LX + 1.2, LZ + 0.6],
    ])
      for (let i = 0; i < 7; i++)
        lights.push({ p: new THREE.Vector3(x * k, 0.7, z), a: [5, 1.5, (i + 0.5) / 7, side] });
  }
  const sparks = many({
    iP: [3, lights.flatMap((l) => [...l.p])],
    iA: [4, lights.flatMap((l) => l.a)],
  });
  const spark = put(
    sparks,
    shader(
      `attribute vec3 iP; attribute vec4 iA; varying vec2 vU; varying vec4 vC; varying float vSoft;
      uniform float uT, uHype, uCalm, uTall; uniform vec2 uJoy, uBoom; uniform vec3 uHome, uAway;
      void main(){ float k = iA.x, seed = iA.z, joy = iA.w < .5 ? uJoy.x : uJoy.y, size = iA.y, b = uBoom.x;
        float mine = step(.5, iA.w < .5 ? uBoom.y : -uBoom.y) * step(b, 20.);
        vec3 p = iP, kit = iA.w < .5 ? uHome : uAway; vC = vec4(0.); vSoft = 2.;
        vec2 st = vec2(1.);
        if (k < .5) { float t = .5 + .5 * sin(uT * (1. + seed * 2.) * (1. - uCalm * .7) + seed * 80.);
          float on = step(seed, .4 + uHype * .3 + joy * .5);
          p.x += sin(uT * 1.4 + seed * 9.) * .12;
          vC = vec4(vec3(.85,.93,1.) * on * (.3 + t * .9), 0.); vSoft = 3.5; }
        else if (k < 1.5) { vC = vec4(vec3(.6,.74,1.) * .75, 0.); vSoft = 3.; }
        else if (k < 2.5) { float c = floor(uT * 7.); // now and then; all the time when somebody scores
          float on = step(1. - .02 - uHype * .05 - max(uJoy.x, uJoy.y) * .13, h1(c * .37 + seed * 11.)) * (1. - uCalm);
          vC = vec4(vec3(1.4) * on * (1. - fract(uT * 7.)), 0.); vSoft = 3.5; }
        else if (k < 3.5) { float on = mine * smoothstep(.1, .5, b) * smoothstep(9., 6., b);
          vC = vec4((kit * .6 + vec3(.9,.4,.25)) * on * (1. + .3 * sin(uT * 31. + seed * 50.) * (1. - uCalm)), 0.); vSoft = 2.6; }
        else if (k < 4.5) { float a = fract(b * .3 + seed), on = mine * smoothstep(0., 1., b - (1. - seed) * 1.6) * smoothstep(9.5, 6., b);
          p += vec3(sin(seed * 40. + a * 3.) * .9 * a, a * 5., a * .8); size *= .5 + a * 2.6;
          float o = on * smoothstep(0., .12, a) * (1. - a) * .5; vC = vec4((kit * .7 + .12) * o, o); vSoft = 1.6; }
        else { float a = fract(b * 1.7 + seed), pulse = step(.25, fract(b * .8)) , on = mine * step(b, 3.6) * pulse * (1. - uCalm);
          p.y += a * 4.2; st = vec2(.75, 1.5); size *= (1. - a * .7);
          vC = vec4(mix(vec3(1.7,.95,.25), vec3(1.6,.22,.02), a) * on * (1. - a), 0.); vSoft = 2.; }
        vU = position.xy * 2.;
        // unlit ones are folded away so they cost no pixels
        gl_Position = max(vC.r + vC.g + vC.b, vC.a) > .004 && (iP.z < ${LZ}.3 || uTall > .5) ? face(p, position.xy * size * st) : vec4(2., 2., 2., 1.); }`,
      `varying vec2 vU; varying vec4 vC; varying float vSoft;
      void main(){ float a = max(0., 1. - length(vU)); gl_FragColor = vC * pow(a, vSoft); }`,
      {
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      },
    ),
  );
  spark.frustumCulled = false;
  spark.renderOrder = 3;

  // ── painted cards: trees, towers, a ship. They turn to the camera but stay upright
  const cards = sheet(
      2048,
      1024,
      (g) => {
        for (const [x, y, w, h, draw] of Object.values(v.cards)) {
          g.save();
          g.beginPath();
          g.rect(x + 2, y + 2, w - 4, h - 4);
          g.clip();
          g.translate(x, y);
          draw(g);
          g.restore();
        }
      },
      phone ? 0.5 : 1,
    ),
    set = { iP: [] as number[], iA: [] as number[], iR: [] as number[], iM: [] as number[] },
    add: Place = (name, x, z, h, o = {}) => {
      const [u, t, w, tall] = v.cards[name];
      set.iP.push(x, o.y ?? 0, z);
      set.iA.push((h * w) / tall, h, o.at ?? r(), o.sway ?? 0);
      set.iR.push(u / 2048, 1 - (t + tall) / 1024, w / 2048, tall / 1024);
      set.iM.push(...(o.go ?? [0, 0, 0]));
    };
  v.place(add, r);
  put(
    many({ iP: [3, set.iP], iA: [4, set.iA], iR: [4, set.iR], iM: [3, set.iM] }),
    shader(
      `attribute vec3 iP, iM; attribute vec4 iA, iR; varying vec2 vU; varying float vD; uniform float uT, uCalm, uTall;
      void main(){ float t = uT * (1. - uCalm * .8), y = position.y + .5;
        vec3 p = iP + iM * fract(t * .012 + iA.z), side = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
        p.y += y * iA.y + min(iA.w, 0.) * sin(t * .8 + iA.z * 9.);
        p += side * (position.x * iA.x + max(iA.w, 0.) * sin(t * 1.3 + iA.z * 20.) * y * y * .16);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        if (iP.z > ${LZ}. && uTall < .5) gl_Position = vec4(2., 2., 2., 1.);
        vU = iR.xy + uv * iR.zw; vD = gl_Position.w; }`,
      `varying vec2 vU; varying float vD; uniform sampler2D uM;
      void main(){ vec4 c = texture2D(uM, vU); float a = (c.a - .5) / max(fwidth(c.a), .0001) + .5;
        if (a < .05) discard;
        gl_FragColor = vec4(haze(c.rgb * ${shade}, vD), clamp(a, 0., 1.)); }`,
      { uniforms: { uM: { value: cards } }, alphaToCoverage: true },
    ),
  ).frustumCulled = !far; // one cup can be out of sight, a whole village never is

  // ── strings of little flags, or a cage with a neon rim: both are one strip cut out in the shader
  const trim = (line: Line, frag: string, more: THREE.ShaderMaterialParameters = {}) => {
    const m = shader(
      "varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position,1.); vD = -m.z; gl_Position = projectionMatrix * m; }",
      `varying vec2 vU; varying float vD; uniform float uT; uniform vec3 uHome, uAway; ${frag}`,
      { side: THREE.DoubleSide, ...more },
    );
    put(sweep(line, [6, ...FAR, 2]), m);
    put(sweep(line, NEAR), m, near);
  };
  if (v.bunting)
    trim(
      [
        [-0.1, 2.5, ""],
        [-0.1, 4, ""],
      ],
      `void main(){ float x = fract(vU.x / 6.) * 2. - 1., top = .5 + .5 * x * x, k = fract(vU.x * 1.6) * 2. - 1., d = (top - vU.y) * 1.5, n = floor(vU.x * 1.6);
        if (d < 0. || d > max(.06, .5 * (1. - abs(k)))) discard;
        vec3 c = d < .05 ? vec3(.95) : mod(n, 4.) < 1. ? vec3(.9,.06,.08) : mod(n, 4.) < 2. ? vec3(1.,.95,.82) : mod(n, 4.) < 3. ? vec3(1.,.62,.04) : vec3(.05,.3,.75);
        gl_FragColor = vec4(c * (.86 + .14 * k) * ${shade}, 1.); }`,
    );
  if (v.cage)
    trim(
      [
        [-0.15, 0.9, ""],
        [-0.15, 6.4, ""],
      ],
      `void main(){ float y = vU.y * 5.5; vec2 q = vec2(vU.x + y, vU.x - y) * 2.6, w = fwidth(q), e = abs(fract(q) - .5);
        vec2 l = smoothstep(.06 + w, vec2(.06), .5 - e); float wire = mix(max(l.x, l.y) * .34, .06, smoothstep(.12, .4, max(w.x, w.y)));
        float post = smoothstep(.09, .06, abs(fract(vU.x / 4.) - .5) * 4.);
        vec3 c = mix(vec3(.5,.48,.7), vec3(.2,.14,.34), post); float a = max(wire, post);
        float r = abs(y - 5.3), tube = smoothstep(.09, .05, r); vec3 n = mix(vec3(1.,.05,.35), vec3(.05,.75,1.), step(.5, fract(vU.x / 24.)));
        c = mix(c, mix(n * 1.3, vec3(1.), smoothstep(.05, 0., r) * .7), tube); a = max(a, tube);
        float g = exp(-r * 5.) * .5; gl_FragColor = vec4(c * a + n * g * (1. - a), a); }`,
      {
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      },
    );
  if (v.snow) {
    const at: number[] = [];
    for (let i = 0; i < (phone ? 500 : 900); i++) at.push(r() * 44, r() * 18, r() * 44);
    // a box of flakes that travels with the camera; small and never close, or they pass for the ball
    put(
      many({ iP: [3, at] }),
      shader(
        `attribute vec3 iP; varying vec2 vU; uniform float uT, uCalm;
        void main(){ float t = uT * (1. - uCalm * .8); vec3 half3 = vec3(22., 0., 22.), at = cameraPosition - half3;
          vec3 p = iP + vec3(t * .7 + sin(t + iP.z) * .5, -t * (1.3 + fract(iP.x * 7.) * .9), t * .2);
          p = vec3(at.x + mod(p.x - at.x, 44.), mod(p.y, 18.), at.z + mod(p.z - at.z, 44.));
          vU = position.xy * 2.; gl_Position = face(p, position.xy * (.05 + fract(iP.z * 5.) * .06) * max(1., -(viewMatrix * vec4(p, 1.)).z / 14.));
          if (gl_Position.w < 9.) gl_Position = vec4(2., 2., 2., 1.); }`,
        "varying vec2 vU; void main(){ float a = smoothstep(1., .5, length(vU)); gl_FragColor = vec4(vec3(1.), a * .8); }",
        { transparent: true, depthWrite: false },
      ),
    ).frustumCulled = false;
  }

  // ── ticker tape
  const n = calm ? 0 : phone ? 700 : 1300,
    iP: number[] = [],
    iA: number[] = [];
  for (let i = 0; i < n; i++) {
    const shot = i % 5 < 2; // cannons by the goal; the rest falls from the roof
    iP.push(
      ...(shot
        ? [LX + 0.6, 0.6, (i % 2 ? 1 : -1) * (LZ - 3)]
        : [2 + r() * (LX + 3), 4 + r() * 12, -LZ - 3 + r() * (LZ * 2 + 3)]),
    );
    iA.push(r(), r(), r(), shot ? 1 : 0);
  }
  const tape = put(
    many({ iP: [3, iP.length ? iP : [0, 0, 0]], iA: [4, iA.length ? iA : [0, 0, 0, 0]] }),
    shader(
      `attribute vec3 iP; attribute vec4 iA; varying vec3 vC; uniform vec2 uBoom; uniform vec3 uHome, uAway;
      void main(){ float t = uBoom.x - iA.x * .5; vec3 p = iP; float s = uBoom.y;
        if (iA.w > .5) { float k = 1. - exp(-t * 1.9);
          p += vec3(-(2. + iA.y * 9.), 5. + iA.z * 8., -sign(iP.z) * (iA.x * 9. - 2.)) * k; p.y -= .55 * t * t; }
        else p.y -= t * (1.6 + iA.y * 1.5);
        p.x *= s; p.xz += vec2(sin(t * 2.3 + iA.y * 30.), cos(t * 1.9 + iA.z * 30.)) * .35;
        float a = t * (3. + iA.z * 6.) + iA.y * 20.;
        vec2 q = position.xy * vec2(.17, .27); q.y *= cos(a); q = mat2(cos(a*.4), sin(a*.4), -sin(a*.4), cos(a*.4)) * q;
        vC = (iA.y < .5 ? (s > 0. ? uHome : uAway) : iA.y < .78 ? vec3(.95) : vec3(1.,.62,.05)) * (.72 + .28 * abs(cos(a)));
        gl_Position = face(p, q);
        // not under the grass, and never a sheet across the lens
        if (t < 0. || p.y < .03 || gl_Position.w < 5.) gl_Position = vec4(2., 2., 2., 1.); }`,
      "varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }",
      { side: THREE.DoubleSide },
    ),
  );
  tape.frustumCulled = false;
  tape.visible = false;

  // the web fonts may land after the first drawing
  let live = true;
  keep({ dispose: () => (live = false) });
  document.fonts
    ?.load(`800 40px ${FONT}`)
    .then(() => live && [words, cloth, banner, screen, cards].forEach((t) => t?.again()))
    .catch(() => {});

  const tint = new THREE.Color(),
    ease = (dt: number, k: number) => 1 - Math.exp(-dt * k);
  return {
    tick(
      dt: number,
      s: {
        happy: 0 | 1 | null;
        hype: number;
        fx: number;
        fz: number;
        score: [number, number];
        clock: string;
        tall: boolean;
      },
    ) {
      U.uT.value += dt;
      near.visible = s.tall;
      U.uTall.value = s.tall ? 1 : 0;
      const text = `${s.score[0]} - ${s.score[1]}`,
        flip = s.happy !== cheer;
      if (flip && s.happy !== null) U.uBoom.value.set(0, s.happy ? -1 : 1);
      U.uBoom.value.x += dt;
      tape.visible = n > 0 && U.uBoom.value.x < 9;
      if (text !== score) {
        score = text;
        words.again();
        clock = ""; // the screens show the score too
      }
      if (flip || (s.clock !== clock && s.happy === null) || !clock) {
        cheer = s.happy;
        clock = s.clock || " ";
        screen.again();
      }
      const j = U.uJoy.value;
      j.x += ((s.happy === 0 ? 1 : 0) - j.x) * ease(dt, 5);
      j.y += ((s.happy === 1 ? 1 : 0) - j.y) * ease(dt, 5);
      U.uHype.value += (Math.min(1, Math.max(0, s.hype)) - U.uHype.value) * ease(dt, 3);
      // a Mexican wave: two laps, every half minute, unless there is something better to watch
      const t = (U.uT.value + 18) % 30,
        w = U.uWave.value,
        on = t < 16 && s.happy === null && s.hype < 0.6 && !calm;
      w.x += ((on ? 1 : 0) - w.x) * ease(dt, 2.5);
      w.y = (t / 8) % 1;
      const k = s.happy === null ? null : kits[s.happy];
      party.value.set(k?.r ?? 1, k?.g ?? 1, k?.b ?? 1, k ? 1 : 0);
      glow.value.lerp(
        k ? tint.copy(k).multiplyScalar(1.5) : tint.set(v.neon ? "#8a2be2" : v.night ? "#3f63e0" : "#000000"),
        ease(dt, 4),
      );
      key.target.position.set(Math.round(s.fx), 0, -1);
      key.position.set(Math.round(s.fx) + v.key[2][0], v.key[2][1], v.key[2][2]);
    },
  };
}

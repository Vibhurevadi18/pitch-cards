/* The match you play, in 3D: a floodlit ground, a crowd, a keeper, a striker, a ball and a net that moves.
   It only draws what PlayMatch tells it; the rules live in engine/play.ts. Metres; the goal line is z = 0. */
import * as THREE from "three";
import type { Pt } from "../engine/play";
import { halo, makeStage, type Keep } from "./scene3d";
import { loadBodies, type Footballer, type Pose } from "./body3d";

export const HW = 3.2,
  BAR = 2.6;
const DEEP = 1.9,
  R = 0.115,
  SPOT = { mine: 11, theirs: 14 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (k: number) => 1 - (1 - k) ** 3;

export interface View {
  mine: boolean;
  phase: "ready" | "aim" | "fly" | "after";
  /** seconds in this phase, and the rival's run-up from 0 to 1 */
  el: number;
  run: number;
  fly: number;
  aim: Pt;
  ring: number;
  hot: boolean;
  keeper: number;
  dive?: Pt;
  reach: number;
  shot: Pt;
  res?: "goal" | "saved" | "post" | "wide";
  tackled?: boolean;
  keeperName: string;
  shooterName: string;
}

const canvasTex = (keep: Keep, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = keep(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** The classic ball: 12 black pentagons, 20 white hexagons and the seams between them. */
function ballTexture(keep: Keep) {
  const f = (1 + Math.sqrt(5)) / 2,
    pent: THREE.Vector3[] = [],
    hex: THREE.Vector3[] = [];
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      pent.push(V(0, a, b * f), V(a, b * f, 0), V(b * f, 0, a));
      hex.push(V(0, a / f, b * f), V(a / f, b * f, 0), V(b * f, 0, a / f));
      for (const c of [-1, 1]) hex.push(V(a, b, c));
    }
  const all = [
    ...pent.map((p) => ({ p: p.normalize(), w: 0.045, b: 1 })),
    ...hex.map((p) => ({ p: p.normalize(), w: 0, b: 0 })),
  ];
  return canvasTex(keep, 512, 256, (g) => {
    const im = g.createImageData(512, 256),
      d = V();
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 512; x++) {
        const th = ((y + 0.5) / 256) * Math.PI,
          ph = (x / 512) * Math.PI * 2;
        d.set(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
        let b1 = -9,
          b2 = -9,
          black = 0;
        for (const c of all) {
          const v = d.dot(c.p) - c.w;
          if (v > b1) {
            b2 = b1;
            b1 = v;
            black = c.b;
          } else if (v > b2) b2 = v;
        }
        const v = b1 - b2 < 0.012 ? 120 : black ? 22 : 240;
        im.data.set([v, v, v, 255], (y * 512 + x) * 4);
      }
    g.putImageData(im, 0, 0);
  });
}

function pitch(scene: THREE.Scene, keep: Keep) {
  const S = 1024,
    size = 80,
    turf = canvasTex(keep, S, S, (g) => {
      g.fillStyle = "#35602c";
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 90000; i++) {
        const l = 15 + Math.random() * 23;
        g.fillStyle = `hsla(${88 + Math.random() * 24},${30 + Math.random() * 18}%,${l}%,.55)`;
        g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random(), 2 + Math.random() * 5);
      }
    });
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
  turf.repeat.set(16, 16);
  const m = keep(new THREE.MeshStandardMaterial({ map: turf, bumpMap: turf, bumpScale: 1.6, roughness: 0.95 }));
  m.onBeforeCompile = (s) => {
    s.vertexShader = `varying vec2 vG;\n${s.vertexShader}`.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvG = position.xy;",
    );
    // mown stripes, and worn patches so the tiling does not show
    s.fragmentShader = `varying vec2 vG;\n${s.fragmentShader}`.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      float st = smoothstep(-.06,.06, sin(vG.y * 1.142));
      float w = sin(vG.x*.9+sin(vG.y*.7)*2.)*sin(vG.y*1.1+vG.x*.4);
      diffuseColor.rgb *= mix(.74, 1.06, st) * (1. + w * .09);`,
    );
  };
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(size, size)), m);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = 18;
  ground.receiveShadow = true;
  scene.add(ground);
  const chalk = keep(
      new THREE.MeshStandardMaterial({ color: "#dfe6dc", roughness: 1, transparent: true, opacity: 0.86 }),
    ),
    line = (x: number, z: number, w: number, l: number) => {
      const o = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, l)), chalk);
      o.rotation.x = -Math.PI / 2;
      o.position.set(x, 0.012, z);
      o.receiveShadow = true;
      scene.add(o);
    };
  line(0, 0, 60, 0.11);
  for (const [half, deep] of [
    [HW + 5, 5.5],
    [HW + 14, 16.5],
  ]) {
    line(0, deep, half * 2, 0.11);
    for (const s of [-1, 1]) line(s * half, deep / 2, 0.11, deep);
  }
  const spot = new THREE.Mesh(keep(new THREE.CircleGeometry(0.13, 20)), chalk);
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, 0.013, SPOT.mine);
  scene.add(spot);
}

/** Four stands full of people, LED boards, roof lights and floodlights. */
function ground(scene: THREE.Scene, keep: Keep, phone: boolean) {
  const t = { value: 0 },
    jump = { value: 0 },
    rows = 18,
    per = phone ? 84 : 118,
    n = rows * per * 4,
    person = keep(new THREE.CapsuleGeometry(0.17, 0.34, 2, 6).scale(1.15, 1, 0.75)),
    head = keep(new THREE.IcosahedronGeometry(0.105, 1)),
    seed = keep(
      new THREE.InstancedBufferAttribute(new Float32Array(n), 1) as never as THREE.InstancedBufferAttribute & {
        dispose(): void;
      },
    );
  const mat = () => {
    const m = keep(new THREE.MeshLambertMaterial());
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = t;
      s.uniforms.uJ = jump;
      s.vertexShader = `attribute float aS; uniform float uT,uJ;\n${s.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed.y += sin(uT * (1.2 + aS) + aS * 40.) * .025 + uJ * abs(sin(uT * (7. + aS * 3.) + aS * 30.)) * .42;`,
      );
    };
    return m;
  };
  person.setAttribute("aS", seed);
  head.setAttribute("aS", seed);
  const bodies = new THREE.InstancedMesh(person, mat(), n),
    heads = new THREE.InstancedMesh(head, mat(), n),
    o = new THREE.Object3D(),
    c = new THREE.Color(),
    glow = keep(halo()),
    concrete = keep(new THREE.MeshLambertMaterial({ color: "#1b2230" })),
    roofM = keep(new THREE.MeshLambertMaterial({ color: "#0c1018" })),
    lamp = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color("#eaf2ff").multiplyScalar(3.2) }));
  const shirts = [
      "#157a60",
      "#8b95a6",
      "#141c2c",
      "#1b2231",
      "#4a5568",
      "#6e2229",
      "#0f141f",
      "#222b3d",
      "#2b3446",
      "#10151f",
    ],
    skins = ["#8d5a3c", "#c68c66", "#5b3826", "#e0ac86"];
  const led = canvasTex(keep, 1024, 64, (g) => {
    g.fillStyle = "#04130f";
    g.fillRect(0, 0, 1024, 64);
    g.font = "900 42px Archivo, sans-serif";
    g.fillStyle = "#22e0ae";
    g.fillText("TRANSFER WINDOW", 24, 47);
    g.fillStyle = "#ffffff";
    g.fillText("DEADLINE DAY", 560, 47);
  });
  led.wrapS = THREE.RepeatWrapping;
  led.repeat.x = 4;
  const board = keep(new THREE.MeshBasicMaterial({ map: led }));
  // [x, z, turn, length]
  const sides = [
    [0, -11.5, 0, 56],
    [0, 46, Math.PI, 56],
    [-25, 17, Math.PI / 2, 58],
    [25, 17, -Math.PI / 2, 58],
  ];
  let i = 0;
  sides.forEach(([x, z, turn, len]) => {
    const s = new THREE.Group();
    s.position.set(x, 0, z);
    s.rotation.y = turn;
    s.updateMatrixWorld();
    const b = new THREE.Mesh(keep(new THREE.PlaneGeometry(len, 0.95)), board);
    b.position.set(0, 0.48, 1.4);
    const deep = rows * 0.85,
      tall = rows * 0.48,
      slope = new THREE.Mesh(keep(new THREE.PlaneGeometry(len, Math.hypot(deep, tall))), concrete);
    slope.rotation.x = -Math.PI / 2 + Math.atan2(tall, deep);
    slope.position.set(0, 0.9 + tall / 2, -deep / 2);
    const wall = new THREE.Mesh(keep(new THREE.PlaneGeometry(len, 1.2)), concrete);
    wall.position.set(0, 0.6, 0.2);
    const roof = new THREE.Mesh(keep(new THREE.BoxGeometry(len + 4, 0.5, 9)), roofM);
    roof.position.set(0, tall + 2.9, -deep + 3.2);
    roof.rotation.x = 0.1;
    s.add(b, slope, wall, roof);
    for (let k = -3; k <= 3; k++) {
      const p = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.6, 0.42)), lamp);
      p.position.set((k * len) / 7, tall + 3, -deep + 7.8);
      p.rotation.x = 0.35;
      const h = new THREE.Sprite(
        keep(
          new THREE.SpriteMaterial({
            map: glow,
            color: "#cfe0ff",
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
          }),
        ),
      );
      h.position.copy(p.position).add(V(0, 0, 0.3));
      h.scale.set(9, 6, 1);
      s.add(p, h);
    }
    scene.add(s);
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < per; k++, i++) {
        const empty = Math.random() < 0.06;
        o.position.set(
          ((k + 0.5) / per - 0.5) * len + (Math.random() - 0.5) * 0.25,
          1.25 + r * 0.48 + Math.random() * 0.1,
          -0.3 - r * 0.85,
        );
        o.scale.setScalar(empty ? 0.001 : 0.92 + Math.random() * 0.2);
        o.rotation.set(0, (Math.random() - 0.5) * 0.7, 0);
        o.updateMatrix();
        bodies.setMatrixAt(i, o.matrix.premultiply(s.matrixWorld));
        o.matrix.multiply(new THREE.Matrix4().makeTranslation(0, 0.45, 0.02));
        heads.setMatrixAt(i, o.matrix);
        const dim = 0.32 + Math.random() * 0.45; // the light is on the pitch, not on them
        bodies.setColorAt(i, c.set(shirts[Math.floor(Math.random() * shirts.length)]).multiplyScalar(dim));
        heads.setColorAt(i, c.set(skins[Math.floor(Math.random() * skins.length)]).multiplyScalar(dim));
        seed.setX(i, Math.random());
      }
  });
  bodies.frustumCulled = heads.frustumCulled = false;
  keep(bodies);
  keep(heads);
  scene.add(bodies, heads);
  return (dt: number, wild: number) => {
    t.value += dt;
    jump.value += (wild - jump.value) * Math.min(1, dt * 6);
    led.offset.x += dt * 0.03;
  };
}

/** Posts and a net made of real strings that bulge where the ball hits. */
function goal(scene: THREE.Scene, keep: Keep) {
  const white = keep(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3 })),
    bar = (len: number, x: number, y: number, flat: boolean) => {
      const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.06, len, 16)), white);
      m.position.set(x, y, 0);
      if (flat) m.rotation.z = Math.PI / 2;
      m.castShadow = true;
      scene.add(m);
    };
  bar(BAR + 0.06, -HW - 0.06, BAR / 2, false);
  bar(BAR + 0.06, HW + 0.06, BAR / 2, false);
  bar(HW * 2 + 0.24, 0, BAR + 0.06, true);
  const pts: number[] = [],
    gap = 0.16;
  /** strings over a surface given by its corner and two edges */
  const sheet = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => {
    const na = Math.round(a.length() / gap),
      nb = Math.round(b.length() / gap),
      at = (i: number, j: number) =>
        o
          .clone()
          .addScaledVector(a, i / na)
          .addScaledVector(b, j / nb);
    for (let i = 0; i <= na; i++)
      for (let j = 0; j <= nb; j++) {
        if (i < na) pts.push(...at(i, j), ...at(i + 1, j));
        if (j < nb) pts.push(...at(i, j), ...at(i, j + 1));
      }
  };
  const top = -0.9; // the net hangs from the bar back to here, then slopes to the ground
  sheet(V(-HW, BAR, 0), V(HW * 2), V(0, -0.1, top));
  sheet(V(-HW, BAR - 0.1, top), V(HW * 2), V(0, -BAR + 0.1, -DEEP - top));
  for (const s of [-1, 1]) sheet(V(s * HW, 0, 0), V(0, 0, -DEEP), V(0, BAR - 0.06, 0));
  // the side panels stop at the sloping back
  const back = (y: number) => top + (-DEEP - top) * (1 - y / (BAR - 0.1));
  for (let i = 0; i < pts.length; i += 3)
    pts[i + 2] = Math.max(pts[i + 2], back(Math.max(0, Math.min(BAR - 0.1, pts[i + 1]))));
  const geo = keep(new THREE.BufferGeometry()),
    attr = new THREE.Float32BufferAttribute(pts, 3),
    mat = keep(new THREE.LineBasicMaterial({ color: "#f2f6ff", transparent: true, opacity: 0.5 }));
  geo.setAttribute("position", attr);
  scene.add(new THREE.LineSegments(geo, mat));
  let was = 0;
  return {
    back,
    see: (o: number) => (mat.opacity = o),
    bulge(p: THREE.Vector3, amount: number) {
      if (!amount && !was) return;
      was = amount;
      for (let i = 0; i < pts.length; i += 3) {
        const d = (pts[i] - p.x) ** 2 + (pts[i + 1] - p.y) ** 2 + ((pts[i + 2] - p.z) * 0.5) ** 2,
          k = amount * Math.exp(-d * 1.5);
        attr.setXYZ(i / 3, pts[i], pts[i + 1] + k * 0.12, pts[i + 2] - k);
      }
      attr.needsUpdate = true;
    },
  };
}

export async function makeMatch(el: HTMLElement, calm: boolean) {
  const phone = !matchMedia("(pointer: fine)").matches;
  let view: View | undefined,
    time = 0,
    tall = false,
    shake = 0;
  const st = makeStage(
      el,
      (x) => (tall = x),
      (dt) => {
        draw(dt);
        return true;
      },
    ),
    { scene, cam, keep, renderer } = st;
  scene.background = new THREE.Color("#060a14");
  scene.fog = new THREE.Fog("#0a1020", 26, 85);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMappingExposure = 1.2;
  scene.add(new THREE.HemisphereLight("#cfe0ff", "#2c4a26", 1.25));
  const key = new THREE.DirectionalLight("#fff6e6", 2.6);
  key.position.set(-9, 15, 12);
  key.target.position.set(0, 0, 6);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 13, bottom: -11, near: 1, far: 45 });
  const rim = new THREE.DirectionalLight("#9fc4ff", 1.7);
  rim.position.set(8, 11, -14);
  scene.add(key, key.target, rim);
  keep(key.shadow);

  pitch(scene, keep);
  const crowd = ground(scene, keep, phone),
    net = goal(scene, keep);
  const ball = new THREE.Mesh(
    keep(new THREE.SphereGeometry(R, 32, 20)),
    keep(new THREE.MeshStandardMaterial({ map: ballTexture(keep), roughness: 0.38 })),
  );
  ball.castShadow = true;
  scene.add(ball);
  const overlay = (color: string, opacity: number) =>
    keep(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthTest: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
  const rimM = overlay("#b6f24a", 0.95),
    fillM = overlay("#b6f24a", 0.1),
    mark = new THREE.Group(),
    dots = Array.from(
      { length: 16 },
      () => new THREE.Mesh(keep(new THREE.SphereGeometry(0.026, 8, 6)), overlay("#ffffff", 0.8)),
    );
  mark.add(
    new THREE.Mesh(keep(new THREE.RingGeometry(0.965, 1, 72)), rimM),
    new THREE.Mesh(keep(new THREE.CircleGeometry(1, 48)), fillM),
  );
  scene.add(mark, ...dots);

  let bodies: Awaited<ReturnType<typeof loadBodies>>;
  try {
    bodies = await loadBodies(keep);
  } catch (e) {
    st.stop();
    throw e;
  }
  // you are always in green, the rival in red; both keepers wear their own colour
  const team = (keeper: string, shirt: string, shorts: string) => ({
      gk: bodies({ shirt: keeper, shorts: "#11151d", socks: keeper, boots: "#e9edf3", gloves: "#f3f6fb" }),
      st: bodies({ shirt, shorts, socks: shirt, boots: "#ff7a1a" }),
    }),
    us = team("#e2a512", "#0f9a76", "#f1f4f8"),
    them = team("#7a35c9", "#c4222f", "#151a24");
  for (const f of [us.gk, us.st, them.gk, them.st]) {
    f.root.visible = false;
    scene.add(f.root);
  }

  const place = { from: V(), to: V(), vel: V(), at: V(), gone: false, hit: 0 };
  const at = (p: Pt, mine: boolean) => V(p.x * HW * (mine ? 1 : -1), Math.max(R, p.y * BAR), 0);
  const arc = (k: number, out: THREE.Vector3) => {
    out.lerpVectors(place.from, place.to, k);
    out.y += Math.sin(k * Math.PI) * (0.25 + place.to.y * 0.12);
    return out;
  };
  const stand = (f: Footballer, x: number, z: number) => {
    // knees bend, boots stay on the grass
    f.root.position.set(x, 1, z);
  };
  const land = (f: Footballer, p: Pose) => {
    f.pose(p);
    f.root.position.y -= f.feet();
    f.root.updateMatrixWorld(true);
  };

  let fall = 0;
  function keeper(f: Footballer, v: View, dt: number) {
    const side = v.mine ? 1 : -1,
      kx = v.keeper * HW * side,
      ready: Pose = {
        spine: V(0, 1, 0.34),
        armL: V(0.62, -0.62, 0.35),
        foreL: V(0.25, 0.12, 0.9),
        armR: V(-0.62, -0.62, 0.35),
        foreR: V(-0.25, 0.12, 0.9),
        thighL: V(0.32, -0.88, 0.42),
        shinL: V(0.08, -0.95, -0.34),
        thighR: V(-0.32, -0.88, 0.42),
        shinR: V(-0.08, -0.95, -0.34),
      };
    f.root.rotation.set(0, 0, 0);
    const k = !v.dive ? 0 : v.phase === "fly" ? Math.min(1, v.fly) : v.phase === "after" ? 1 : 0;
    if (!k || !v.dive) {
      fall = 0;
      const step = Math.sin(time * 9) * 0.1 * (v.phase === "ready" || v.phase === "aim" ? 1 : 0.3);
      ready.thighL!.y += Math.max(0, step);
      ready.thighR!.y += Math.max(0, -step);
      stand(f, kx, 0.25);
      return land(f, ready);
    }
    // how far the rules let him get, then the hands go there and the body follows
    const goal = at(v.dive, v.mine),
      base = V(kx, 0.9, 0.25),
      chest = V(kx, 1.05, 0.25),
      d = goal.clone().sub(chest),
      most = v.reach * HW;
    if (d.length() > most) d.setLength(most);
    const hand = chest.clone().add(d).setZ(0.32),
      e = ease(k),
      far = Math.min(1, Math.max(0, (Math.hypot(d.x, Math.max(0, d.y - 0.5)) - 0.35) / 0.8)),
      lean = Math.atan2(d.x, Math.max(0.12, d.y + 0.35)) * far,
      up = V(Math.sin(lean), Math.cos(lean)),
      pelvis = base.clone().lerp(hand.clone().addScaledVector(up, -1.24), far);
    pelvis.y = Math.max(0.28, pelvis.y);
    pelvis.z = 0.25;
    if (v.phase === "after" && far > 0.25) {
      fall = Math.min(1, fall + dt * 2.6);
      const g = fall * fall;
      pelvis.y += (0.2 - pelvis.y) * g;
      f.root.rotation.z = -(lean * e + (Math.sign(lean) * 1.5 - lean) * g);
    } else f.root.rotation.z = -lean * e;
    f.root.position.lerpVectors(base, pelvis, e);
    // he lands stretched out, not curled up
    if (fall) {
      const r = f.root.rotation.z;
      hand.lerp(V(-Math.sin(r), Math.cos(r)).multiplyScalar(1.24).add(f.root.position).setY(0.2).setZ(0.45), fall);
    }
    const s = Math.sign(d.x) || 1,
      loose: Pose = {
        ...ready,
        spine: V(0, 1, 0.12),
        thighL: V(0.22, -0.9, s > 0 ? 0.5 * far : -0.15),
        shinL: V(0.05, -0.8, s > 0 ? -0.7 * far : -0.25),
        thighR: V(-0.22, -0.9, s < 0 ? 0.5 * far : -0.15),
        shinR: V(-0.05, -0.8, s < 0 ? -0.7 * far : -0.25),
      };
    for (const key of Object.keys(ready) as (keyof Pose)[])
      loose[key] = ready[key]!.clone().normalize().lerp(loose[key]!.normalize(), e);
    f.pose(loose, hand, e);
    if (far <= 0.25) f.root.position.y -= f.feet();
  }
  function striker(f: Footballer, v: View) {
    const bz = v.mine ? SPOT.mine : SPOT.theirs,
      run = v.mine ? 1 : v.run,
      back = (1 - run) * 4.2,
      gait = Math.sin(run * 17),
      kick = v.phase === "fly" ? Math.min(1, v.el / 0.16) : v.phase === "after" ? 1 : 0,
      wind = v.mine ? (v.phase === "aim" ? Math.min(1, v.el * 2.2) : kick ? 1 : 0) : Math.max(0, (run - 0.85) / 0.15);
    // he faces the goal, standing foot beside the ball
    f.root.rotation.set(0, Math.PI, 0);
    stand(
      f,
      v.mine ? -0.42 - (v.phase === "fly" || v.phase === "after" ? 0 : tall ? 0.75 : 1.5) : 0.42,
      bz + (v.mine && v.phase !== "fly" && v.phase !== "after" ? 0.2 : 0.42) + back,
    );
    const swing = kick ? -0.9 + ease(kick) * 2.1 : -0.9 * wind,
      moving = run < 0.98 && !v.mine ? gait : 0;
    f.root.rotation.x = 0.1 + wind * 0.08;
    land(f, {
      spine: V(0, 1, 0.12 + wind * 0.1),
      thighR: V(-0.14, -1, moving ? moving * 0.8 : swing * 0.75),
      shinR: V(-0.02, -1, moving ? moving * 0.5 - 0.5 : kick ? swing * 0.7 : -wind * 1.5),
      thighL: V(0.12, -1, moving ? -moving * 0.8 : 0.16),
      shinL: V(0.02, -1, moving ? -moving * 0.5 - 0.5 : -0.12),
      armL: V(0.7 + wind * 0.4, -0.75, moving ? moving * 0.8 : 0.2 - wind * 0.3),
      foreL: V(0.35, -0.6, 0.55),
      armR: V(-0.6, -0.8, moving ? -moving * 0.8 : -0.1 + wind * 0.4),
      foreR: V(-0.2, -0.6, 0.6),
    });
  }

  const eye = V(),
    look = V(),
    lookNow = V(0, 1.4, 0);
  let cut = true;
  function camera(v: View | undefined, dt: number) {
    let half = HW + 1;
    if (!v) {
      // before kick-off: a slow look around the ground
      eye.set(Math.sin(time * 0.12) * 5, 2.4, 17);
      look.set(0, 2.6, 0);
    } else if (v.mine) {
      eye.set(0.35, tall ? 2.3 : 2, SPOT.mine + (tall ? 5.4 : 7));
      look.set(0, tall ? 0.75 : 1.75, 0);
    } else {
      eye.set(0, 4.3, -8.6); // high enough to see their striker over the bar
      look.set(0, tall ? 2.1 : 1.9, 0);
      half -= 0.35;
    }
    if (v?.phase === "after" && v.res === "goal" && !calm) {
      const k = ease(Math.min(1, v.el / 1.1));
      eye.lerp(V(place.to.x * 0.5, 1.5, v.mine ? 7 : -7.6), k * 0.55);
      look.lerp(V(place.to.x, place.to.y, -1), k * 0.5);
    }
    if (cut) {
      cam.position.copy(eye);
      lookNow.copy(look);
      cut = false;
    }
    const s = 1 - Math.exp(-dt * 9);
    cam.position.lerp(eye, s);
    lookNow.lerp(look, s);
    const dist = Math.abs(v ? (v.mine ? SPOT.mine + (tall ? 5.4 : 7) : -8.6) : 17),
      fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / dist / cam.aspect));
    cam.fov = Math.max(v && !v.mine ? 36 : 32, Math.min(80, fov));
    cam.updateProjectionMatrix();
    cam.lookAt(lookNow);
    shake = Math.max(0, shake - dt * 2.4);
    if (shake && !calm) {
      const a = shake * shake * 0.035;
      cam.rotation.x += Math.sin(time * 71) * a;
      cam.rotation.y += Math.sin(time * 83) * a;
    }
  }

  function draw(dt: number) {
    time += dt;
    const v = view,
      happy = v?.phase === "after" && ((v.mine && v.res === "goal") || (!v.mine && v.res !== "goal"));
    crowd(dt, happy ? 1 : v?.phase === "fly" ? 0.25 : 0);
    mark.visible = false;
    for (const d of dots) d.visible = false;
    camera(v, dt);
    if (!v) return;
    net.see(v.mine ? 0.5 : 0.26);
    const a = v.mine ? them.gk : us.gk,
      b = v.mine ? us.st : them.st;
    for (const f of [us.gk, us.st, them.gk, them.st]) f.root.visible = f === a || f === b;
    keeper(a, v, dt);
    striker(b, v);
    place.from.set(0, R, v.mine ? SPOT.mine : SPOT.theirs);
    if (v.phase === "aim") {
      place.to.copy(at(v.aim, v.mine));
      mark.visible = true;
      mark.position.copy(place.to).setZ(0.1);
      mark.scale.set(v.ring * HW, v.ring * BAR, 1);
      const c = v.hot ? "#ff5f6d" : "#b6f24a";
      rimM.color.set(c);
      fillM.color.set(c);
      dots.forEach((d, i) => {
        d.visible = true;
        arc((i + 1) / 18, d.position);
      });
    }
    if (v.phase === "ready" || v.phase === "aim" || v.tackled) {
      ball.position.copy(place.from);
      place.gone = false;
      place.hit = 0;
      net.bulge(place.to, 0);
      return;
    }
    place.to.copy(at(v.shot, v.mine));
    if (v.phase === "fly") {
      arc(Math.min(1, v.fly), ball.position);
      ball.rotation.x -= dt * 22;
      ball.rotation.y += dt * 6;
      return;
    }
    // after the line: into the net, off the gloves or the post, or away past the goal
    const p = ball.position,
      out = Math.sign(place.to.x) || 1;
    if (!place.gone) {
      place.gone = true;
      p.copy(place.to);
      place.vel.set(place.to.x * 0.6, 0.6, -15);
      if (v.res === "saved") place.vel.set(out * 4.5, 2.6, 5);
      if (v.res === "post") place.vel.set(-out * 2.5, 1.2, 8);
      if (v.res === "goal") shake = 1;
      else if (v.res !== "wide") shake = 0.55;
    }
    place.vel.y -= 9.8 * dt;
    p.addScaledVector(place.vel, dt);
    if (p.y < R) {
      p.y = R;
      place.vel.y = Math.abs(place.vel.y) * 0.5;
      place.vel.multiplyScalar(0.86);
    }
    if (v.res === "goal") {
      const z = net.back(p.y) - 0.35 * Math.max(0, 1 - place.hit * 1.6);
      if (p.z < z) {
        p.z = z;
        place.vel.set(place.vel.x * 0.2, Math.min(0, place.vel.y), 0.5);
        place.hit ||= 0.001;
        place.at.copy(p);
      }
      p.x = THREE.MathUtils.clamp(p.x, -HW + R, HW - R);
      if (place.hit) {
        place.hit += dt;
        net.bulge(place.at, 0.55 * Math.exp(-place.hit * 3.2) * Math.cos(place.hit * 9));
      }
    }
    ball.rotation.x += place.vel.z * dt * 4;
  }

  st.start();
  const ray = new THREE.Raycaster(),
    plane = new THREE.Plane(V(0, 0, 1), 0),
    hit = V();
  let named = "";
  return {
    stop: st.stop,
    show(v: View | undefined) {
      if (v && v.mine !== view?.mine) cut = true;
      if (v) {
        const k = `${v.mine}${v.keeperName}${v.shooterName}`;
        if (k !== named) {
          named = k;
          (v.mine ? them.gk : us.gk).name(v.keeperName, "1", "#ffffff");
          (v.mine ? us.st : them.st).name(v.shooterName, "9", "#ffffff");
        }
      }
      view = v;
    },
    /** Which part of the goal a point on the screen covers. */
    point(x: number, y: number): Pt {
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), cam);
      if (!ray.ray.intersectPlane(plane, hit)) return { x: 0, y: 1.25 };
      return {
        x: Math.max(-1.25, Math.min(1.25, (hit.x / HW) * (view?.mine === false ? -1 : 1))),
        y: Math.max(0.04, Math.min(1.25, hit.y / BAR)),
      };
    },
  };
}
export type Match3D = Awaited<ReturnType<typeof makeMatch>>;

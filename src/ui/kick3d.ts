/* Draws a live match (engine/kick.ts): a sunny town park in flat, inked colours. No rules here. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import FACES from "../data/faces.json";
import type { Card } from "../engine/catalog";
import { BALL, BAR, GOAL, LX, LZ, type Kick, type Man } from "../engine/kick";
import { mulberry32 } from "../engine/rng";
import { loadBodies, ramp, type Footballer, type Pose } from "./body3d";
import { cutUrl } from "./CardView";
import { makeStage, type Keep } from "./scene3d";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (k: number) => 1 - (1 - k) ** 3;
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
function paint(keep: Keep, w: number, h: number, draw: Draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = keep(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Skin and hair colours read off the player's own card picture; a neutral look when there is none. */
async function looks(card: Card): Promise<{ skin: string; hair: string }> {
  const plain = { skin: "#c68a63", hair: "#2a1c17" },
    url = cutUrl(card),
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
        px.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
        return px;
      },
      skin = at(0.08, 0.22),
      hair = at(-0.56, 0.18);
    if (skin.length < 50) return plain;
    const s = skin[Math.floor(skin.length * 0.6)],
      h = hair[Math.floor(hair.length * 0.15)] ?? [40, 28, 24];
    if (s[0] - s[2] < 12) return plain; // a black and white photo
    const css = (p: number[], k: number) => `rgb(${p.map((v) => Math.min(255, Math.round(v * k))).join()})`;
    return { skin: css(s, 1.06), hair: css(h, 0.95) };
  } catch {
    return plain;
  }
}

function sky(scene: THREE.Scene, keep: Keep) {
  const r = mulberry32(11),
    t = paint(keep, 2048, 768, (g, w, h) => {
      const a = g.createLinearGradient(0, 0, 0, h);
      a.addColorStop(0, "#2f86d6");
      a.addColorStop(0.55, "#7cc4ee");
      a.addColorStop(1, "#fdeccb");
      g.fillStyle = a;
      g.fillRect(0, 0, w, h);
      // big painted clouds: shadow first, then body, then the sunlit tops
      for (let i = 0; i < 13; i++) {
        const x = (i / 13) * w + r() * 90,
          y = h * (0.42 + r() * 0.36),
          s = 40 + r() * 70,
          puffs = Array.from({ length: 13 }, () => [
            x + (r() - 0.5) * s * 4.4,
            y - r() * s * 1.5,
            s * (0.45 + r() * 0.6),
          ]);
        for (const [dy, k, c] of [
          [14, 1.04, "#b9cfe6"],
          [0, 1, "#f3efe6"],
          [-9, 0.8, "#fffdf4"],
        ] as const) {
          g.fillStyle = c;
          for (const [px, py, pr] of puffs) {
            g.beginPath();
            g.arc(px - (dy < 0 ? pr * 0.18 : 0), py + dy, pr * k, 0, 7);
            g.fill();
          }
          g.fillRect(x - s * 2.2, y - s * 0.1 + dy, s * 4.4, s * 0.45);
        }
      }
    });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = 2;
  const m = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(120, 120, 90, 48, 1, true)),
    keep(new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false })),
  );
  m.position.y = 32;
  scene.add(m);
  return (dt: number) => {
    m.rotation.y += dt * 0.004;
  };
}

/** Light through leaves: soft patches that drift with the wind. Shared by the grass and the tufts. */
const SHADE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
  float shade(vec2 p, float t){
    float big = n2(p*.13 + vec2(3.7,1.2)), leaf = n2(p*1.25 + vec2(sin(t*.6)*.25, cos(t*.5)*.2)) * .6 + n2(p*3.1 - t*.05) * .4;
    float edge = smoothstep(9.,19., abs(p.y) + max(0., abs(p.x)-13.)*1.1);
    float cover = smoothstep(.5,.62, big + edge*.33);
    return cover * smoothstep(.36,.5, leaf + .12);
  }`;

function park(scene: THREE.Scene, keep: Keep, phone: boolean) {
  const r = mulberry32(5),
    time = { value: 0 },
    toon = (color: string, map?: THREE.Texture) =>
      keep(new THREE.MeshToonMaterial({ color, map: map ?? null, gradientMap: steps })),
    steps = ramp(keep);
  // ── grass
  const turf = paint(keep, 1024, 1024, (g, w) => {
    g.fillStyle = "#86b13a";
    g.fillRect(0, 0, w, w);
    for (let i = 0; i < 15000; i++) {
      g.strokeStyle = ["#9cc548", "#79a634", "#b0d257", "#6c9a30", "#8fbb40"][Math.floor(r() * 5)];
      g.globalAlpha = 0.6;
      g.lineWidth = 1.5 + r() * 2;
      const x = r() * w,
        y = r() * w;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 6, y - 8, x + (r() - 0.5) * 14, y - 10 - r() * 14);
      g.stroke();
    }
  });
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
  turf.repeat.set(17, 17);
  const lit = (m: THREE.Material, where: string) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = time;
      s.vertexShader = `varying vec2 vW; uniform float uT;\n${s.vertexShader}`.replace(
        "#include <begin_vertex>",
        where,
      );
      s.fragmentShader = `varying vec2 vW; uniform float uT;\n${SHADE}\n${s.fragmentShader}`.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float sh = shade(vW, uT), wear = smoothstep(.62,.85, n2(vW*.55+7.) ) * .35 + smoothstep(3.2,.6, length(vec2(abs(vW.x)-19.4, vW.y)))*.6;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.47,.24), wear * .55);
        diffuseColor.rgb *= mix(vec3(1.08,1.04,.92), vec3(.34,.5,.42), sh);`,
      );
    };
  };
  const gm = keep(new THREE.MeshLambertMaterial({ map: turf }));
  lit(gm, "#include <begin_vertex>\nvW = vec2(position.x, -position.y);");
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(150, 150)), gm);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // tufts that sway
  const blade = keep(new THREE.BufferGeometry()),
    tri: number[] = [];
  for (const [dx, h, dz] of [
    [-0.05, 0.13, 0],
    [0, 0.19, 0.03],
    [0.055, 0.12, -0.02],
  ])
    tri.push(dx - 0.022, 0, dz, dx + 0.022, 0, dz, dx * 2, h, dz);
  blade.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3));
  blade.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      tri.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  const n = phone ? 5000 : 11000,
    tm = keep(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
  lit(
    tm,
    `#include <begin_vertex>
    vW = instanceMatrix[3].xz; transformed.x += transformed.y * sin(uT*1.8 + vW.x*.6 + vW.y*.4) * .28;`,
  );
  const tufts = keep(new THREE.InstancedMesh(blade, tm, n)),
    o = new THREE.Object3D(),
    c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    o.position.set((r() - 0.5) * 62, 0, (r() - 0.5) * 36 - 1);
    const out = Math.abs(o.position.x) > LX || Math.abs(o.position.z) > LZ;
    o.scale.setScalar((out ? 1.7 : 0.75) * (0.7 + r() * 0.8));
    o.rotation.y = (r() - 0.5) * 1.6;
    o.updateMatrix();
    tufts.setMatrixAt(i, o.matrix);
    tufts.setColorAt(i, c.set(["#93bf43", "#a9cf52", "#7fae38", "#bcd75f"][Math.floor(r() * 4)]));
  }
  tufts.frustumCulled = false;
  scene.add(tufts);
  // ── hand-chalked lines
  const chalk = keep(new THREE.MeshBasicMaterial({ color: "#fbf7e8", transparent: true, opacity: 0.8 })),
    flat = (g: THREE.BufferGeometry, x: number, z: number) => {
      const m = new THREE.Mesh(keep(g), chalk);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.015, z);
      scene.add(m);
    };
  for (const s of [-1, 1]) {
    flat(new THREE.PlaneGeometry(LX * 2, 0.1), 0, s * LZ);
    flat(new THREE.PlaneGeometry(0.1, LZ * 2), s * LX, 0);
    flat(new THREE.RingGeometry(6, 6.1, 40, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), s * LX, 0);
  }
  flat(new THREE.PlaneGeometry(0.1, LZ * 2), 0, 0);
  flat(new THREE.RingGeometry(3, 3.1, 48), 0, 0);
  // ── painted boards the ball bounces off
  const wood = paint(keep, 1024, 64, (g, w, h) => {
    ["#e4583e", "#f6c343", "#2a9d8f", "#fbf3df"].forEach((col, i) => {
      g.fillStyle = col;
      g.fillRect((i * w) / 4, 0, w / 4, h);
    });
    g.font = "italic 900 40px 'Saira Condensed', sans-serif";
    g.textAlign = "center";
    ["TRANSFER WINDOW", "DEADLINE DAY", "SIGN HIM UP", "LAST MINUTE"].forEach((s, i) => {
      g.fillStyle = i === 3 ? "#23304a" : "#fffaf0";
      g.fillText(s, (i + 0.5) * (w / 4), 46);
    });
    g.fillStyle = "rgba(40,20,10,.28)";
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h);
    g.fillRect(0, h - 5, w, 5);
  });
  wood.wrapS = THREE.RepeatWrapping;
  const wall = (x: number, z: number, len: number, turn: number) => {
    const t = keep(wood.clone());
    t.repeat.x = len / 14;
    const m = new THREE.Mesh(keep(new THREE.BoxGeometry(len, 0.75, 0.12)), toon("#ffffff", t));
    m.position.set(x, 0.37, z);
    m.rotation.y = turn;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  };
  wall(0, -LZ - 0.1, LX * 2, 0);
  for (const s of [-1, 1])
    for (const k of [-1, 1]) wall(s * (LX + 0.1), (k * (LZ + GOAL)) / 2, LZ - GOAL - 0.3, (-s * Math.PI) / 2);
  // ── trees: a trunk and a heap of leafy balls with sunlit tops
  const puff = new THREE.IcosahedronGeometry(1, 3),
    pp = puff.getAttribute("position");
  for (let i = 0; i < pp.count; i++) {
    const v = V().fromBufferAttribute(pp, i),
      k = 1 + 0.13 * Math.sin(v.x * 9 + v.y * 7) * Math.sin(v.z * 8 + v.y * 5);
    pp.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  puff.computeVertexNormals();
  keep(puff);
  const crown = mergeGeometries(
    [
      [0, 4.6, 0, 2.1],
      [1.7, 4, 0.5, 1.5],
      [-1.7, 4.1, 0.2, 1.6],
      [0.4, 5.9, -0.2, 1.5],
      [-0.7, 3.8, 1.4, 1.3],
      [0.8, 4.4, -1.5, 1.5],
    ].map(([x, y, z, s]) =>
      puff
        .clone()
        .scale(s, s * 0.88, s)
        .translate(x, y, z),
    ),
  )!;
  keep(crown);
  const leaf = toon("#ffffff");
  leaf.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = `varying vec3 vL; uniform float uT;\n${s.vertexShader}`.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvL = position + instanceMatrix[3].xyz; transformed.x += sin(uT*1.1 + vL.x + vL.y*.7) * .05 * position.y * .4;",
    );
    s.fragmentShader = `varying vec3 vL;\n${SHADE}\n${s.fragmentShader}`.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      float lf = n2(vL.xy*4.6 + vL.z*3.) * .55 + n2(vL.zy*8. + vL.x*5.) * .45;
      diffuseColor.rgb *= lf > .6 ? vec3(1.32,1.24,.85) : lf < .4 ? vec3(.6,.72,.72) : vec3(1.);`,
    );
  };
  const spots: [number, number, number, string][] = [
    [-27, -17, 1.5, "#5f9a37"],
    [-18, -18.5, 1.15, "#6fa83c"],
    [-8.5, -19.5, 0.95, "#4f8a3a"],
    [6, -18.5, 1.2, "#69a03a"],
    [16.5, -18, 1.35, "#588f35"],
    [27, -17, 1.55, "#d58a34"],
    [-29, -4, 1.35, "#69a03a"],
    [-30, 8, 1.5, "#5f9a37"],
    [29.5, -7.5, 1.3, "#5a9437"],
    [31, 5, 1.5, "#74a93e"],
    [28.5, 14, 1.2, "#588f35"],
    [-27, 17, 1.2, "#6fa83c"],
    [38, -14, 1.6, "#4f8a3a"],
    [40, 11, 1.7, "#5f9a37"],
  ];
  const crowns = keep(new THREE.InstancedMesh(crown, leaf, spots.length)),
    trunks = keep(
      new THREE.InstancedMesh(
        keep(new THREE.CylinderGeometry(0.22, 0.42, 4.4, 7).translate(0, 2, 0)),
        toon("#7a4b2e"),
        spots.length,
      ),
    );
  spots.forEach(([x, z, s, col], i) => {
    o.position.set(x, 0, z);
    o.rotation.set(0, r() * 6, 0);
    o.scale.set(s, s * (0.95 + r() * 0.2), s);
    o.updateMatrix();
    crowns.setMatrixAt(i, o.matrix);
    trunks.setMatrixAt(i, o.matrix);
    crowns.setColorAt(i, c.set(col));
  });
  crowns.castShadow = trunks.castShadow = true;
  crowns.frustumCulled = trunks.frustumCulled = false;
  scene.add(crowns, trunks);
  // ── hedge, pavement and a row of old townhouses with shops
  const slab = (x: number, z: number, w: number, d: number, col: string, y = 0.02) => {
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d)), keep(new THREE.MeshLambertMaterial({ color: col })));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
  };
  slab(0, -24, 150, 5, "#e3c79a");
  slab(0, -29, 150, 6, "#b9a48c");
  slab(47, 0, 8, 90, "#e3c79a", 0.025);
  const front = (body: string, shop: boolean, k: number) =>
    paint(keep, 512, 512, (g) => {
      const q = mulberry32(k);
      g.fillStyle = body;
      g.fillRect(0, 0, 512, 512);
      g.globalAlpha = 0.12;
      for (let i = 0; i < 500; i++) {
        g.fillStyle = q() < 0.5 ? "#fff3d6" : "#7a3b20";
        g.fillRect(q() * 512, q() * 512, 8 + q() * 40, 3 + q() * 8);
      }
      g.globalAlpha = 1;
      const shut = ["#2d6a5f", "#39597d", "#8a3d2e", "#4c6b35"][k % 4];
      for (let y = 0; y < (shop ? 2 : 3); y++)
        for (let x = 0; x < 3; x++) {
          const X = 66 + x * 150,
            Y = 46 + y * 150;
          g.fillStyle = "#fff4db";
          g.fillRect(X - 6, Y - 6, 92, 112);
          g.fillStyle = "#35506b";
          g.fillRect(X, Y, 80, 100);
          g.fillStyle = q() < 0.4 ? "#ffd98a" : "#7fb0cf";
          g.beginPath();
          g.moveTo(X, Y + 60);
          g.lineTo(X + 80, Y + 12);
          g.lineTo(X + 80, Y + 52);
          g.lineTo(X, Y + 100);
          g.fill();
          g.fillStyle = "#fff4db";
          g.fillRect(X + 37, Y, 6, 100);
          g.fillRect(X, Y + 46, 80, 6);
          g.fillStyle = shut;
          g.fillRect(X - 34, Y - 2, 26, 104);
          g.fillRect(X + 88, Y - 2, 26, 104);
          g.fillStyle = "rgba(0,0,0,.2)";
          for (let l = 0; l < 9; l++) {
            g.fillRect(X - 31, Y + 4 + l * 11, 20, 3);
            g.fillRect(X + 91, Y + 4 + l * 11, 20, 3);
          }
          if (q() < 0.6) {
            g.fillStyle = "#6b4427";
            g.fillRect(X - 4, Y + 106, 88, 12);
            for (let f = 0; f < 9; f++) {
              g.fillStyle = ["#e4583e", "#f6c343", "#ff8fa3", "#5d9a3c"][f % 4];
              g.beginPath();
              g.arc(X + 4 + f * 9, Y + 103, 8, 0, 7);
              g.fill();
            }
          }
        }
      if (shop) {
        g.fillStyle = "#4a2d20";
        g.fillRect(24, 350, 464, 162);
        g.fillStyle = "#ffcf7a";
        g.fillRect(40, 376, 170, 136);
        g.fillRect(302, 376, 170, 136);
        g.fillStyle = "#7a4a2c";
        g.fillRect(222, 366, 68, 146);
        g.fillStyle = "#b85c34";
        for (let i = 0; i < 12; i++) g.fillRect(48 + (i % 6) * 26 + (i > 5 ? 262 : 0), 452 - q() * 24, 18, 60);
      } else {
        g.fillStyle = "#5b3826";
        g.fillRect(222, 440, 68, 72);
      }
    });
  const roofs = ["#d9622f", "#c9502c", "#e07a3a"],
    walls = ["#f1c27a", "#e8a15f", "#f3dcae", "#d98a5c", "#efcf9b", "#e6b48a"];
  const house = (x: number, z: number, w: number, h: number, turn: number, k: number) => {
    const g = new THREE.Group(),
      shop = k % 2 === 0,
      body = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, 6)), toon("#ffffff", front(walls[k % 6], shop, k + 3))),
      roof = new THREE.Mesh(keep(new THREE.ConeGeometry(0.76, 1, 4, 1).rotateY(Math.PI / 4)), toon(roofs[k % 3])),
      eave = new THREE.Mesh(keep(new THREE.BoxGeometry(w + 0.9, 0.28, 6.9)), toon("#fff1d2")),
      pot = new THREE.Mesh(keep(new THREE.BoxGeometry(0.7, 1.8, 0.7)), toon("#c46a44"));
    body.position.y = h / 2;
    eave.position.y = h;
    roof.scale.set(w + 1.2, h * 0.32, 7.6);
    roof.position.y = h + h * 0.16;
    pot.position.set(w * 0.28, h + h * 0.24, 0.4);
    g.add(body, eave, roof, pot);
    if (shop) {
      const stripes = paint(keep, 256, 32, (q) => {
          for (let i = 0; i < 16; i++) {
            q.fillStyle = i % 2 ? "#fff6e3" : ["#d8412f", "#2a8f83", "#e0962c"][k % 3];
            q.fillRect(i * 16, 0, 16, 32);
          }
        }),
        a = new THREE.Mesh(keep(new THREE.BoxGeometry(w * 0.94, 0.12, 2)), toon("#ffffff", stripes));
      a.position.set(0, h * 0.345, 3.8);
      a.rotation.x = 0.42;
      a.castShadow = true;
      g.add(a);
    }
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    scene.add(g);
  };
  let x = -58;
  for (let k = 0; k < 13; k++) {
    const w = 7 + r() * 2.6,
      h = 5.2 + r() * 2.4;
    if (k !== 5) house(x + w / 2, -35 + r() * 1.6, w, h, 0, k); // a gap: the street runs away uphill
    x += w + 0.4;
  }
  for (let k = 0; k < 6; k++) house(55, -24 + k * 10, 8.6, 5.4 + r() * 2.4, -Math.PI / 2, k + 20);
  const hill = new THREE.Mesh(
    keep(new THREE.SphereGeometry(60, 32, 12).scale(1.6, 0.36, 0.6)),
    keep(new THREE.MeshBasicMaterial({ color: "#8fb7a2" })),
  );
  hill.position.set(-20, -7, -92);
  const hill2 = new THREE.Mesh(hill.geometry, keep(new THREE.MeshBasicMaterial({ color: "#a8c9bd" })));
  hill2.position.set(52, -4, -100);
  scene.add(hill, hill2);
  const bush = keep(new THREE.InstancedMesh(puff, leaf, 70));
  for (let i = 0; i < 70; i++) {
    const end = i >= 44;
    o.position.set(
      end ? (i % 2 ? 25.5 : -25.5) + r() : -34 + i * 1.6,
      0.35,
      end ? -14 + (i - 44) * 1.1 : -21 + r() * 0.6,
    );
    o.scale.set(0.9 + r() * 0.5, 0.7 + r() * 0.4, 0.8);
    o.rotation.set(0, r() * 6, 0);
    o.updateMatrix();
    bush.setMatrixAt(i, o.matrix);
    bush.setColorAt(i, c.set(["#4f8a3a", "#5f9a37", "#6fa83c"][i % 3]));
  }
  bush.castShadow = true;
  bush.frustumCulled = false;
  scene.add(bush);
  // ── bunting from tree to tree
  const flag = keep(new THREE.BufferGeometry());
  flag.setAttribute("position", new THREE.Float32BufferAttribute([-0.24, 0, 0, 0.24, 0, 0, 0, -0.52, 0], 3));
  const flags = keep(new THREE.InstancedMesh(flag, keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), 96));
  for (let i = 0; i < 96; i++) {
    const k = i / 95,
      sag = Math.abs(Math.sin(k * Math.PI * 4));
    o.position.set(-27 + k * 54, 5.6 - sag * 1.3, -15.6);
    o.rotation.set(0, 0, Math.cos(k * Math.PI * 4) * 0.12);
    o.scale.setScalar(1);
    o.updateMatrix();
    flags.setMatrixAt(i, o.matrix);
    flags.setColorAt(i, c.set(["#e4583e", "#f6c343", "#2a9d8f", "#fff6e3", "#3f79b5"][i % 5]));
  }
  flags.frustumCulled = false;
  scene.add(flags);
  // ── neighbours watching over the boards
  const fans = 46,
    torso = keep(new THREE.CapsuleGeometry(0.24, 0.5, 3, 8)),
    seed = new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: fans }, () => r()),
      1,
    ),
    joy = { value: 0 },
    hop = (m: THREE.MeshToonMaterial) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uT = time;
        s.uniforms.uJ = joy;
        s.vertexShader = `attribute float aS; uniform float uT,uJ;\n${s.vertexShader}`.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\ntransformed.y += sin(uT*2.+aS*40.)*.02 + uJ*abs(sin(uT*(7.+aS*3.)+aS*30.))*.5;",
        );
      };
      return m;
    },
    bodies = keep(new THREE.InstancedMesh(torso, hop(toon("#ffffff")), fans)),
    heads = keep(new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.21, 12, 9)), hop(toon("#ffffff")), fans)),
    hairs = keep(
      new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.228, 12, 7, 0, 7, 0, 1.5)), hop(toon("#ffffff")), fans),
    );
  for (const g of [torso, heads.geometry, hairs.geometry]) g.setAttribute("aS", seed);
  for (let i = 0; i < fans; i++) {
    const end = i >= 34,
      px = end ? (i % 2 ? 1 : -1) * (LX + 1.6 + r()) : -LX + (i / 34) * LX * 2 + r() * 0.7,
      pz = end ? (i % 4 < 2 ? 1 : -1) * (5 + r() * 6) : -LZ - 1.2 - r() * 1.4,
      s = 0.8 + r() * 0.35;
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(s);
    [
      [bodies, 0.75, ["#e4583e", "#f6c343", "#2a9d8f", "#fff1d6", "#3f79b5", "#b35a8a"]],
      [heads, 1.42, ["#f0c39c", "#c68a63", "#8d5a3c", "#e3a97f"]],
      [hairs, 1.46, ["#2a1c17", "#6b3f22", "#d9a441", "#171219"]],
    ].forEach(([m, y, cols]) => {
      o.position.set(px, (y as number) * s, pz - (m === hairs ? 0.03 : 0));
      o.updateMatrix();
      (m as THREE.InstancedMesh).setMatrixAt(i, o.matrix);
      (m as THREE.InstancedMesh).setColorAt(i, c.set((cols as string[])[Math.floor(r() * (cols as string[]).length)]));
    });
  }
  for (const m of [bodies, heads, hairs]) {
    m.frustumCulled = false;
    m.castShadow = true;
    scene.add(m);
  }
  return (dt: number, happy: boolean) => {
    time.value += dt;
    joy.value += ((happy ? 1 : 0) - joy.value) * Math.min(1, dt * 6);
  };
}

/** A goal at one end, its net a sheet of strings that bulges. */
function goal(scene: THREE.Scene, keep: Keep, s: 1 | -1) {
  const g = new THREE.Group(),
    white = keep(new THREE.MeshToonMaterial({ color: "#fffdf5", gradientMap: ramp(keep) })),
    bar = (len: number, x: number, y: number, flat: boolean) => {
      const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.075, 0.075, len, 10)), white);
      m.position.set(x, y, 0);
      if (flat) m.rotation.z = Math.PI / 2;
      m.castShadow = true;
      g.add(m);
    };
  bar(BAR + 0.1, -GOAL - 0.07, BAR / 2, false);
  bar(BAR + 0.1, GOAL + 0.07, BAR / 2, false);
  bar(GOAL * 2 + 0.3, 0, BAR + 0.07, true);
  const pts: number[] = [],
    gap = 0.2,
    deep = 1.7,
    sheet = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => {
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
  sheet(V(-GOAL, BAR, 0), V(GOAL * 2), V(0, -0.1, -0.8));
  sheet(V(-GOAL, BAR - 0.1, -0.8), V(GOAL * 2), V(0, -BAR + 0.1, 0.8 - deep));
  for (const k of [-1, 1]) sheet(V(k * GOAL, 0, 0), V(0, 0, -deep), V(0, BAR - 0.05, 0));
  for (let i = 0; i < pts.length; i += 3)
    pts[i + 2] = Math.max(pts[i + 2], -0.8 + (0.8 - deep) * (1 - Math.min(1, Math.max(0, pts[i + 1] / (BAR - 0.1)))));
  const geo = keep(new THREE.BufferGeometry()),
    attr = new THREE.Float32BufferAttribute(pts, 3);
  geo.setAttribute("position", attr);
  g.add(
    new THREE.LineSegments(
      geo,
      keep(new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.62 })),
    ),
  );
  g.position.x = s * LX;
  g.rotation.y = (-s * Math.PI) / 2;
  scene.add(g);
  let was = 0;
  return (y: number, z: number, amount: number) => {
    if (!amount && !was) return;
    was = amount;
    const lx = z * s;
    for (let i = 0; i < pts.length; i += 3) {
      const d = (pts[i] - lx) ** 2 + (pts[i + 1] - y) ** 2 + ((pts[i + 2] + 1.2) * 0.5) ** 2;
      attr.setXYZ(i / 3, pts[i], pts[i + 1], pts[i + 2] - amount * Math.exp(-d * 1.3));
    }
    attr.needsUpdate = true;
  };
}

/** Arms, legs and lean for whatever a man is doing. */
function gait(m: Man, time: number): Pose {
  const v = Math.hypot(m.vx, m.vz),
    a = Math.min(1, v / 5.5),
    p = m.run * 2.35,
    leg = (q: number) => {
      const swing = Math.sin(q) * (0.25 + a * 0.85) * Math.min(1, a * 3),
        bend = Math.max(0, Math.cos(q)) * a * 1.5 + 0.12;
      return [swing, bend];
    },
    [r, rb] = leg(p),
    [l, lb] = leg(p + Math.PI),
    idle = Math.sin(time * 2.4 + m.role) * 0.04 * (1 - a);
  return {
    spine: V(0, 1, 0.1 + a * 0.26 + idle),
    thighR: V(-0.1, -1, r + 0.08),
    shinR: V(-0.02, -1, r - rb),
    thighL: V(0.1, -1, l + 0.08),
    shinL: V(0.02, -1, l - lb),
    armR: V(-0.42, -0.9, l * 0.85),
    foreR: V(0.05, -0.75 + a * 0.75, 0.35 + a * 0.6 + l * 0.3),
    armL: V(0.42, -0.9, r * 0.85),
    foreL: V(-0.05, -0.75 + a * 0.75, 0.35 + a * 0.6 + r * 0.3),
  };
}

export async function makeKick(el: HTMLElement, teams: [Card[], Card[]], calm: boolean) {
  const phone = !matchMedia("(pointer: fine)").matches;
  let tall = false,
    onFrame: (dt: number) => Kick | undefined = () => undefined,
    time = 0,
    shake = 0,
    cut = true;
  const st = makeStage(
      el,
      (x) => {
        tall = x;
        cut = true;
      },
      (dt) => {
        draw(dt);
        return true;
      },
      false,
    ),
    { scene, cam, keep, renderer } = st;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene.background = new THREE.Color("#a9d8f0");
  scene.fog = new THREE.Fog("#cfe6e4", 45, 135);
  scene.add(new THREE.HemisphereLight("#dff1ff", "#a7b56a", 1.75));
  const sun = new THREE.DirectionalLight("#fff0cf", 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  keep(sun.shadow);
  const clouds = sky(scene, keep),
    cheer = park(scene, keep, phone),
    nets = [goal(scene, keep, 1), goal(scene, keep, -1)];

  // the ball: big enough to follow
  const ball = new THREE.Mesh(
    keep(new THREE.IcosahedronGeometry(BALL * 1.35, 3)),
    keep(
      new THREE.MeshToonMaterial({
        gradientMap: ramp(keep),
        map: paint(keep, 256, 128, (g) => {
          g.fillStyle = "#fffdf6";
          g.fillRect(0, 0, 256, 128);
          g.fillStyle = "#1c1a2b";
          for (let i = 0; i < 10; i++) {
            g.beginPath();
            g.arc((i % 5) * 51 + (i > 4 ? 38 : 12), i > 4 ? 86 : 42, 12, 0, 7);
            g.fill();
          }
          g.fillRect(0, 0, 256, 10);
          g.fillRect(0, 118, 256, 10);
        }),
      }),
    ),
  );
  ball.castShadow = true;
  const trail = Array.from({ length: 9 }, (_, i) => {
    const m = new THREE.Mesh(
      ball.geometry,
      keep(
        new THREE.MeshBasicMaterial({
          color: "#fff6d8",
          transparent: true,
          opacity: 0.32 * (1 - i / 9),
          depthWrite: false,
        }),
      ),
    );
    scene.add(m);
    return m;
  });
  scene.add(ball);
  const mark = (color: string) => {
    const g = new THREE.Group(),
      ringM = new THREE.Mesh(
        keep(new THREE.RingGeometry(0.52, 0.66, 36)),
        keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false })),
      ),
      tip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.2, 0.32, 4)), keep(new THREE.MeshBasicMaterial({ color })));
    ringM.rotation.x = -Math.PI / 2;
    ringM.position.y = 0.03;
    tip.rotation.x = Math.PI;
    tip.position.y = 2.62;
    g.add(ringM, tip);
    scene.add(g);
    return { g, tip };
  };
  const you = mark("#ffd23f");

  let men: Footballer[];
  try {
    const [make, faces] = await Promise.all([loadBodies(keep), Promise.all(teams.flat().map(looks))]);
    men = teams.flatMap((t, side) =>
      t.map((card, role) => {
        const gk = !role,
          f = make({
            shirt: gk ? (side ? "#8a4fc0" : "#f0a92b") : side ? "#e2523a" : "#1f9e8c",
            shorts: gk ? "#2b3047" : side ? "#33405f" : "#fff3dc",
            socks: side ? "#fff3dc" : "#1f9e8c",
            boots: "#fffdf6",
            gloves: gk ? "#fff6df" : undefined,
            ...faces[side * 4 + role],
          });
        f.name(card.short, String([1, 4, 8, 9][role]), side || gk ? "#fff8e6" : "#fff8e6");
        scene.add(f.root);
        return f;
      }),
    );
  } catch (e) {
    st.stop();
    throw e;
  }

  const UP = V();
  function body(f: Footballer, m: Man, k: Kick) {
    const dir = m.dir,
      yaw = Math.atan2(Math.cos(dir), Math.sin(dir)),
      s = m.side ? -1 : 1;
    f.root.rotation.set(0, yaw, 0);
    f.root.position.set(m.x, 1, m.z);
    let p = gait(m, time);
    const dz = m.hz - m.z,
      far = m.dive ? Math.min(1, Math.max(0, (Math.hypot(dz, Math.max(0, m.hy - 1.3)) - 0.3) / 0.8)) : 0;
    if (!m.role && m.dive) {
      // a keeper at full stretch: the hands are where the rules put them, the body follows
      const lean = Math.atan2(dz, Math.max(0.15, m.hy + 0.2)) * far;
      f.root.rotation.set(0, (s * Math.PI) / 2, lean * s);
      UP.set(0, Math.cos(lean), Math.sin(lean));
      const hand = V(m.x + s * 0.12, m.hy, m.hz),
        pelvis = V(m.x, 0.9, m.z).lerp(hand.clone().addScaledVector(UP, -1.24), far);
      pelvis.y = Math.max(0.26, pelvis.y);
      f.root.position.copy(pelvis);
      p = {
        ...p,
        thighL: V(0.2, -1, dz * s < 0 ? 0.5 : -0.1),
        shinL: V(0.05, -0.8, -0.5),
        thighR: V(-0.2, -1, dz * s > 0 ? 0.5 : -0.1),
        shinR: V(-0.05, -0.8, -0.5),
      };
      f.pose(p, hand);
      return;
    }
    if (m.slide > 0) {
      f.root.rotation.x = -1.05;
      f.root.position.y = 0.36;
      f.pose({
        spine: V(0, 1, 0.35),
        thighR: V(-0.08, -1, 0.25),
        shinR: V(0, -1, 0.1),
        thighL: V(0.25, -0.7, 0.75),
        shinL: V(0, -0.9, -0.6),
        armL: V(0.9, -0.3, -0.5),
        foreL: V(0.6, -0.5, -0.4),
        armR: V(-0.9, 0.2, 0.1),
        foreR: V(-0.6, 0.4, 0.2),
      });
      return;
    }
    if (m.kick > 0) {
      const a = -0.75 + ease(1 - m.kick / 0.3) * 2;
      p = {
        ...p,
        spine: V(0, 1, 0.05),
        thighR: V(-0.08, -1, a * 0.95),
        shinR: V(0, -1, a * 0.75),
        thighL: V(0.1, -1, 0.05),
        shinL: V(0.02, -1, -0.2),
        armL: V(0.8, -0.4, 0.5),
        armR: V(-0.8, -0.4, -0.5),
      };
    } else if (m.stun > 0.05) {
      const w = Math.min(1, m.stun * 2);
      p = {
        ...p,
        spine: V(Math.sin(time * 14) * 0.2 * w, 1, 0.75 * w),
        armL: V(1, 0.1, 0.4),
        foreL: V(0.8, 0.3, 0.4),
        armR: V(-1, -0.1, 0.4),
        foreR: V(-0.8, 0.2, 0.4),
      };
    } else if (!m.role && k.owner !== k.men.indexOf(m)) {
      p = {
        ...p,
        spine: V(0, 1, 0.34),
        armL: V(0.65, -0.6, 0.35),
        foreL: V(0.3, 0.2, 0.9),
        armR: V(-0.65, -0.6, 0.35),
        foreR: V(-0.3, 0.2, 0.9),
      };
      p.thighL!.x += 0.22;
      p.thighR!.x -= 0.22;
    }
    const won = k.phase === "goal" && k.men[k.scorer]?.side === m.side,
      over = k.phase === "over" && k.score[m.side] > k.score[m.side ? 0 : 1];
    if (won || over) {
      const w = Math.sin(time * 9 + m.role) * 0.25;
      p = {
        ...p,
        spine: V(0, 1, -0.08),
        armL: V(0.55, 0.9 + w, 0.1),
        foreL: V(0.2, 1, 0.1),
        armR: V(-0.55, 0.9 - w, 0.1),
        foreR: V(-0.2, 1, 0.1),
      };
    }
    // the keeper hugs a ball he has caught
    f.pose(
      p,
      !m.role && k.owner === k.men.indexOf(m)
        ? V(m.x + Math.cos(dir) * 0.32, 1.05, m.z + Math.sin(dir) * 0.32)
        : undefined,
    );
    f.root.position.y -= f.feet();
    if (won || over) f.root.position.y += Math.abs(Math.sin(time * 7 + m.role * 1.7)) * 0.32;
  }

  const eye = V(),
    look = V(),
    lookNow = V(),
    past: THREE.Vector3[] = [];
  let hit = 9,
    hitAt = [0, 0, 1];
  function draw(dt: number) {
    time += dt;
    const k = onFrame(dt);
    clouds(dt);
    if (!k) {
      cheer(dt, false);
      return;
    }
    const b = k.ball,
      party = k.phase === "goal" || k.phase === "over";
    cheer(dt, party);
    k.men.forEach((m, i) => body(men[i], m, k));
    if (k.beats.includes("goal")) {
      hit = 0;
      hitAt = [b.y, b.z, b.x > 0 ? 0 : 1];
      shake = 1;
    }
    if (k.beats.includes("post") || k.beats.includes("tackle")) shake = Math.max(shake, 0.45);
    hit += dt;
    nets[hitAt[2]](hitAt[0], hitAt[1], hit < 1.4 ? 0.6 * Math.exp(-hit * 3) * Math.cos(hit * 9) : 0);
    ball.position.set(b.x, b.y * 1.0 + BALL * 0.35, b.z);
    ball.rotation.z -= b.vx * dt * 5;
    ball.rotation.x += b.vz * dt * 5;
    past.unshift(ball.position.clone());
    past.length = Math.min(past.length, trail.length * 2);
    const quick = Math.hypot(b.vx, b.vz) > 13 && k.owner < 0;
    trail.forEach((m, i) => {
      m.visible = quick && !!past[i * 2 + 1];
      if (m.visible) m.position.copy(past[i * 2 + 1]);
      m.scale.setScalar(1 - i / 11);
    });
    const a = k.men[k.active[0]];
    you.g.visible = k.phase === "play" || k.phase === "ready";
    you.g.position.set(a.x, 0, a.z);
    you.tip.position.y = 2.62 + Math.sin(time * 6) * 0.08;
    // the camera: from the touchline on a wide screen, from behind your goal on a tall one
    const star = party && k.men[k.scorer],
      fx = star ? star.x : b.x,
      fz = star ? star.z : b.z;
    if (tall) {
      eye.set(Math.max(-LX - 3, Math.min(LX - 14, fx - (star ? 8 : 12.5))), star ? 6 : 10.5, fz * 0.82);
      look.set(fx - 1.2, 0.6, fz * 0.88);
    } else {
      const cx = Math.max(-LX + 9, Math.min(LX - 9, fx * 0.95));
      eye.set(cx, star ? 4.2 : 6.6, star ? fz + 9.5 : 17.5 + fz * 0.25);
      look.set(cx + (star ? 0 : (fx - cx) * 0.3), star ? 1.4 : 0.9, star ? fz : -2.5 + fz * 0.45);
    }
    if (cut) {
      cam.position.copy(eye);
      lookNow.copy(look);
      cut = false;
    }
    const f = 1 - Math.exp(-dt * 4.2);
    cam.position.lerp(eye, f);
    lookNow.lerp(look, f);
    cam.fov = tall ? 58 : 38;
    cam.updateProjectionMatrix();
    cam.lookAt(lookNow);
    shake = Math.max(0, shake - dt * 2.6);
    if (shake && !calm) {
      cam.rotation.x += Math.sin(time * 71) * shake * shake * 0.02;
      cam.rotation.y += Math.sin(time * 83) * shake * shake * 0.02;
    }
    sun.target.position.set(Math.round(fx), 0, -1);
    sun.position.set(Math.round(fx) + 11, 20, 9);
  }
  st.start();
  return {
    stop: st.stop,
    /** Called before every picture with the seconds since the last; returns the match to draw. */
    run(f: (dt: number) => Kick | undefined) {
      onFrame = f;
    },
    /** A stick pushed on the screen, as a direction on the pitch. */
    turn: (x: number, y: number) => (tall ? { x: -y, z: x } : { x, z: y }),
  };
}
export type Kick3D = Awaited<ReturnType<typeof makeKick>>;

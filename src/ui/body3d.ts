/* A footballer: one free rigged body, dressed by a small shader and posed by hand every frame (no canned clips),
   so a keeper really stretches to the spot the rules say he reached. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Keep } from "./scene3d";

export interface Kit {
  shirt: string;
  shorts: string;
  socks: string;
  boots: string;
  skin: string;
  hair: string;
  gloves?: string; // a keeper: long sleeves and gloves
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Split every triangle in four and round it off along the normals: the free body is low-poly. */
function smooth(src: THREE.BufferGeometry) {
  const g = src.toNonIndexed(),
    get = (n: string) => g.getAttribute(n),
    [P, N, J, W] = ["position", "normal", "skinIndex", "skinWeight"].map(get);
  type Vert = { p: THREE.Vector3; n: THREE.Vector3; w: Map<number, number> };
  const read = (i: number): Vert => {
    const w = new Map<number, number>();
    for (let k = 0; k < 4; k++) w.set(J.getComponent(i, k), (w.get(J.getComponent(i, k)) ?? 0) + W.getComponent(i, k));
    return { p: V().fromBufferAttribute(P, i), n: V().fromBufferAttribute(N, i), w };
  };
  const mid = (a: Vert, b: Vert): Vert => {
    const p = a.p.clone().lerp(b.p, 0.5),
      pull = (v: Vert) => v.n.clone().multiplyScalar(v.p.clone().sub(p).dot(v.n)),
      w = new Map<number, number>();
    p.add(pull(a).add(pull(b)).multiplyScalar(0.3));
    for (const v of [a, b]) for (const [k, x] of v.w) w.set(k, (w.get(k) ?? 0) + x / 2);
    return { p, n: a.n.clone().add(b.n).normalize(), w };
  };
  const out: Vert[] = [];
  for (let i = 0; i < P.count; i += 3) {
    const [a, b, c] = [read(i), read(i + 1), read(i + 2)],
      [ab, bc, ca] = [mid(a, b), mid(b, c), mid(c, a)];
    out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const o = new THREE.BufferGeometry(),
    pos: number[] = [],
    nor: number[] = [],
    ji: number[] = [],
    jw: number[] = [],
    rest: number[] = [];
  for (const v of out) {
    const top = [...v.w].sort((x, y) => y[1] - x[1]).slice(0, 4),
      sum = top.reduce((s, x) => s + x[1], 0) || 1;
    rest.push(...v.p);
    // loose cloth: the shirt and shorts stand off the body, widest at the hem
    const { x, y, z } = v.p,
      side = Math.abs(z),
      arm = side > 0.2 && y > 0.05 && y < 0.62,
      off = arm
        ? 0.012
        : y > -0.36 && y < 0.02
          ? 0.02 + (0.02 - y) * 0.09
          : y > -0.02 && y < 0.6
            ? 0.024 + Math.max(0, 0.3 - y) * 0.1
            : 0;
    pos.push(x + v.n.x * off, y + v.n.y * off * 0.3, z + v.n.z * off);
    nor.push(...v.n);
    for (let k = 0; k < 4; k++) {
      ji.push(top[k]?.[0] ?? 0);
      jw.push((top[k]?.[1] ?? 0) / sum);
    }
  }
  o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  o.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  o.setAttribute("aRest", new THREE.Float32BufferAttribute(rest, 3));
  o.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(ji, 4));
  o.setAttribute("skinWeight", new THREE.Float32BufferAttribute(jw, 4));
  return o;
}

/** Three flat tones instead of smooth shading: the drawn look. */
export function ramp(keep: Keep) {
  const steps = keep(new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat));
  steps.minFilter = steps.magFilter = THREE.NearestFilter;
  steps.needsUpdate = true;
  return steps;
}
/** Name and number for the back of the shirt. */
function print(t: THREE.CanvasTexture, name: string, no: string, ink: string) {
  const c = t.image as HTMLCanvasElement,
    g = c.getContext("2d")!;
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = ink;
  g.textAlign = "center";
  let px = 44;
  do g.font = `800 ${px--}px Archivo, sans-serif`;
  while (g.measureText(name.toUpperCase()).width > 236);
  g.fillText(name.toUpperCase(), 128, 52);
  g.font = "900 176px Archivo, sans-serif";
  g.fillText(no, 128, 212);
  t.needsUpdate = true;
}

function cloth(keep: Keep, kit: Kit, back: THREE.Texture) {
  const m = keep(new THREE.MeshToonMaterial({ gradientMap: ramp(keep) })),
    col = (c: string) => ({ value: new THREE.Color(c) });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uShirt: col(kit.shirt),
      uShorts: col(kit.shorts),
      uSocks: col(kit.socks),
      uBoots: col(kit.boots),
      uGloves: col(kit.gloves ?? kit.skin),
      uSkin: col(kit.skin),
      uHair: col(kit.hair),
      uKeeper: { value: kit.gloves ? 1 : 0 },
      uBack: { value: back },
    });
    s.vertexShader = `attribute vec3 aRest; varying vec3 vR; varying float vBack;\n${s.vertexShader}`.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvR = aRest; vBack = -normal.x;",
    );
    s.fragmentShader =
      `varying vec3 vR; varying float vBack; uniform vec3 uShirt,uShorts,uSocks,uBoots,uGloves,uSkin,uHair; uniform float uKeeper; uniform sampler2D uBack;\n${s.fragmentShader}`.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 skin = uSkin, hair = uHair, k = skin;
        float side = abs(vR.z), y = vR.y, along = dot(vec2(side,y) - vec2(.2,.58), vec2(.555,-.832)); // down the arm
        bool arm = (side > .2 && y > .02 || side > .33) && y < .66;
        if (arm) {
          if (along > .53) { k = uKeeper > .5 ? uGloves : skin; }
          else if (along < (uKeeper > .5 ? .53 : .2)) { k = uShirt; if (along > (uKeeper > .5 ? .505 : .182)) k = uShorts; }
        } else if (y > .665 + .03 * smoothstep(-.02, .1, vR.x)) {
          if (y > .87 - .1 * smoothstep(.06, -.08, vR.x) - .06 * smoothstep(.05,-.05,vR.x)) { k = hair * (1. + .9 * sin(vR.z * 210.) * sin(vR.x * 160. + y * 90.)); }
          if (vR.x > .05) {
            vec2 e = vec2(side - .036, y - .812);
            if (length(e / vec2(.021,.017)) < 1.) k = vec3(.98);
            if (length(e / vec2(.0105,.0145)) < 1.) k = vec3(.03);
            if (abs(e.x) < .023 && abs(e.y - .03 + e.x*e.x*9.) < .0055) k = hair * .6;
            if (abs(y - .737 - side*side*7.) < .0045 && side < .027) k = skin * .4;
          }
        } else if (y > -.03) {
          k = uShirt;
          if (y > .635) k = uShorts;
          vec2 uv = vec2(vR.z / .3 + .5, (y - .16) / .4);
          if (vBack > .1 && uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) { vec4 t = texture2D(uBack, uv); k = mix(k, t.rgb, t.a); }
        } else if (y > -.33) { k = uShorts; }
        else if (y > -.5) { }
        else if (y > -.9) { k = uSocks; if (y > -.54) k = uShirt; }
        else { k = uBoots; if (y < -.975) k = vec3(.7); }
        // soft folds so the cloth is not one flat colour
        float fold = sin(y * 46. + sin(vR.z * 31. + vR.x * 17.) * 2.2) * sin(vR.z * 38. + y * 13.);
        if (k == uShirt || k == uShorts) k *= 1. + fold * .09;
        diffuseColor.rgb = k;`,
      );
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
  private rest = new Map<THREE.Object3D, THREE.Quaternion>();
  private back: THREE.CanvasTexture;
  constructor(gltf: THREE.Object3D, geo: THREE.BufferGeometry, kit: Kit, keep: Keep) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    this.back = keep(new THREE.CanvasTexture(c));
    this.back.colorSpace = THREE.SRGBColorSpace;
    this.back.anisotropy = 4;
    const o = clone(gltf);
    o.rotation.y = -Math.PI / 2; // the model looks along +x
    o.position.y = 0.05; // pelvis at the origin
    this.root.add(o);
    this.root.rotation.order = "YXZ";
    const skins: THREE.SkinnedMesh[] = [],
      ink = keep(new THREE.MeshBasicMaterial({ color: "#1c1a2b", side: THREE.BackSide }));
    ink.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        "#include <begin_vertex>",
        "vec3 transformed = position + normal * .014;",
      );
    };
    const names = new Map(Object.entries(BONES).map(([k, v]) => [v.replace(/[._]/g, ""), k as B]));
    o.traverse((x) => {
      const m = x as THREE.SkinnedMesh,
        k = names.get(x.name.replace(/[._]/g, ""));
      if (k && !this.bones[k]) this.bones[k] = x;
      if ((x as THREE.Bone).isBone) this.rest.set(x, x.quaternion.clone());
      if (m.isSkinnedMesh) {
        m.geometry = geo;
        m.material = cloth(keep, kit, this.back);
        m.castShadow = true;
        m.frustumCulled = false;
        keep(m.skeleton);
        skins.push(m);
      }
    });
    // an ink line: the same body, a touch bigger, seen from the inside
    for (const m of skins) {
      const line = new THREE.SkinnedMesh(geo, ink);
      line.frustumCulled = false;
      m.parent!.add(line);
      line.bind(m.skeleton, m.bindMatrix);
    }
    this.bones.head.scale.setScalar(1.32);
    this.bones.handL.scale.setScalar(1.2);
    this.bones.handR.scale.setScalar(1.2);
    this.bones.footL.scale.setScalar(1.2);
    this.bones.footR.scale.setScalar(1.2);
  }
  name(name: string, no: string, ink: string) {
    print(this.back, name, no, ink);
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
    for (const [b, q] of this.rest) b.quaternion.copy(q);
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

export async function loadBodies(keep: Keep) {
  const { scene } = await new GLTFLoader().loadAsync("/art/player.glb");
  let geo: THREE.BufferGeometry | undefined;
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) geo ??= keep(smooth(m.geometry));
  });
  return (kit: Kit) => new Footballer(scene, geo!, kit, keep);
}

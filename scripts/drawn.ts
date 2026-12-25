/* Draws a comic portrait of every player who has a card without a cut-out: the match's own 3D man, chest up. Runs in the
   page scripts/drawn.mjs serves; nothing here ships with the game. */
import * as THREE from "three";
import { CLUBS } from "../src/data/clubs";
import { CATALOG, type Card } from "../src/engine/catalog";
import { slug } from "../src/engine/art";
import { hash } from "../src/engine/rng";
import { CUTS, Footballer, type Pose } from "../src/ui/body3d";
import { cutUrl, shirtOf } from "../src/ui/CardView";
import { looks } from "../src/ui/people3d";

// keep in step with DRAWN_FIT in CardView.tsx, but for the face: a tenth smaller than it says, because his skull is a big one
const [W, H, FACE_Y, FACE_H] = [528, 480, 0.36, 0.32];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Clubs whose shirt is really striped or hooped, in their two colours. */
const PRINTED: Record<string, number> = {
  ...Object.fromEntries(
    "Newcastle United,Juventus,Inter,Atlético Madrid,Barcelona,Sunderland,Athletic Club,Real Betis,Porto,Brighton,Brentford"
      .split(",")
      .map((c) => [c, CUTS.stripes]),
  ),
  ...Object.fromEntries("Celtic,Sporting CP".split(",").map((c) => [c, CUTS.hoops])),
};
/** Limbs in his own space: hands on hips, arms folded, fist up, shoulders loose. */
const STANCE: Pose[] = [
  {
    ...{ armL: V(0.85, -0.75, -0.25), foreL: V(-0.6, -0.75, 0.35) },
    ...{ armR: V(-0.85, -0.75, -0.25), foreR: V(0.6, -0.75, 0.35) },
  },
  {
    ...{ armL: V(0.22, -1, 0.42), foreL: V(-0.95, 0.12, 0.42) },
    ...{ armR: V(-0.22, -1, 0.5), foreR: V(0.95, 0.3, 0.55) },
  },
  {
    ...{ armL: V(0.5, -0.9, 0.35), foreL: V(0.2, 0.9, 0.5) },
    ...{ armR: V(-0.55, -0.9, -0.2), foreR: V(-0.1, -0.9, 0.3) },
  },
  {
    ...{ armL: V(0.5, -0.95, -0.15), foreL: V(0.1, -0.95, 0.3) },
    ...{ armR: V(-0.5, -0.95, -0.15), foreR: V(-0.1, -0.95, 0.3) },
  },
];

const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setSize(W * 2, H * 2);
R.setClearColor(0, 0);
const scene = new THREE.Scene(),
  key = new THREE.DirectionalLight("#fffaf0", 2.6),
  cam = new THREE.PerspectiveCamera(15, W / H, 0.1, 50),
  small = Object.assign(document.createElement("canvas"), { width: W, height: H }),
  pen = small.getContext("2d")!;
pen.imageSmoothingQuality = "high";
scene.add(new THREE.HemisphereLight("#dbe7ff", "#6f9a5a", 1.75), key);

async function draw(card: Card) {
  const seed = hash(`pose ${card.name}`),
    trash: { dispose(): void }[] = [],
    keep = <T extends { dispose(): void }>(x: T) => {
      trash.push(x);
      return x;
    },
    [shirt, ink] = shirtOf(card),
    gk = card.positions[0] === "GK",
    printed = PRINTED[card.club],
    look = await looks(card),
    side = seed & 1 ? 1 : -1,
    man = new Footballer(
      {
        ...{ shirt, shorts: ink, socks: shirt, boots: "#fffdf6", gloves: gk ? "#fff6df" : undefined },
        cut: gk ? CUTS.keeper : (printed ?? CUTS.yoke),
        print: gk || !printed ? undefined : card.club === "Barcelona" ? CLUBS.Barcelona.colors[1] : ink,
        ...look,
      },
      keep,
      2,
    );
  scene.add(man.root);
  man.root.rotation.y = side * (0.42 + ((seed >> 2) % 5) * 0.04);
  man.pose({ spine: V(0, 1, 0.06), ...STANCE[(seed >> 5) % 4] });
  // he looks back over the turned shoulder, chin up, head cocked
  const bone = (n: string) => man.root.getObjectByName(n)!;
  bone("spine004").rotation.set(-0.02, -side * 0.12, 0);
  bone("spine005").rotation.set(-0.05 - ((seed >> 8) % 4) * 0.025, -side * 0.1, side * (((seed >> 11) % 5) - 2) * 0.03);
  man.blink(false);
  man.root.updateWorldMatrix(true, true);
  const head = bone("spine005").localToWorld(V(0, 0.2, 0.02)),
    s = bone("spine005").getWorldScale(V()).x,
    tall = (0.385 * s) / FACE_H, // his face is 0.385 of a unit, brow to chin
    far = tall / 2 / Math.tan((cam.fov * Math.PI) / 360);
  key.position.set(-side * 5, 7, 7);
  cam.position.set(head.x, head.y - 0.06, head.z + far);
  cam.lookAt(head.x, head.y - 0.06, head.z);
  cam.setViewOffset(W, H, 0, H * (0.5 - FACE_Y) - (0.06 / tall) * H, W, H);
  R.render(scene, cam);
  pen.clearRect(0, 0, W, H);
  pen.drawImage(R.domElement, 0, 0, W, H);
  scene.remove(man.root);
  for (const t of trash) t.dispose();
  return new Promise<Blob>((ok) => small.toBlob((b) => ok(b!), "image/webp", 0.82));
}

const only = new URLSearchParams(location.search).get("who")?.split(","),
  men = new Map<string, Card>();
// his first card without a photo decides the shirt: that is his club today
for (const c of CATALOG.all) if (!cutUrl(c) && !men.has(slug(c.name))) men.set(slug(c.name), c);
if (!only) await fetch("/drawn-start", { method: "POST" });
let bytes = 0;
for (const [name, card] of men) {
  if (only && !only.includes(name)) continue;
  const body = await draw(card);
  bytes += body.size;
  await fetch(`/drawn-save/${name}`, { method: "POST", body });
  document.title = `${name} ${bytes}`;
}
document.title = `done ${only?.length ?? men.size} drawings, ${Math.round(bytes / 1024)} KB`;

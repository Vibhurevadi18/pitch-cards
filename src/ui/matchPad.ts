/* Thumbs, keys and a gamepad all press the same buttons; this turns them into one Stick for engine/kick.ts. */
import type { Kick, Stick } from "../engine/kick";

export type Btn = "shoot" | "pass" | "lob" | "burst" | "jump" | "star";
export type PadStick = Stick & { jump?: boolean };
/** seconds before a tap on Pass becomes a hold */
export const HOLD = 0.2;
/** What the buttons mean now. hands: your keeper has it; volley / coming: a ball on its way to you, high / low. */
export type Mode = "ball" | "hands" | "volley" | "coming" | "off";
export function modeOf(k: Kick): Mode {
  const a = k.active[0],
    b = k.ball,
    m = k.men[a];
  if (k.owner === a) return "ball";
  if (k.men[k.owner]?.side === 0) return "hands";
  if (k.owner < 0) {
    // the same test the engine uses to line up a first-time hit
    if ((b.y > 1 || b.vy > 3) && (k.to === a || Math.hypot(b.x - m.x, b.z - m.z) < 4)) return "volley";
    if (k.to === a) return "coming";
  }
  return "off";
}

export class Pad {
  /** the stick, as pushed on the screen */
  x = 0;
  y = 0;
  private down = new Set<Btn>();
  private queue: [Btn, boolean][] = [];
  /** Pass went down with the ball at (or on its way to) your feet, so letting go plays it */
  private mine = false;
  private heldFor = 0;
  /** Shoot went down too soon to mean anything: it starts to charge when the ball arrives */
  private early = false;
  private next?: "pass" | "through" | "lob";

  press(b: Btn) {
    if (this.down.has(b)) return;
    this.down.add(b);
    this.queue.push([b, true]);
  }
  release(b: Btn) {
    if (this.down.delete(b)) this.queue.push([b, false]);
  }
  /** Held right now (penalties need no more than that). */
  holds(b: Btn) {
    return this.down.has(b);
  }
  clear() {
    this.x = this.y = 0;
    for (const b of [...this.down]) this.release(b);
  }
  /** Once per engine step. */
  read(k: Kick, dt: number, turn: (x: number, y: number) => { x: number; z: number }): PadStick {
    const mode = modeOf(k),
      has = mode === "ball",
      due = mode === "coming" || mode === "volley",
      live = k.phase === "play",
      s: PadStick = { ...turn(this.x, this.y), sprint: Math.hypot(this.x, this.y) > 0.92, pass: false, shoot: false };
    this.heldFor += dt;
    for (const [b, on] of this.queue.splice(0)) {
      if (b === "pass") {
        if (on) {
          this.mine = has || due;
          this.heldFor = 0;
          if (!this.mine) s.pass = true;
        } else if (this.mine) this.next = this.heldFor < HOLD ? "pass" : "through";
      } else if (!on) continue;
      else if (b === "shoot") {
        this.early = !live || mode === "coming" || mode === "hands";
        s.shoot = true; // even a tap shorter than a frame counts
      } else if (b === "lob") {
        if (mode === "off") s.lob = true;
        else this.next = "lob";
      } else s[b] = true;
    }
    if (has && live) this.early = false;
    s.shoot = (s.shoot || this.down.has("shoot")) && !this.early;
    s.press = this.down.has("pass") && this.heldFor >= HOLD && (this.mine ? has : mode === "off");
    if (this.next && has && live) s[this.next] = true;
    // pressed a touch early: wait for the ball to arrive
    if (!due || !live) this.next = undefined;
    return s;
  }
}

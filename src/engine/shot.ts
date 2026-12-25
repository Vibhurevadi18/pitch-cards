/* One man, one keeper, one button: hold it and let go. Power goes up and down, the aim swings across the goal.
   Used by Snow Goals and by penalties (engine/pens.ts); the ball itself is flown by engine/kick.ts. */
import { CATALOG, type Card } from "./catalog";
import { GOLD, Kick, LX, SIZE, type Act } from "./kick";

const POP = 0.42, // seconds an overhead ball hangs before he hits it
  SPOT = LX - 5.1; // where he stands as he takes a penalty
export class Shot {
  k: Kick;
  charge = 0;
  aim = 0;
  gold = false;
  /** the ball is dead */
  done = false;
  goal = false;
  private t = 0;
  private held = 0;
  private since = -1;
  private pop = -1;
  private struck = false;
  private running = false;
  private phase: number;
  private s: 1 | -1;
  private i: number;
  constructor(
    readonly man: Card,
    keeper: Card,
    private act: Act | undefined,
    score: [number, number],
    rand: () => number = Math.random,
    /** penalties: whose kick it is; the ball waits on the spot. Otherwise he runs on to it */
    private pen?: 0 | 1,
  ) {
    const extra = CATALOG.base.slice(0, SIZE - 1),
      shoots = [...extra, man],
      saves = [keeper, ...extra];
    this.k = new Kick(pen ? [saves, shoots] : [shoots, saves], rand, [0.5, 0.05]);
    this.phase = rand() * 6;
    this.s = pen ? -1 : 1;
    this.i = pen ? SIZE + 4 : 4;
    const { k, s, i } = this,
      gk = pen ? 0 : SIZE,
      him = k.men[i];
    k.drill = true;
    k.phase = "play";
    k.score = [...score];
    // only he and the keeper play; the rest wait at the far end, out of the picture
    for (const [n, m] of k.men.entries())
      if (n !== i && n !== gk) Object.assign(m, { x: s * (2 - LX), z: n * 2 - 9, stun: 1e9 });
    k.men[gk].x = s * (LX - 0.7);
    k.men[gk].z = 0;
    k.active = pen ? [0, i] : [i, SIZE + 4];
    if (pen === undefined) {
      him.x = this.from - 4;
      him.z = (rand() - 0.5) * 4;
      k.owner = i;
      k.ball.x = him.x + 0.5;
      k.ball.z = him.z;
    } else {
      k.spot = s;
      k.owner = -1;
      Object.assign(k.ball, { x: s * (SPOT + 0.5), z: 0 });
      this.line(rand() < 0.5 ? -1 : 1);
    }
  }
  /** Penalties: the side he comes in from, two and a half metres back. */
  line(z: number) {
    Object.assign(this.k.men[this.i], { x: this.s * (SPOT - 2.4), z: z * 1.6 });
  }
  private get from() {
    return LX - (this.act === "curler" ? 9 : this.act ? 8 : 7);
  }
  get flying() {
    return this.running || this.pop >= 0 || this.struck;
  }
  step(dt: number, hold: boolean) {
    const { k, s, i } = this,
      him = k.men[i];
    this.t += dt;
    if (this.done) return void (k.beats = []);
    if (!this.flying && this.pen !== 1) {
      this.aim = Math.sin(this.t * 2.1 + this.phase);
      // nobody waits for ever
      if (this.held && (!hold || this.held > 6)) this.strike();
      else if (hold) {
        this.held += dt;
        const c = (this.held / 0.95) % 2;
        this.charge = c > 1 ? 2 - c : c;
        this.gold = this.charge >= GOLD[0] && this.charge <= GOLD[1];
      }
    }
    if (this.pop >= 0) {
      // flicked up off his own boot, then hit
      this.pop += dt;
      k.beats = [];
      const u = Math.min(1, this.pop / POP);
      k.ball.y = 0.14 + Math.sin(u * 2.2) * 1.35;
      k.ball.x = him.x + 0.45 - u * 0.2;
      if (this.act === "bicycle") him.dir = Math.PI * u;
      if (u === 1) {
        this.pop = -1;
        this.hit();
      }
      return;
    }
    k.charge[0] = 0; // the engine would let go for us
    const st = { x: 0, z: 0, sprint: false, pass: false, shoot: false },
      dx = k.ball.x - him.x,
      dz = k.ball.z - him.z,
      d = Math.hypot(dx, dz);
    if (this.pen === undefined) st.x = !this.struck && him.x < this.from ? 0.7 : 0;
    else if (this.running) {
      if (d < 0.75) {
        this.running = false;
        k.owner = i;
        him.dir = s > 0 ? 0 : Math.PI;
        this.hit();
      } else {
        st.x = dx / d;
        st.z = dz / d;
      }
    }
    k.time = 1; // no clock here
    k.step(dt, this.pen ? [null, st] : [st, null]);
    if (!this.struck) {
      if (!this.pen && !this.running) {
        k.charge[0] = this.held ? Math.max(0.02, this.charge) : 0;
        k.aim[0] = this.aim;
      }
      return;
    }
    this.since += dt;
    if (k.phase === "goal") {
      this.goal = true;
      this.done = k.t > (this.pen === undefined ? 2.5 : 2.3);
    } else this.done = this.since > 1.7;
  }
  /** A rival makes up his own mind. */
  take(aim: number, charge: number, gold: boolean) {
    Object.assign(this, { aim, charge, gold });
    this.strike();
  }
  private strike() {
    if (this.pen !== undefined) this.running = true;
    else if (this.act === "volley" || this.act === "bicycle") this.pop = 0;
    else this.hit();
  }
  private hit() {
    this.struck = true;
    this.since = 0;
    this.k.shoot(this.i, Math.max(0.15, this.charge), this.aim, this.gold, this.act);
  }
}

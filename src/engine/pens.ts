/* A penalty shoot-out: best of five, then sudden death. You take yours, then go in goal and pick a side. */
import type { Card } from "./catalog";
import { third } from "./kick";
import { Shot } from "./shot";

const WAIT = 1.7; // seconds a rival stands over the ball: time to pick a side
/** Who has won, once the other side cannot catch up. */
export function decided(a: boolean[], b: boolean[]): 0 | 1 | undefined {
  const [x, y] = [a, b].map((k) => k.filter(Boolean).length),
    [p, q] = [a, b].map((k) => Math.max(0, 5 - k.length));
  if (a.length >= 5 && b.length >= 5) return a.length !== b.length || x === y ? undefined : x > y ? 0 : 1;
  return x > y + q ? 0 : y > x + p ? 1 : undefined;
}
export class Shootout {
  kicks: [boolean[], boolean[]] = [[], []];
  side: 0 | 1 = 0;
  shot!: Shot;
  man!: Card;
  private t = 0;
  private plan = { aim: 0, charge: 0.7, gold: false };
  constructor(
    private teams: [Card[], Card[]],
    /** 0 easy … 1 hard */
    private skill: number,
    private rand: () => number = Math.random,
  ) {
    this.next();
  }
  get score() {
    return this.kicks.map((k) => k.filter(Boolean).length) as [number, number];
  }
  get winner() {
    return decided(...this.kicks);
  }
  /** Writes down the last kick and says whether there is another. */
  settle() {
    this.kicks[this.side].push(this.shot.goal);
    if (this.winner !== undefined) return false;
    this.side = this.side ? 0 : 1;
    this.next();
    return true;
  }
  private next() {
    const { side, rand, teams } = this,
      team = teams[side];
    // the striker first, the keeper last
    this.man = team[team.length - 1 - (this.kicks[side].length % team.length)];
    this.shot = new Shot(this.man, teams[side ? 0 : 1][0], undefined, this.score, rand, side);
    this.t = 0;
    if (!side) {
      // your rival's keeper guesses, and rarely stands still
      const r = rand();
      this.shot.k.guess[1] = r < 0.46 ? -1 : r < 0.92 ? 1 : 0;
      return;
    }
    const r = rand(),
      to = r < 0.44 ? -1 : r < 0.88 ? 1 : 0,
      honest = rand() < 0.85 - this.skill * 0.25;
    this.plan = { aim: to * (0.6 + rand() * 0.4), charge: 0.45 + rand() * 0.35, gold: rand() < this.skill };
    // his run gives him away, mostly: he comes in from the other side
    this.shot.line(to ? (honest ? -to : to) : rand() < 0.5 ? -1 : 1);
  }
  /** `hold`: your button. `pick`: the side you go in goal, -1 … 1 along z; it can change until he hits it. */
  step(dt: number, hold: boolean, pick: number) {
    const { shot } = this;
    this.t += dt;
    if (this.side) {
      if (shot.k.owner < 0 && shot.k.shots[1] === 0) shot.k.guess[0] = third(pick * 9);
      if (this.t > WAIT && !shot.flying) shot.take(this.plan.aim, this.plan.charge, this.plan.gold);
    }
    shot.step(dt, hold);
  }
}

/* Who's this? 1v1: both players see the same career. First right answer takes the round; most rounds out of five wins. */
import { CAREERS, isRight, norm } from "../data/careers";

export const ROUNDS = 5,
  TRIES = 3,
  ROUND_SECONDS = 45,
  CLUES = { initials: 15, clubs: 30 }; // seconds in: free clues for both
export type Side = 0 | 1;
export interface Race {
  game: number;
  names: [string, string];
  players: string[];
  results: (Side | -1)[];
  wrong: [string[], string[]];
} // -1: nobody got it

const byName = new Map(CAREERS.map((c) => [c.name, c]));
export const careerAt = (r: Race, round: number) => byName.get(r.players[round])!;
export const isOver = (r: Race) => r.results.length === ROUNDS;
export const score = (r: Race, side: Side, rounds = r.results.length) =>
  r.results.slice(0, rounds).filter((x) => x === side).length;
export const winner = (r: Race): Side | -1 => {
  const a = score(r, 0),
    b = score(r, 1);
  return a > b ? 0 : b > a ? 1 : -1;
};

/** Five different players, none from the game just played. */
export function newRace(names: [string, string], rand: () => number, game = 1, last: string[] = []): Race {
  const pool = CAREERS.map((c) => c.name).filter((n) => !last.includes(n)),
    players: string[] = [];
  while (players.length < ROUNDS) players.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return { game, names, players, results: [], wrong: [[], []] };
}
/** Closes a round. Does nothing if that round is already closed. */
export const endRound = (r: Race, round: number, to: Side | -1): Race =>
  r.results.length !== round || isOver(r) ? r : { ...r, results: [...r.results, to], wrong: [[], []] };
export const tried = (r: Race, side: Side, name: string) => r.wrong[side].some((w) => norm(w) === norm(name));
/** One guess. Late, repeated and extra guesses change nothing, so a message sent twice is safe. */
export function guess(r: Race, side: Side, round: number, name: string): Race {
  if (r.results.length !== round || isOver(r) || !norm(name) || r.wrong[side].length >= TRIES || tried(r, side, name))
    return r;
  if (isRight(name, careerAt(r, round))) return endRound(r, round, side);
  const wrong: Race["wrong"] = [r.wrong[0], r.wrong[1]];
  wrong[side] = [...wrong[side], name];
  return wrong.every((w) => w.length >= TRIES) ? endRound(r, round, -1) : { ...r, wrong };
}
/** A game state from the network has the right shape. */
export function validRace(d: unknown): d is Race {
  const x = d as Race,
    strings = (a: unknown, max: number) => Array.isArray(a) && a.length <= max && a.every((s) => typeof s === "string");
  return (
    !!x &&
    typeof x.game === "number" &&
    strings(x.names, 2) &&
    x.names.length === 2 &&
    strings(x.players, ROUNDS) &&
    x.players.length === ROUNDS &&
    x.players.every((n) => byName.has(n)) &&
    Array.isArray(x.results) &&
    x.results.length <= ROUNDS &&
    x.results.every((n) => n === 0 || n === 1 || n === -1) &&
    Array.isArray(x.wrong) &&
    x.wrong.length === 2 &&
    x.wrong.every((w) => strings(w, TRIES))
  );
}

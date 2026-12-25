import { expect, it } from "vitest";
import raw from "../data/players.json";
import { GOLD } from "./kick";
import { mulberry32 } from "./rng";
import { Shot } from "./shot";
import { ROUND, check, type finish, questions, read, shooter } from "./snow";
import { CATALOG } from "./catalog";

const stars = read(raw),
  q = (text: string, ok: (s: (typeof stars)[number]) => boolean) => ({
    text,
    hint: "",
    kind: "player" as const,
    answers: stars.filter(ok).map((s) => s.name),
  });
it("gives everybody the same seven a day, each with enough right answers", () => {
  const day = questions(raw, stars, "2026-12-26");
  expect(day).toEqual(questions(raw, stars, "2026-12-26"));
  for (let d = 0; d < 60; d++) {
    const xs = questions(raw, stars, `day ${d}`);
    expect(xs).toHaveLength(ROUND);
    expect(new Set(xs.map((x) => x.text)).size).toBe(ROUND);
    for (const x of xs) expect(x.answers.length, x.text).toBeGreaterThan(3);
  }
});
it("knows our players and those with no card, by surname, without accents", () => {
  const barca = q("Barcelona", (s) => s.clubs.includes("Barcelona")),
    india = q("India", (s) => s.lands.includes("India"));
  expect(check(barca, "messi")).toEqual({ name: "Lionel Messi", points: 10 });
  expect(check(barca, "Iniesta")?.name).toBe("Andrés Iniesta");
  expect(check(barca, "Haaland")).toBeNull();
  expect(check(barca, "x")).toBeNull();
  expect(check(india, "chhetri")?.name).toBe("Sunil Chhetri");
  expect(
    check(
      q("Norway", (s) => s.lands.includes("Norway")),
      "odegaard",
    )?.name,
  ).toBe("Martin Ødegaard");
  const club = { text: "", hint: "", kind: "club" as const, answers: ["Manchester United", "Real Madrid"] };
  expect(check(club, "man utd")?.name).toBe("Manchester United");
  expect(check(club, "united")).toBeNull();
  const plain = stars.find((s) => !CATALOG.all.some((c) => c.name === s.name))!;
  expect(shooter(plain.name).name).toBe(plain.name);
});
it("a clean shot into the corner nearly always goes in, a wild one often does not", () => {
  const keeper = CATALOG.base.find((c) => c.positions[0] === "GK" && c.overall === 84)!,
    man = CATALOG.base.find((c) => c.positions[0] === "ST" && c.overall === 82)!,
    rate = (act: ReturnType<typeof finish>, good: boolean) => {
      let goals = 0;
      for (let s = 0; s < 150; s++) {
        const rand = mulberry32(s),
          x = new Shot(man, keeper, act, [s % 7, 0], rand),
          drop = 0.3 + rand() * 1.4;
        let hold = false,
          held = 0;
        for (let i = 0; i < 1500 && !x.done; i++) {
          if (i > 50) hold = true;
          if (hold) held += 1 / 60;
          const go = good
            ? x.charge > GOLD[0] + 0.05 && x.charge < GOLD[1] - 0.05 && Math.abs(x.aim) > 0.75
            : held > drop;
          x.step(1 / 60, hold && !go && !x.flying);
        }
        expect(x.done).toBe(true);
        goals += +x.goal;
      }
      return goals / 150;
    };
  const table = ([undefined, "curler", "volley", "bicycle"] as const).map((a) => [
    a ?? "tap-in",
    rate(a, true),
    rate(a, false),
  ]);
  console.log(JSON.stringify(table));
  for (const [, good, wild] of table as [string, number, number][]) {
    expect(good).toBeGreaterThan(0.85);
    expect(wild).toBeLessThan(good - 0.1);
  }
});

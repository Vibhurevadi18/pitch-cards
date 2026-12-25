// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { POWERS, SWING, TRICKS, type Beat, type Kick } from "../engine/kick";
import { PLACES, RIVALS } from "../engine/rivals";
import { Booth, makeEar, nameId, type Index } from "./commentary";

const clips: Index = Object.fromEntries(
  ["goal1", "goal2", "build1", "build2", "tackle1", "tackle2", "save1", "n-messi"].map((id) => [id, [0, 1, 1]]),
);
const booth = () => new Booth(clips, new Map(), () => 0);

it("a goal cuts in on anything, with the name first; nothing cuts in on a goal", () => {
  const b = booth();
  b.ask({ kinds: ["save"], prio: 3, at: 0 });
  expect(b.next(0)).toEqual(["save1"]);
  b.ask({ kinds: ["goal"], prio: 4, at: 0.2, who: "Messi" });
  expect(b.next(0.2)).toEqual(["n-messi", "goal1"]);
  b.ask({ kinds: ["tackle"], prio: 2, at: 0.5 });
  b.ask({ kinds: ["save"], prio: 3, at: 0.5 });
  expect(b.next(0.5)).toBeUndefined();
});
it("ordinary lines leave four quiet seconds; one that waited too long is dropped, not said late", () => {
  const b = booth();
  b.ask({ kinds: ["tackle"], prio: 2, at: 0 });
  expect(b.next(0)).toHaveLength(1); // until 1
  b.ask({ kinds: ["tackle"], prio: 2, at: 4.7 });
  expect(b.next(4.7)).toBeUndefined();
  expect(b.next(5.4)).toBeUndefined(); // free again, but 0.7 s old
  b.ask({ kinds: ["tackle"], prio: 2, at: 5.5 });
  expect(b.next(5.5)).toHaveLength(1);
});
it("no line twice within a minute, not even in the next match; an unknown name is left out", () => {
  const used = new Map<string, number>(),
    say = (b: Booth, at: number) => {
      b.ask({ kinds: ["goal"], prio: 4, at, who: "Nobody" });
      return b.next(at)?.[0];
    },
    a = new Booth(clips, used, () => 0);
  expect([say(a, 0), say(a, 10)].sort()).toEqual(["goal1", "goal2"]);
  expect(say(new Booth(clips, used), 30)).toBeUndefined();
  expect(say(new Booth(clips, used), 61)).toBe("goal1");
});
it("hears a goal by how it was hit, a rival's goal, and the end", () => {
  const men = Array.from({ length: 10 }, (_, i) => ({ side: i < 5 ? 0 : 1, role: i % 5, card: { short: `P${i}` } })),
    k = (over: object) =>
      ({
        phase: "play",
        owner: -1,
        beats: [] as Beat[],
        men,
        score: [0, 0],
        shots: [0, 0],
        active: [4, 9],
        fire: [0, 0],
        time: 20,
        scorer: 4,
        ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
        ...over,
      }) as unknown as Kick,
    ear = makeEar(() => 0.9),
    hear = (over: object) => ear(k(over), 0.016, 1, "The Chairman").map((a) => a.kinds[0]);
  expect(hear({ beats: ["whistle"] })).toEqual(["kickoff", "boss-chairman"]);
  hear({ beats: ["kick", "bicycle"], how: "bicycle", shots: [1, 0] });
  expect(hear({ beats: ["goal"], phase: "goal", score: [1, 0], shots: [1, 0] })).toEqual(["bicycle"]);
  expect(hear({ beats: ["goal"], phase: "goal", score: [1, 1], scorer: 9, shots: [1, 1] })).toEqual(["them", "level"]);
  expect(hear({ beats: ["whistle"], phase: "over", score: [1, 2], shots: [1, 1] })).toEqual(["loss"]);
});
it("every group the match can ask for is recorded, and the clips fill the file", () => {
  const ix: Index = JSON.parse(readFileSync("public/voice/index.json", "utf8")),
    groups = new Set(Object.keys(ix).map((id) => id.replace(/\d+$/, ""))),
    need = [
      ..."goal them level lead thrash kickoff save post miss shot chance tackle power lit ten golden".split(" "),
      ..."win romp loss pens build chat star".split(" "),
      ...Object.keys(SWING),
      ...Object.keys(TRICKS),
      ...POWERS,
      ...Object.keys(PLACES),
      ...RIVALS.map((r) => `boss-${r.name.split(" ").pop()!.toLowerCase()}`),
      ...["Mbappé", "Özil", "Vini Jr.", "Ødegaard", "Yıldız", "de Jong"].map(nameId),
    ];
  expect(need.filter((g) => !groups.has(g))).toEqual([]);
  expect(readFileSync("public/voice/lines.bin").length).toBe(Math.max(...Object.values(ix).map(([a, n]) => a + n)));
});

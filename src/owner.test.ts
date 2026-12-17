import { expect, it } from "vitest";
import { useGame } from "./store";
import { DEALT } from "./engine/art";
import { MANAGERS } from "./data/managers";
import { grantAll } from "./owner";

it("tops the owner up to every dealt card and manager once, keeping what is there", () => {
  useGame.setState({ club: [{ uid: "mine", cardId: DEALT[0].id }], managers: [], coins: 5 });
  grantAll();
  grantAll();
  const s = useGame.getState();
  expect(s.coins).toBe(999_000_000);
  expect(s.club).toHaveLength(DEALT.length);
  expect(s.club[0].uid).toBe("mine");
  expect(s.managers).toHaveLength(MANAGERS.length);
});

it("gives a sold card back on the next load", () => {
  grantAll();
  const jobe = useGame.getState().club.find((o) => o.cardId === "jobe-bellingham")!;
  useGame.getState().sell([jobe.uid]);
  expect(useGame.getState().club.some((o) => o.cardId === "jobe-bellingham")).toBe(false);
  grantAll();
  expect(useGame.getState().club.filter((o) => o.cardId === "jobe-bellingham")).toHaveLength(1);
});

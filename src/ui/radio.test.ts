import { expect, it } from "vitest";
import TRACKS from "../data/radio.json";
import { stepTrack } from "./Radio";

it("radio track list is usable and next/previous wrap around", () => {
  expect(TRACKS.length).toBeGreaterThan(0);
  for (const t of TRACKS) {
    expect(t.uri).toMatch(/^spotify:track:\w+$/);
    expect(t.title).toBeTruthy();
  }
  expect(stepTrack(0, -1, 5)).toBe(4);
  expect(stepTrack(4, 1, 5)).toBe(0);
  expect(stepTrack(2, 1, 5)).toBe(3);
});

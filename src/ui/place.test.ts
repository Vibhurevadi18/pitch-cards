import { expect, it } from "vitest";
import FACES from "../data/faces.json";
import { place, placeStyle } from "./place";

// place() lets a cut stop half a percent short of the rail: that sliver is the dark groove
it("no picture shows a straight cut: it is behind the frame, the card's edge or the name slab, or fades out", () => {
  const bad: string[] = [];
  for (const [name, f] of Object.entries(FACES as unknown as Record<string, number[]>))
    for (const top of [false, true]) {
      const p = place(f, top);
      const y = (v: number) => p.y + (v - f[1]) * p.h,
        x = (v: number) => p.x + (v - f[0]) * p.w;
      if (x(f[5]) > (p.clip.left ? 0.046 : 0) && y(f[6]) < 0.739 && !p.fade.left) bad.push(`${name} left`);
      if (x(f[7]) < (p.clip.right ? 0.954 : 1) && y(f[8]) < 0.7 && !p.fade.right) bad.push(`${name} right`);
      if (y(1) < 0.739 && !p.fade.foot) bad.push(`${name} foot`);
      if (p.x < 0.5 || p.x > 0.7 || p.h * f[2] > 0.41) bad.push(`${name} off its spot`);
    }
  expect(bad).toEqual([]);
});
it("a fade stops before the face", () => {
  const m = placeStyle([0.5, 0.3, 0.4, 0.8, 200, 0.2, 0.4, 1, 2], false, 1).maskImage;
  expect(m).toContain("linear-gradient(90deg, transparent 20%, #000 27.5%)");
});

import { expect, it } from "vitest";
import { GROUNDS, type GroundId } from "../engine/rivals";
import { lit } from "./legends3d";

it("every ground has a day and a night, and every card it stands up is drawn inside the sheet", () => {
  for (const id of Object.keys(GROUNDS) as GroundId[])
    for (const night of [true, false]) {
      const v = lit(id, night);
      expect(v.night, id).toBe(night);
      for (const c of [...v.paint, ...(v.bowl ?? [])]) expect(c, id).toMatch(/^#[0-9a-f]{6}$/i);
      v.place((name) => expect(v.cards[name], `${id} ${name}`).toBeDefined(), Math.random);
      for (const [x, y, w, h] of Object.values(v.cards)) {
        expect(x + w, id).toBeLessThanOrEqual(2048);
        expect(y + h, id).toBeLessThanOrEqual(1024);
      }
    }
});

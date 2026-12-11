import { it } from "vitest";
import { CATALOG } from "../engine/catalog";
it("print", () => {
  const out = [...CATALOG.base, ...CATALOG.icons].map((c) => `${c.name}|${c.club}|${c.positions.join("/")}|${c.arch}|${c.overall}|${c.age}`).join("\n");
  require("fs").writeFileSync(process.env.OUT ?? "/dev/null", out);
});

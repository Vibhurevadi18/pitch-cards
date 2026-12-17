import { it } from "vitest";
import { CATALOG } from "../engine/catalog";
it.skipIf(!process.env.OUT)("print catalog (dev script: OUT=file npx vitest run print-overalls)", () => {
  const out = [...CATALOG.base, ...CATALOG.icons].map((c) => `${c.name}|${c.club}|${c.positions.join("/")}|${c.arch}|${c.overall}|${c.age}`).join("\n");
  require("node:fs").writeFileSync(process.env.OUT ?? "/dev/null", out);
});

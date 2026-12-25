// Draws the players who have no photo into public/drawn/<slug>.webp. Run again after adding photos or changing looks.json.
// usage: node scripts/drawn.mjs [port]   then open the address it prints in a desktop browser and wait for the title to say "done"
//        add ?who=slug,slug to redraw only some; a full run first clears the folder, so nobody who has a photo by now keeps a drawing
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "vite";

const dir = new URL("../public/drawn/", import.meta.url),
  port = Number(process.argv[2] ?? 5390);
const save = {
  name: "drawn",
  configureServer(s) {
    s.middlewares.use((req, res, next) => {
      const name = /^\/drawn-save\/([a-z0-9-]+)$/.exec(req.url ?? "")?.[1];
      if (req.method === "POST" && req.url === "/drawn-start") {
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        res.end();
      } else if (req.method === "POST" && name) {
        const parts = [];
        req.on("data", (d) => parts.push(d));
        req.on("end", () => {
          writeFileSync(new URL(`${name}.webp`, dir), Buffer.concat(parts));
          res.end();
        });
      } else if (req.url?.startsWith("/drawn.html")) {
        res.setHeader("Content-Type", "text/html");
        res.end('<!doctype html><title>drawing</title><script type="module" src="/scripts/drawn.ts"></script>');
      } else next();
    });
  },
};
// public/ changes under our feet here: a page reload would start the drawing over
const server = await createServer({ plugins: [save], server: { port, strictPort: true, hmr: false, watch: null } });
await server.listen();
console.log(`open http://localhost:${port}/drawn.html`);

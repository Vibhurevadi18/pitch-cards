import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  // agent worktrees live under .claude/; watching them confuses the dev server
  server: { watch: { ignored: ["**/.claude/**"] } },
  build: { target: "es2022", sourcemap: false },
});

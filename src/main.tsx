import "./transfer";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";
import { useGame } from "./store";
import { CATALOG } from "./engine/catalog";

// Preview only: localhost/#all-cards puts every card in the collection to review the designs.
if (location.hash === "#all-cards" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  const have = new Set(useGame.getState().club.map((o) => o.cardId));
  useGame.setState((s) => ({ club: [...s.club, ...CATALOG.all.filter((c) => !have.has(c.id)).map((c) => ({ uid: `all-${c.id}`, cardId: c.id }))] }));
  history.replaceState(null, "", location.pathname);
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

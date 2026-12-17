import "./transfer";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";
import { owner } from "./owner";

void owner();

const root = createRoot(document.getElementById("root")!);
if (import.meta.env.DEV && location.hash === "#cards")
  void import("./dev/AllCards").then(({ default: AllCards }) => root.render(<AllCards />));
else
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

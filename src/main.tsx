import "./transfer";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";
import { owner } from "./owner";
import { initCloud } from "./cloud";

void owner();
void initCloud();

const root = createRoot(document.getElementById("root")!);
if (import.meta.env.DEV && location.hash === "#cards")
  void import("./dev/AllCards").then(({ default: AllCards }) => root.render(<AllCards />));
else
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

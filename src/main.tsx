import "./transfer";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";
import { owner } from "./owner";

void owner();

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

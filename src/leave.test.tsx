// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("./screens/Home", () => ({ default: () => null }));
vi.mock("./screens/Packs", () => ({ default: () => null }));
vi.mock("./screens/Auction", () => ({ default: () => <div className="auc" /> }));
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};

it("no key, tab or back button walks out of a game without asking", async () => {
  const h = document.createElement("div");
  document.body.append(h);
  const rt = createRoot(h);
  const tab = () => h.querySelector('.tab[aria-selected="true"]')!.textContent;
  const pick = (t: string) =>
    act(async () => [...h.querySelectorAll<HTMLElement>(".tab")].find((b) => b.textContent === t)!.click());
  const press = (t: string) =>
    act(async () =>
      [...document.querySelectorAll<HTMLElement>("dialog button")].find((b) => b.textContent === t)!.click(),
    );
  const key = (k: string) => act(async () => dispatchEvent(new KeyboardEvent("keydown", { key: k })));
  const back = () => act(async () => dispatchEvent(new PopStateEvent("popstate", { state: { tab: "home" } })));
  await act(async () => rt.render(<App />));
  act(() => (document.querySelector('.modal [aria-label="Close"]') as HTMLElement).click());

  await pick("Packs");
  await back();
  expect(tab()).toBe("Home");
  await key("e");
  expect(tab()).toBe("Auction");

  await key("e"); // the star key in a match
  expect(tab()).toBe("Auction");
  await pick("Packs");
  await press("Stay");
  expect(tab()).toBe("Auction");
  await back();
  expect(tab()).toBe("Auction");
  await press("Leave");
  expect(tab()).toBe("Home");
  await act(async () => rt.unmount());
});

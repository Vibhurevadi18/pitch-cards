// @vitest-environment happy-dom
import { MotionGlobalConfig } from "motion/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { CATALOG } from "../engine/catalog";
import { isWalkout, PACKS } from "../engine/packs";
import { type Opened, PackOpening } from "./PackOpening";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
MotionGlobalConfig.skipAnimations = true;
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("a card stays face down until its picture is here, but never longer than 6 seconds", async () => {
  vi.useFakeTimers();
  const pics: { complete: boolean; src: string; onload: (() => void) | null }[] = [];
  vi.stubGlobal(
    "Image",
    class {
      complete = false;
      src = "";
      onload = null;
      constructor() {
        pics.push(this);
      }
    },
  );
  const cards = CATALOG.base.filter((c) => !isWalkout(c)).slice(0, 2);
  const box = document.body.appendChild(document.createElement("div")),
    rt = createRoot(box),
    wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms))),
    up = () =>
      [...document.querySelectorAll<HTMLElement>(".results .tag")].filter((t) => t.style.visibility === "visible");
  const data: Opened = { cards, dupes: new Set(), pity: false, pack: PACKS[0], msgs: [] };
  await act(async () => rt.render(<PackOpening data={data} onDone={() => {}} />));
  expect(pics.slice(0, 2).every((p) => p.src.endsWith(".webp"))).toBe(true); // asked for before the pack is even torn
  await wait(4100); // no 3D here: the simple pack
  await act(async () => void dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })));
  await wait(1100);
  await wait(1600);
  await wait(3000);
  expect(up()).toHaveLength(0);
  await act(async () => pics[0].onload?.());
  expect(up()).toHaveLength(1);
  await wait(6000);
  expect(up()).toHaveLength(2);
  act(() => rt.unmount());
});

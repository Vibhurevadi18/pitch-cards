// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import React from "react";
// Render motion components as plain elements so the test doesn't depend on animation frames.
vi.mock("motion/react", () => {
  const strip = ({ initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: Record<string, unknown>) => rest;
  const motion = new Proxy({}, { get: (_, tag: string) => (p: Record<string, unknown>) => React.createElement(tag, strip(p)) });
  return { motion, AnimatePresence: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children) };
});
import { renderToString } from "react-dom/server";
import Packs from "./screens/Packs";
import Club from "./screens/Club";
import Auction from "./screens/Auction";
import Quiz from "./screens/Quiz";
import Home from "./screens/Home";
import Objectives from "./screens/Objectives";
import { useGame } from "./store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(Element.prototype as { animate?: unknown }).animate = undefined;
describe("collection and save data", () => {
  it("an old save with a Draft Cup run upgrades without losing coins or cards", () => {
    const migrate = useGame.persist.getOptions().migrate!;
    const old = { coins: 4321, club: [{ uid: "a", cardId: "x" }], run: { stage: "cup" }, tokens: 2, counts: { packs: 5, walkouts: 1, cupWins: 3, cups: 0, goals: 9, auctionWins: 1, sbcs: 0 }, objectives: [{ t: 8, base: 0 }], objCursor: 12 };
    const s = migrate(old, 4) as ReturnType<typeof useGame.getState>;
    expect(s.coins).toBe(4321); expect(s.club).toHaveLength(1);
    expect(s.counts.auctions).toBe(0); expect(s.counts.packs).toBe(5);
    expect(s.objectives.map((o) => o.t)).toEqual([0, 1, 2, 3]);
  });
  it("packs and collection render, free pack opens", () => {
    expect(renderToString(<Packs />)).toContain("Pack");
    const res = useGame.getState().buyPack("gold", true);
    expect(typeof res).not.toBe("string");
    expect(useGame.getState().freePacks).toHaveLength(0);
    expect(renderToString(<Club />).length).toBeGreaterThan(200);
  });
});

describe("auction and objectives screens", () => {
  it("a solo auction against the AI starts", () => {
    vi.useFakeTimers();
    const h = document.createElement("div"); document.body.append(h); const rt = createRoot(h);
    act(() => rt.render(<Auction />));
    act(() => [...h.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("Play vs AI"))!.click());
    act(() => { vi.advanceTimersByTime(2000); });
    expect(h.textContent).toContain("Lot 1");
    act(() => rt.unmount()); h.remove(); vi.useRealTimers();
  });
  it("a local auction starts and takes bids", () => {
    vi.useFakeTimers();
    const h = document.createElement("div"); document.body.append(h); const rt = createRoot(h);
    act(() => rt.render(<Auction />));
    const byText = (t: string) => [...h.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes(t)) ?? null;
    act(() => byText("2 players, 1 device")!.click());
    act(() => { vi.advanceTimersByTime(4000); });   // past the 3.6s walkout a star lot gets
    expect(h.textContent).toContain("Lot 1");
    const bid = h.querySelector<HTMLElement>(".bidder.p0 .bidbtn:not(:disabled)");
    expect(bid).not.toBeNull(); act(() => bid!.click()); act(() => { vi.advanceTimersByTime(100); });
    expect(h.textContent).toContain("leads");
    vi.useRealTimers();
  });
  it("objectives render and SBCs list", () => {
    const html = renderToString(<Objectives goPacks={() => {}} />);
    expect(html).toContain("Objectives"); expect(html).toContain("Squad Building Challenges"); expect(html).toContain("Level");
  });
  it("the crest quiz renders a career path", () => {
    const html = renderToString(<Quiz />);
    expect(html).toContain("Who&#x27;s this?"); expect(html).toContain("Guess"); expect(html).toContain("■"); expect(html).toContain("role=\"combobox\"");
  });
  it("the home menu shows every section", () => {
    const html = renderToString(<Home go={() => {}} />);
    for (const t of ["Auction", "Who&#x27;s this?", "Packs", "Objectives", "Collection"]) expect(html).toContain(t);
  });
});

describe("drawn player bust", () => {
  it("every card gets a shirt number 1-23 (hashes above 2^31 used to give negative numbers)", async () => {
    const { Face } = await import("./ui/CardView");
    const { CATALOG } = await import("./engine/catalog");
    for (const c of CATALOG.all) {
      const n = Number(renderToString(<Face card={c} />).match(/<text[^>]*>(-?\d+)<\/text>/)![1]);
      expect(n, c.name).toBeGreaterThanOrEqual(1); expect(n, c.name).toBeLessThanOrEqual(23);
    }
  });
});

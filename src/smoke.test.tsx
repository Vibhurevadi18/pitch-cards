// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import React from "react";
// Render motion components as plain elements so the test doesn't depend on animation frames.
vi.mock("motion/react", () => {
  const strip = ({ initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: Record<string, unknown>) => rest;
  const motion = new Proxy(
    {},
    { get: (_, tag: string) => (p: Record<string, unknown>) => React.createElement(tag, strip(p)) },
  );
  const Pass = ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children);
  return { motion, AnimatePresence: Pass, MotionConfig: Pass };
});
import { renderToString } from "react-dom/server";
import Packs from "./screens/Packs";
import Club from "./screens/Club";
import Auction, { AuctionReward } from "./screens/Auction";
import Quiz from "./screens/Quiz";
import Home from "./screens/Home";
import Objectives from "./screens/Objectives";
import XI from "./screens/XI";
import Combined from "./screens/Combined";
import { useGame } from "./store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(Element.prototype as { animate?: unknown }).animate = undefined;
describe("collection and save data", () => {
  it("an old save with a Draft Cup run upgrades without losing coins or cards", () => {
    const migrate = useGame.persist.getOptions().migrate!;
    const old = {
      coins: 4321,
      club: [{ uid: "a", cardId: "x" }],
      run: { stage: "cup" },
      tokens: 2,
      counts: { packs: 5, walkouts: 1, cupWins: 3, cups: 0, goals: 9, auctionWins: 1, sbcs: 0 },
      objectives: [{ t: 8, base: 0 }],
      objCursor: 12,
    };
    const s = migrate(old, 4) as ReturnType<typeof useGame.getState>;
    expect(s.coins).toBe(4321);
    expect(s.club).toHaveLength(1);
    expect(s.counts.auctions).toBe(0);
    expect(s.counts.packs).toBe(5);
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
    const h = document.createElement("div");
    document.body.append(h);
    const rt = createRoot(h);
    act(() => rt.render(<Auction />));
    act(() =>
      [...h.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("Play vs AI"))!.click(),
    );
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(h.textContent).toContain("Lot 1");
    act(() => rt.unmount());
    h.remove();
    vi.useRealTimers();
  });
  it("a local auction starts and takes bids", () => {
    vi.useFakeTimers();
    const h = document.createElement("div");
    document.body.append(h);
    const rt = createRoot(h);
    act(() => rt.render(<Auction />));
    const byText = (t: string) =>
      [...h.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes(t)) ?? null;
    act(() => byText("2 players, 1 device")!.click());
    act(() => {
      vi.advanceTimersByTime(4000);
    }); // past the 3.6s walkout a star lot gets
    expect(h.textContent).toContain("Lot 1");
    const bid = h.querySelector<HTMLElement>(".bidder.p0 .bidbtn:not(:disabled)");
    expect(bid).not.toBeNull();
    act(() => bid!.click());
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(h.textContent).toContain("leads");
    vi.useRealTimers();
  });
  it("two friends on one device never touch your win streak", () => {
    useGame.setState({ coins: 0, aucStreak: 4, aucBest: 4 });
    const rt = createRoot(document.createElement("div"));
    act(() => rt.render(<AuctionReward won local />));
    expect(useGame.getState()).toMatchObject({ coins: 3000, aucStreak: 4, aucBest: 4 });
    act(() => rt.render(<AuctionReward key="ai" won />));
    expect(useGame.getState()).toMatchObject({ coins: 10_000, aucStreak: 5, aucBest: 5 });
    act(() => rt.unmount());
  });
  it("objectives render and SBCs list", () => {
    const html = renderToString(<Objectives goPacks={() => {}} />);
    expect(html).toContain("Objectives");
    expect(html).toContain("Squad Building Challenges");
    expect(html).toContain("Level");
  });
  it("the crest quiz renders a career path", () => {
    const html = renderToString(<Quiz />);
    expect(html).toContain("Who&#x27;s this?");
    expect(html).toContain("Guess");
    expect(html).toContain("■");
    expect(html).toContain('role="combobox"');
  });
  it("the home menu shows every section", () => {
    const html = renderToString(<Home go={() => {}} />);
    for (const t of ["Auction", "Who&#x27;s this?", "Packs", "Objectives", "Collection", "My XI", "Combined XI"])
      expect(html).toContain(t);
  });
});

describe("combined XI", () => {
  it("plays a whole debate against the AI and adds up to 22", () => {
    vi.useFakeTimers();
    const h = document.createElement("div");
    document.body.append(h);
    const rt = createRoot(h);
    act(() => rt.render(<Combined />));
    act(() =>
      [...h.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Play the AI")!.click(),
    );
    for (let i = 0; i < 11; i++) {
      expect(h.textContent).toContain(`${i + 1} of 11`);
      act(() => h.querySelector<HTMLElement>(".cx-pair .card")!.click());
      act(() => {
        vi.advanceTimersByTime(2300);
      });
    }
    const [a, b] = h.querySelector(".cx-score b")!.textContent!.split(" – ").map(Number);
    expect(a + b).toBe(22);
    expect(a).toBeGreaterThanOrEqual(11);
    expect(h.textContent).toContain("Play again");
    act(() => rt.unmount());
    h.remove();
    vi.useRealTimers();
  });
});

describe("my XI vs your XI", () => {
  it("with fewer than 11 players it explains and points to packs", () => {
    useGame.setState({ club: [] });
    const html = renderToString(<XI goPacks={() => {}} />);
    expect(html).toContain("You need 11 players");
    expect(html).toContain("Open packs");
  });
  it("auto-picks a remembered XI, plays the AI: face-off, then the broadcast, then the result pays once", async () => {
    const { CATALOG } = await import("./engine/catalog");
    vi.useFakeTimers();
    useGame.setState({
      club: CATALOG.all.slice(0, 120).map((c) => ({ uid: c.id, cardId: c.id })),
      xi: {},
      coins: 0,
      xiPending: null,
      xiLast: "",
      xiStreak: 0,
    });
    const h = document.createElement("div");
    document.body.append(h);
    const rt = createRoot(h);
    const btn = (t: string) =>
      [...h.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(t))!;
    act(() => rt.render(<XI goPacks={() => {}} />));
    expect(Object.keys(useGame.getState().xi)).toHaveLength(11); // first visit: best XI auto-picked and remembered
    expect(h.textContent).toContain("Players 11/11");
    expect(btn("Play vs AI").disabled).toBe(false);
    act(() => btn("Play vs AI").click());
    expect(h.textContent).toContain("Line-up face-off");
    for (let i = 0; i < 11; i++)
      act(() => {
        vi.advanceTimersByTime(900);
      }); // one duel flips at a time
    expect(h.querySelectorAll(".xi-duels li.on")).toHaveLength(11);
    act(() => btn("Kick off").click());
    expect(useGame.getState().xiPending).not.toBeNull();
    expect(useGame.getState().coins).toBe(0); // known, not paid yet
    act(() => btn("Skip to result").click());
    const won = h.textContent!.includes("You win!");
    expect(won || h.textContent!.includes("Defeat")).toBe(true);
    expect(useGame.getState().coins).toBe(won ? 10000 : 0);
    expect(useGame.getState().xiStreak).toBe(won ? 1 : 0);
    act(() => btn("Rematch").click());
    expect(h.textContent).toContain("Line-up face-off");
    act(() => rt.unmount());
    h.remove();
    vi.useRealTimers();
  });
});

describe("card without a photo", () => {
  it("has a drawing of the player", async () => {
    const { cutUrl } = await import("./ui/CardView");
    const { CATALOG } = await import("./engine/catalog");
    const { slug } = await import("./engine/art");
    const drawn = new Set(Object.keys(import.meta.glob("../public/drawn/*.webp")).map((f) => f.slice(16, -5)));
    expect(CATALOG.all.filter((c) => !cutUrl(c) && !drawn.has(slug(c.name))).map((c) => c.name)).toEqual([]);
  });
  it("shows the player's own shirt, and only a real, known number", async () => {
    const { Shirt } = await import("./ui/CardView");
    const { CATALOG } = await import("./engine/catalog");
    const svg = (n: string) => renderToString(<Shirt card={CATALOG.all.find((c) => c.name === n)!} />);
    expect(svg("Eric Cantona")).toMatch(/CANTONA<\/text>.*>7<\/text>/);
    expect(svg("Federico Valverde").match(/<text/g)).toHaveLength(1);
  });
});

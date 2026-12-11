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
import Play from "./screens/Play";
import Packs from "./screens/Packs";
import Club from "./screens/Club";
import Auction from "./screens/Auction";
import Objectives from "./screens/Objectives";
import { useGame } from "./store";
import { FORMATIONS } from "./engine/squad";
import { captainOptions, draftOptions, makeRival, signingOptions } from "./engine/draft";
import type { Card } from "./engine/catalog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(Element.prototype as { animate?: unknown }).animate = undefined;
const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
const r = () => { act(() => root.render(<Play goPacks={() => {}} />)); return host.innerHTML; };
describe("full run renders at every stage", () => {
  it("landing → formation → captain → draft → cup → sign → over", () => {
    expect(r()).toContain("Draft Cup"); expect(r()).toContain("draft token");
    const f = "4-3-3"; const slots = FORMATIONS[f];
    useGame.getState().setRun({ stage: "formation", formations: ["4-3-3", "4-4-2", "3-5-2"], team: {}, draftOpts: {}, round: 0, results: [], coinsWon: 0 });
    expect(r()).toContain("Pick a formation");
    const caps = captainOptions(slots);
    useGame.getState().patchRun({ formation: f, stage: "captain", captainOpts: caps.map((o) => ({ cardId: o.card.id, slot: o.slot })) });
    expect(r()).toContain("Pick your captain");
    useGame.getState().patchRun({ stage: "draft", team: { [caps[0].slot]: caps[0].card.id } });
    expect(r()).toContain("Build your XI");
    const team: Record<string, string> = {}; const cards: Record<string, Card> = {}; const taken = new Set<string>();
    for (const s of slots) { const c = draftOptions(s.pos, taken)[0]; taken.add(c.baseId); team[s.id] = c.id; cards[s.id] = c; }
    useGame.getState().patchRun({ team });
    expect(r()).toContain("Enter the cup");
    const rv = makeRival(0);
    useGame.getState().patchRun({ stage: "cup", rival: { name: rv.name, formation: rv.formation, team: Object.fromEntries(Object.entries(rv.team).map(([k, v]) => [k, v.id])) } });
    expect(r()).toContain("Play match");
    useGame.getState().patchRun({ stage: "sign", signOpts: signingOptions(slots, cards).map((o) => ({ slot: o.slot, cardId: o.card.id })) });
    expect(r()).toContain("Sign a player");
    useGame.getState().patchRun({ stage: "over", champion: true, results: [{ rival: "X", gf: 2, ga: 1, won: true }] });
    expect(r()).toContain("Champions");
  });
  it("packs and collection render, free pack opens", () => {
    expect(renderToString(<Packs />)).toContain("Pack");
    const res = useGame.getState().buyPack("gold", true);
    expect(typeof res).not.toBe("string");
    expect(useGame.getState().freePacks).toHaveLength(0);
    expect(renderToString(<Club />).length).toBeGreaterThan(200);
  });
});

describe("Draft Cup match flow", () => {
  it("quick-sims a knockout, records the result and pays the ladder when the run ends", () => {
    const f = "4-3-3"; const slots = FORMATIONS[f]; const team: Record<string, string> = {}; const taken = new Set<string>();
    for (const s of slots) { const c = draftOptions(s.pos, taken)[0]; taken.add(c.baseId); team[s.id] = c.id; }
    const rv = makeRival(2);
    useGame.getState().setRun({ stage: "cup", formation: f, formations: [f], team, draftOpts: {}, round: 2, results: [{ rival: "A", gf: 1, ga: 0, won: true }, { rival: "B", gf: 1, ga: 0, won: true }], coinsWon: 0, ticket: "coins",
      rival: { name: rv.name, formation: rv.formation, team: Object.fromEntries(Object.entries(rv.team).map(([k, v]) => [k, v.id])) } });
    const coins = useGame.getState().coins;
    const h = document.createElement("div"); document.body.append(h); const rt = createRoot(h);
    act(() => rt.render(<Play goPacks={() => {}} />));
    expect(h.innerHTML).toContain("Play match");
    const btn = [...h.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("Quick sim"))!;
    act(() => btn.click());
    const run = useGame.getState().run!;
    expect(run.results).toHaveLength(3);
    expect(["sign", "over"]).toContain(run.stage);
    if (run.stage === "over") expect(useGame.getState().coins).toBe(coins + 2500);
  });
  it("the playable match screen renders its kick-off overlay", () => {
    const run = useGame.getState().run!;
    useGame.getState().patchRun({ stage: "cup", results: run.results.slice(0, 2), round: 2 });
    const h = document.createElement("div"); document.body.append(h); const rt = createRoot(h);
    act(() => rt.render(<Play goPacks={() => {}} />));
    const btn = [...h.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("Play match"))!;
    act(() => btn.click());
    expect(h.innerHTML).toContain("Kick off");
    expect(h.querySelector("canvas")).not.toBeNull();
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
    act(() => byText("Play 2P on this device")!.click());
    act(() => { vi.advanceTimersByTime(2000); });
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
});

// Two devices, one account, against an in-memory stand-in for the profiles table.
import { beforeEach, expect, it, vi } from "vitest";

let row: { save: Record<string, unknown>; rev: number } | null = null,
  offline = false;
const reply = (data: unknown) =>
  offline ? { data: null, error: { code: "offline" } } : { data: structuredClone(data), error: null };
const from = () => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => reply(row) }) }),
  insert: (r: { save: Record<string, unknown> }) => ({
    select: async () => {
      if (offline) return reply(null);
      if (row) return { data: null, error: { code: "23505" } };
      row = { save: r.save, rev: 1 };
      return reply([{ rev: 1 }]);
    },
  }),
  update: (r: { save: Record<string, unknown> }) => ({
    eq: () => ({
      eq: (_: string, rev: number) => ({
        select: async () => {
          if (offline || row?.rev !== rev) return reply([]);
          row = { save: r.save, rev: rev + 1 };
          return reply([{ rev: rev + 1 }]);
        },
      }),
    }),
  }),
});
let login: (user: { id: string } | null) => void;
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from,
    auth: {
      onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
        login = (user) => cb("SIGNED_IN", user && { user });
      },
      signOut: async () => login(null),
    },
  }),
}));

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
/** A fresh browser: its own storage and its own copy of the game. */
async function device() {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  });
  vi.resetModules();
  const events = new Map<string, () => void>();
  vi.stubGlobal("addEventListener", (e: string, f: () => void) => events.set(e, f));
  vi.stubGlobal("document", { visibilityState: "visible" });
  const { useGame } = await import("./store");
  const cloud = await import("./cloud");
  await cloud.initCloud();
  const signIn = login;
  return {
    game: useGame,
    cloud,
    async logIn() {
      signIn({ id: "u1" });
      await wait();
    },
    async refocus() {
      events.get("visibilitychange")!();
      await wait();
    },
  };
}
const me = { name: "Vibhu", club: "Richmond FC", badge: "shield-lime" };

beforeEach(() => {
  row = null;
  offline = false;
  vi.stubEnv("VITE_SUPABASE_URL", "http://x");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "k");
  vi.stubEnv("VITE_AUTH_GOOGLE", "1");
});

it("a name and team alone reach the account and a second device", async () => {
  const a = await device();
  a.game.setState({ profile: me });
  await a.logIn();
  const b = await device();
  await b.logIn();
  expect(b.game.getState().profile).toEqual(me);
});

it("a name typed on a new device never replaces or competes with the saved club", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 500, coins: 77 });
  await a.logIn();
  const b = await device();
  b.game.setState({ profile: { ...me, name: "Someone" } });
  await b.logIn();
  expect(b.cloud.useAuth.getState().conflict).toBeNull();
  expect(b.game.getState()).toMatchObject({ profile: me, xp: 500, coins: 77 });
});

it("coming back to a tab picks up what the other device saved", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  row = { save: { ...row!.save, xp: 900 }, rev: 2 }; // the other device played on
  await a.refocus();
  expect(a.game.getState().xp).toBe(900);
});

it("logging out uploads the last changes first, and refuses to wipe them while offline", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  a.game.setState({ xp: 20 });
  offline = true;
  // an update that matches no row also counts as not saved
  expect(await a.cloud.logOut()).toBe(false);
  expect(a.game.getState().xp).toBe(20);
  offline = false;
  expect(await a.cloud.logOut()).toBe(true);
  expect(row!.save.xp).toBe(20);
  expect(a.game.getState().xp).toBe(0);
});

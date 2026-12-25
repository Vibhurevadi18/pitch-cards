// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useRoom, type Room } from "./room";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type On = Record<string, (...a: unknown[]) => void>;
const relays: On[] = [];
vi.mock("mqtt", () => ({
  default: {
    connect: () => {
      const on: On = {};
      relays.push(on);
      return { connected: true, on: (e: string, f: On[string]) => (on[e] = f), subscribe() {}, publish() {}, end() {} };
    },
  },
}));
vi.mock("peerjs", () => ({
  default: class {
    on() {}
    destroy() {}
  },
}));

it("junk on the public relay never reaches the game, and the friend's next message still does", async () => {
  const got: unknown[] = [];
  let room!: Room<{ t: string }>;
  const Host = () => {
    room = useRoom<{ t: string }>("host", "", (m) => got.push(m.t));
    return null;
  };
  const rt = createRoot(document.createElement("div"));
  await act(async () => rt.render(<Host />));
  await vi.waitFor(() => expect(relays).toHaveLength(2));
  const say = (s: string) => act(() => relays[1].message("", s));
  say('{"__":"ping"}');
  expect(room.status).toBe("connected");
  for (const junk of ["null", "5", '"x"', "{", '{"t":"bad","name":{"toString":1}}', '{"t":"bad","names":["a",{}]}'])
    expect(() => say(junk)).not.toThrow();
  say('{"t":"hello"}');
  expect(got).toEqual(["hello"]);
  act(() => rt.unmount());
});

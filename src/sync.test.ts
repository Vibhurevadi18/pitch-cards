import { describe, expect, it } from "vitest";
import { pickSave, type LocalMeta } from "./sync";

const L = (o: Partial<LocalMeta> = {}): LocalMeta => ({
  hasProgress: true,
  dirty: false,
  baseRev: 3,
  owner: "same",
  ...o,
});
const C = (rev = 3, hasProgress = true) => ({ rev, hasProgress });

describe("pickSave", () => {
  it("migrates a guest club once when the account has no cloud row", () => {
    expect(pickSave(L({ owner: "guest", baseRev: 0 }), null)).toBe("upload");
    expect(pickSave(L({ hasProgress: false, owner: "guest", baseRev: 0 }), null)).toBe("none");
  });
  it("never replaces local progress with an empty cloud row", () => {
    expect(pickSave(L({ dirty: true }), C(9, false))).toBe("upload");
  });
  it("asks before a guest club meets an existing cloud save, in either direction", () => {
    expect(pickSave(L({ owner: "guest", baseRev: 0 }), C(2))).toBe("ask");
  });
  it("never pushes another account's club silently", () => {
    expect(pickSave(L({ owner: "other" }), null)).toBe("ask");
    expect(pickSave(L({ owner: "other" }), C(2, false))).toBe("ask");
    expect(pickSave(L({ owner: "other" }), C(2))).toBe("ask");
  });
  it("downloads when there is nothing local to lose", () => {
    expect(pickSave(L({ hasProgress: false, owner: "guest", baseRev: 0 }), C(2))).toBe("download");
  });
  it("uses revisions, not clocks, for the same account", () => {
    expect(pickSave(L(), C(3))).toBe("none");
    expect(pickSave(L({ dirty: true }), C(3))).toBe("upload");
    expect(pickSave(L(), C(5))).toBe("download");
  });
  it("a stale device that also changed offline asks instead of overwriting newer cloud progress", () => {
    expect(pickSave(L({ dirty: true }), C(5))).toBe("ask");
  });
});

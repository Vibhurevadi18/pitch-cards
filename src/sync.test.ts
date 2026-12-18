import { describe, expect, it } from "vitest";
import { pickSave } from "./sync";

const L = (at: number, hasProgress = true) => ({ at, hasProgress });
describe("pickSave", () => {
  it("uploads the local save when the user has no cloud row", () => {
    expect(pickSave(L(5), null)).toBe("upload");
    expect(pickSave(L(0, false), null)).toBe("none");
  });
  it("never overwrites local progress with an empty cloud row", () => {
    expect(pickSave(L(5), L(99, false))).toBe("upload");
  });
  it("downloads when local is untouched or empty", () => {
    expect(pickSave(L(0), L(9))).toBe("download");
    expect(pickSave(L(9, false), L(1))).toBe("download");
  });
  it("newer side wins", () => {
    expect(pickSave(L(5), L(9))).toBe("download");
    expect(pickSave(L(9), L(5))).toBe("upload");
  });
  it("another account's local save never replaces this account's cloud save", () => {
    expect(pickSave(L(9), L(5), true)).toBe("download");
  });
});

import { describe, expect, it } from "vitest";
import { can, canAny } from "./access";
import { makeUser } from "../test/users";

describe("can and canAny", () => {
  it("checks one permission and denies a guest", () => {
    expect(can(makeUser("buyer"), "bids.place")).toBe(true);
    expect(can(makeUser("buyer"), "users.view")).toBe(false);
    expect(can(null, "bids.place")).toBe(false);
    expect(can(undefined, "bids.place")).toBe(false);
  });

  it("accepts any of several permissions", () => {
    expect(
      canAny(makeUser("support"), ["tickets.view_own", "tickets.answer"]),
    ).toBe(true);
    expect(canAny(makeUser("support"), ["bids.place"])).toBe(false);
    expect(canAny(makeUser("admin"), [])).toBe(false);
  });
});

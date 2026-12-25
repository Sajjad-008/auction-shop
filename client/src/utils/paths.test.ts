import { describe, expect, it } from "vitest";
import { panelPath, roleLabel, roleLabels } from "./paths";
import type { Role } from "../types";

describe("panelPath", () => {
  it("sends a buyer to the auction list", () => {
    expect(panelPath("buyer")).toBe("/auctions");
  });

  it("sends a seller to the seller panel", () => {
    expect(panelPath("seller")).toBe("/seller");
  });

  it("sends an administrator to the admin panel", () => {
    expect(panelPath("admin")).toBe("/admin");
  });

  it("sends a support agent to the support desk", () => {
    expect(panelPath("support")).toBe("/desk");
  });

  it("sends a moderator to the admin panel", () => {
    expect(panelPath("moderator")).toBe("/admin");
  });
});

describe("roleLabels", () => {
  it("has a non-empty label for every role", () => {
    const roles: Role[] = ["buyer", "seller", "admin", "support", "moderator"];

    for (const role of roles) expect(roleLabels[role]).toBeTruthy();
  });

  it("labels moderator as مدیر محتوا", () => {
    expect(roleLabels.moderator).toBe("مدیر محتوا");
  });

  it("returns the original key for a custom role", () => {
    expect(roleLabel("custom_x")).toBe("custom_x");
  });
});

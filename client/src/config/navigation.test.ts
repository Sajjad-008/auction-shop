import { describe, expect, it } from "vitest";
import { visibleSections } from "./navigation";
import { makeUser } from "../test/users";
import type { User } from "../types";

const links = (user: User | null) =>
  visibleSections(user).flatMap((s) => s.items.map((i) => i.to));

describe("visibleSections", () => {
  it("shows a guest only the public pages", () => {
    expect(links(null)).toEqual(["/auctions", "/active"]);
  });

  it("shows a buyer the buying pages and nothing of selling or administration", () => {
    const result = links(makeUser("buyer"));
    expect(result).toEqual(
      expect.arrayContaining([
        "/me",
        "/my-bids",
        "/settlements",
        "/favorites",
        "/penalties",
        "/support",
        "/notifications",
      ]),
    );
    expect(
      result.some(
        (to) =>
          to.startsWith("/seller") || to.startsWith("/admin") || to === "/desk",
      ),
    ).toBe(false);
  });

  it("shows a seller the selling pages", () => {
    const result = links(makeUser("seller"));
    expect(result).toEqual(
      expect.arrayContaining([
        "/seller",
        "/seller/auctions",
        "/seller/new",
        "/seller/orders",
      ]),
    );
    expect(result).not.toContain("/my-bids");
  });

  it("shows support only the support desk", () => {
    const result = links(makeUser("support"));
    expect(result).toContain("/desk");
    expect(result).not.toContain("/support");
    expect(result.some((to) => to.startsWith("/admin"))).toBe(false);
  });

  it("shows a moderator the content pages but not users, roles or audit", () => {
    const result = links(makeUser("moderator"));
    expect(result).toEqual(
      expect.arrayContaining([
        "/admin",
        "/admin/review",
        "/admin/images",
        "/admin/moderation",
      ]),
    );
    for (const hidden of [
      "/admin/users",
      "/admin/roles",
      "/admin/audit",
      "/admin/orders",
    ])
      expect(result).not.toContain(hidden);
  });

  it("shows an administrator the system pages but not the support desk or the buying pages", () => {
    const result = links(makeUser("admin"));
    expect(result).toEqual(
      expect.arrayContaining([
        "/admin/users",
        "/admin/roles",
        "/admin/categories",
        "/admin/orders",
        "/admin/audit",
      ]),
    );
    expect(result).not.toContain("/desk");
    expect(result).not.toContain("/my-bids");
  });

  it("gives a user with several roles the union of their menus", () => {
    const result = links(
      makeUser("buyer", {
        roles: ["buyer", "support"],
        permissions: [...makeUser("buyer").permissions, "tickets.answer"],
      }),
    );
    expect(result).toEqual(expect.arrayContaining(["/my-bids", "/desk"]));
  });

  it("follows a custom permission set, not the role name", () => {
    const result = links(
      makeUser("catalog_manager", { permissions: ["categories.manage"] }),
    );
    expect(result).toContain("/admin/categories");
    expect(result).not.toContain("/admin/users");
  });

  it("drops sections that end up empty", () => {
    expect(visibleSections(null).map((s) => s.key)).toEqual(["browse"]);
  });
});

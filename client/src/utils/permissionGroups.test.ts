import { describe, expect, it } from "vitest";
import {
  groupPermissions,
  toggleGroup,
  togglePermission,
} from "./permissionGroups";

const list = [
  { key: "a.one", group: "buyer", description: "یک" },
  { key: "a.two", group: "buyer", description: "دو" },
  { key: "b.one", group: "admin", description: "سه" },
  { key: "c.one", group: "custom", description: "چهار" },
];

describe("groupPermissions", () => {
  it("groups in order of appearance with Persian labels and a fallback for unknown groups", () => {
    const groups = groupPermissions(list);
    expect(groups.map((g) => g.label)).toEqual([
      "خریدار",
      "مدیریت سامانه",
      "custom",
    ]);
    expect(groups[0].items.map((i) => i.key)).toEqual(["a.one", "a.two"]);
  });
});

describe("togglePermission and toggleGroup", () => {
  it("adds and removes one permission", () => {
    expect(togglePermission(["x"], "y")).toEqual(["x", "y"]);
    expect(togglePermission(["x", "y"], "y")).toEqual(["x"]);
  });

  it("selects a whole group when it is not complete and clears it when it is", () => {
    expect(toggleGroup(["a.one"], ["a.one", "a.two"]).sort()).toEqual([
      "a.one",
      "a.two",
    ]);
    expect(toggleGroup(["a.one", "a.two", "z"], ["a.one", "a.two"])).toEqual([
      "z",
    ]);
  });
});

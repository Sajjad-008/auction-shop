import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  assignRole,
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  revokeRole,
  updateRole,
} from "./roles";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const call = () => vi.mocked(apiFetch).mock.calls[0];

describe("role requests", () => {
  it("lists permissions and roles, unwrapping the items", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ key: "x" }] });
    await expect(listPermissions()).resolves.toEqual([{ key: "x" }]);
    expect(call()[0]).toBe("/admin/permissions");
    vi.mocked(apiFetch).mockClear();
    await listRoles();
    expect(call()[0]).toBe("/admin/roles");
  });

  it("creates, updates and deletes a role", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ role: { id: 4 } });
    await expect(
      createRole({ key: "k_role", name: "نقش", permissions: [] }),
    ).resolves.toEqual({ id: 4 });
    expect(call()).toEqual([
      "/admin/roles",
      { method: "POST", body: { key: "k_role", name: "نقش", permissions: [] } },
    ]);

    vi.mocked(apiFetch).mockClear();
    await updateRole(4, { isActive: false });
    expect(call()).toEqual([
      "/admin/roles/4",
      { method: "PATCH", body: { isActive: false } },
    ]);

    vi.mocked(apiFetch).mockClear();
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    await deleteRole(4);
    expect(call()).toEqual(["/admin/roles/4", { method: "DELETE" }]);
  });

  it("assigns and revokes a role of a user and returns the new roles", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ roles: [{ id: 2 }] });
    await expect(assignRole(7, 2)).resolves.toEqual([{ id: 2 }]);
    expect(call()).toEqual(["/admin/users/7/roles/2", { method: "POST" }]);
    vi.mocked(apiFetch).mockClear();
    await revokeRole(7, 2);
    expect(call()).toEqual(["/admin/users/7/roles/2", { method: "DELETE" }]);
  });
});

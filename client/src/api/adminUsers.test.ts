import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import { listUsers, reactivateUser, suspendUser } from "./adminUsers";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const lastPath = () => vi.mocked(apiFetch).mock.calls[0][0];
const lastOptions = () => vi.mocked(apiFetch).mock.calls[0][1];

describe("administrator user requests", () => {
  it("lists users with only the filters that are set", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      total: 0,
    });
    await listUsers();
    expect(lastPath()).toBe("/admin/users");

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({ items: [] });
    await listUsers({ q: "", role: "seller", status: undefined, page: 2 });
    expect(lastPath()).toBe("/admin/users?role=seller&page=2");
  });

  it("encodes Persian search text", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [] });
    await listUsers({ q: "مریم" });
    expect(lastPath()).toBe(`/admin/users?q=${encodeURIComponent("مریم")}`);
  });

  it("suspends with a reason and reactivates, unwrapping the user", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ user: { id: 4 } });
    await expect(suspendUser(4, "رفتار مشکوک")).resolves.toEqual({ id: 4 });
    expect(lastPath()).toBe("/admin/users/4/suspend");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { reason: "رفتار مشکوک" },
    });

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({ user: { id: 4 } });
    await expect(reactivateUser(4)).resolves.toEqual({ id: 4 });
    expect(lastPath()).toBe("/admin/users/4/reactivate");
  });
});

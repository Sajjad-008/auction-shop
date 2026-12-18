import { expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import { listAudit } from "./audit";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

it("loads the audit log and unwraps the entries", async () => {
  vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
  await expect(listAudit()).resolves.toEqual([{ id: 1 }]);
  expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe("/admin/audit");
});

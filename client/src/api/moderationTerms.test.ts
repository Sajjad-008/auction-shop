import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import { addTerm, deleteTerm, listTerms } from "./moderationTerms";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

describe("prohibited term requests", () => {
  it("lists, adds and deletes terms", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listTerms()).resolves.toEqual([{ id: 1 }]);
    expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe(
      "/admin/moderation/terms",
    );

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({ term: { id: 2 } });
    await expect(addTerm("weak", "خنجر")).resolves.toEqual({ id: 2 });
    expect(vi.mocked(apiFetch).mock.calls[0]).toEqual([
      "/admin/moderation/terms",
      { method: "POST", body: { kind: "weak", term: "خنجر" } },
    ]);

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    await deleteTerm(2);
    expect(vi.mocked(apiFetch).mock.calls[0]).toEqual([
      "/admin/moderation/terms/2",
      { method: "DELETE" },
    ]);
  });
});

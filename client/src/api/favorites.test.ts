import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import { addFavorite, listFavorites, removeFavorite } from "./favorites";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

describe("favorite requests", () => {
  it("lists the favorites and unwraps them", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listFavorites()).resolves.toEqual([{ id: 1 }]);
    expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe("/me/favorites");
  });

  it("adds with PUT and removes with DELETE", async () => {
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    await addFavorite(4);
    expect(vi.mocked(apiFetch).mock.calls[0]).toEqual([
      "/me/favorites/4",
      { method: "PUT" },
    ]);
    await removeFavorite(4);
    expect(vi.mocked(apiFetch).mock.calls[1]).toEqual([
      "/me/favorites/4",
      { method: "DELETE" },
    ]);
  });
});

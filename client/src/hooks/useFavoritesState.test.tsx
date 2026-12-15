import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import useFavoritesState from "./useFavoritesState";
import { addFavorite, listFavorites, removeFavorite } from "../api/favorites";
import { makeAuction } from "../test/fixtures";
import type { Role, User } from "../types";

vi.mock("../api/favorites", () => ({
  listFavorites: vi.fn(),
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
}));

const userWith = (role: Role): User => ({
  name: "کاربر",
  email: `${role}@example.com`,
  role,
});

beforeEach(() => {
  vi.mocked(listFavorites)
    .mockReset()
    .mockResolvedValue([makeAuction({ id: 3 }), makeAuction({ id: 5 })]);
  vi.mocked(addFavorite).mockReset().mockResolvedValue(undefined);
  vi.mocked(removeFavorite).mockReset().mockResolvedValue(undefined);
});

describe("useFavoritesState", () => {
  it("loads the favorites of a logged-in buyer", async () => {
    const { result } = renderHook(() => useFavoritesState(userWith("buyer")));
    await waitFor(() => expect(result.current.favorites).toEqual([3, 5]));
  });

  it("does not call the server for guests and staff", () => {
    renderHook(() => useFavoritesState(null));
    renderHook(() => useFavoritesState(userWith("admin")));
    expect(listFavorites).not.toHaveBeenCalled();
  });

  it("adds a favorite at once and tells the server", async () => {
    const { result } = renderHook(() => useFavoritesState(userWith("buyer")));
    await waitFor(() => expect(result.current.favorites).toEqual([3, 5]));
    await act(async () => {
      await result.current.toggleFavorite(9);
    });
    expect(result.current.favorites).toContain(9);
    expect(addFavorite).toHaveBeenCalledWith(9);
  });

  it("removes a favorite", async () => {
    const { result } = renderHook(() => useFavoritesState(userWith("buyer")));
    await waitFor(() => expect(result.current.favorites).toEqual([3, 5]));
    await act(async () => {
      await result.current.toggleFavorite(3);
    });
    expect(result.current.favorites).toEqual([5]);
    expect(removeFavorite).toHaveBeenCalledWith(3);
  });

  it("undoes the change when the server refuses", async () => {
    vi.mocked(addFavorite).mockRejectedValue(new Error("refused"));
    const { result } = renderHook(() => useFavoritesState(userWith("buyer")));
    await waitFor(() => expect(result.current.favorites).toEqual([3, 5]));
    await act(async () => {
      await result.current.toggleFavorite(9);
    });
    expect(result.current.favorites).toEqual([3, 5]);
  });

  it("forgets everything on logout", async () => {
    const { result, rerender } = renderHook(
      ({ user }) => useFavoritesState(user),
      {
        initialProps: { user: userWith("buyer") as User | null },
      },
    );
    await waitFor(() => expect(result.current.favorites).toEqual([3, 5]));
    rerender({ user: null });
    await waitFor(() => expect(result.current.favorites).toEqual([]));
  });
});

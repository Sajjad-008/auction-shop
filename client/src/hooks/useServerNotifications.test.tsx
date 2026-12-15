import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import useServerNotifications from "./useServerNotifications";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../api/notifications";
import type { AppNotification, User } from "../types";

vi.mock("../api/notifications", () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  deleteNotification: vi.fn(),
}));

const user: User = { name: "علی", email: "ali@example.com", role: "buyer" };
const item = (id: string, read = false): AppNotification => ({
  id,
  type: "system",
  title: `اعلان ${id}`,
  text: "متن",
  at: "2026-12-20T10:00:00.000Z",
  read,
  link: null,
});

beforeEach(() => {
  vi.mocked(listNotifications)
    .mockReset()
    .mockResolvedValue({ items: [item("2"), item("1", true)], unread: 1 });
  vi.mocked(markNotificationRead).mockReset().mockResolvedValue(undefined);
  vi.mocked(markAllNotificationsRead).mockReset().mockResolvedValue(undefined);
  vi.mocked(deleteNotification).mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useServerNotifications", () => {
  it("loads the notifications of a logged-in user and counts the unread ones", async () => {
    const { result } = renderHook(() => useServerNotifications(user));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(result.current.unread).toBe(1);
  });

  it("does not call the server for guests", () => {
    const { result } = renderHook(() => useServerNotifications(null));
    expect(listNotifications).not.toHaveBeenCalled();
    expect(result.current.items).toEqual([]);
  });

  it("marks one as read at once and tells the server", async () => {
    const { result } = renderHook(() => useServerNotifications(user));
    await waitFor(() => expect(result.current.unread).toBe(1));
    act(() => result.current.markRead("2"));
    expect(result.current.unread).toBe(0);
    expect(markNotificationRead).toHaveBeenCalledWith("2");
  });

  it("marks all as read and removes one", async () => {
    const { result } = renderHook(() => useServerNotifications(user));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.markAllRead());
    expect(result.current.unread).toBe(0);
    expect(markAllNotificationsRead).toHaveBeenCalled();

    act(() => result.current.remove("1"));
    expect(result.current.items.map((n) => n.id)).toEqual(["2"]);
    expect(deleteNotification).toHaveBeenCalledWith("1");
  });

  it("checks for new notifications regularly and stops when the user leaves", async () => {
    vi.useFakeTimers();
    const { unmount } = renderHook(() => useServerNotifications(user, 1000));
    await vi.advanceTimersByTimeAsync(0);
    const first = vi.mocked(listNotifications).mock.calls.length;

    await vi.advanceTimersByTimeAsync(2100);
    expect(vi.mocked(listNotifications).mock.calls.length).toBeGreaterThan(
      first,
    );

    unmount();
    const afterUnmount = vi.mocked(listNotifications).mock.calls.length;
    await vi.advanceTimersByTimeAsync(3000);
    expect(vi.mocked(listNotifications).mock.calls.length).toBe(afterUnmount);
  });
});

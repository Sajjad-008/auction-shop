import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset().mockResolvedValue(undefined);
});

const call = (index = 0) => vi.mocked(apiFetch).mock.calls[index];

describe("notification requests", () => {
  it("lists notifications", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [], unread: 0 });
    await expect(listNotifications()).resolves.toEqual({
      items: [],
      unread: 0,
    });
    expect(call()[0]).toBe("/me/notifications");
  });

  it("marks one or all notifications as read and deletes one", async () => {
    await markNotificationRead("12");
    expect(call(0)).toEqual(["/me/notifications/12/read", { method: "POST" }]);
    await markAllNotificationsRead();
    expect(call(1)).toEqual(["/me/notifications/read-all", { method: "POST" }]);
    await deleteNotification("12");
    expect(call(2)).toEqual(["/me/notifications/12", { method: "DELETE" }]);
  });
});

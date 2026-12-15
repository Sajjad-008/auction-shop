import { useCallback, useEffect, useState } from "react";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../api/notifications";
import type { AppNotification, NotificationsApi, User } from "../types";

export default function useServerNotifications(
  user: User | null,
  pollMs = 30_000,
): NotificationsApi {
  const [items, setItems] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const load = () =>
      listNotifications(controller.signal)
        .then((result) => {
          if (active) setItems(result.items);
        })
        .catch(() => {});

    void load();
    const timer = setInterval(() => void load(), pollMs);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [user?.email, pollMs]);

  const markRead = useCallback((id: string) => {
    setItems((current) =>
      current.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
    void markNotificationRead(id).catch(() => {});
  }, []);

  const markAllRead = useCallback(() => {
    setItems((current) => current.map((n) => ({ ...n, read: true })));
    void markAllNotificationsRead().catch(() => {});
  }, []);

  const remove = useCallback((id: string) => {
    setItems((current) => current.filter((n) => n.id !== id));
    void deleteNotification(id).catch(() => {});
  }, []);

  return {
    items,
    unread: items.filter((n) => !n.read).length,
    markRead,
    markAllRead,
    remove,
  };
}

import { apiFetch } from "./client";
import type { AppNotification } from "../types";

export const listNotifications = (signal?: AbortSignal) =>
  apiFetch<{ items: AppNotification[]; unread: number }>("/me/notifications", {
    signal,
  });

export const markNotificationRead = (id: string) =>
  apiFetch<void>(`/me/notifications/${id}/read`, { method: "POST" });

export const markAllNotificationsRead = () =>
  apiFetch<void>("/me/notifications/read-all", { method: "POST" });

export const deleteNotification = (id: string) =>
  apiFetch<void>(`/me/notifications/${id}`, { method: "DELETE" });

import { apiFetch } from "./client";
import type { AdminUser, Role } from "../types";

export interface UserQuery {
  q?: string;
  role?: Role;
  status?: "active" | "suspended";
  page?: number;
}

export interface UserPage {
  items: AdminUser[];
  page: number;
  pageSize: number;
  total: number;
}

const toQuery = (params: UserQuery): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const listUsers = (params: UserQuery = {}, signal?: AbortSignal) =>
  apiFetch<UserPage>(`/admin/users${toQuery(params)}`, { signal });

export const suspendUser = async (id: number, reason: string) =>
  (
    await apiFetch<{ user: AdminUser }>(`/admin/users/${id}/suspend`, {
      method: "POST",
      body: { reason },
    })
  ).user;

export const reactivateUser = async (id: number) =>
  (
    await apiFetch<{ user: AdminUser }>(`/admin/users/${id}/reactivate`, {
      method: "POST",
    })
  ).user;

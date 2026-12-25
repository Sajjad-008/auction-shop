import { apiFetch } from "./client";
import type { PermissionInfo, RoleInfo, UserRoleChip } from "../types";

export const listPermissions = async (signal?: AbortSignal) =>
  (
    await apiFetch<{ items: PermissionInfo[] }>("/admin/permissions", {
      signal,
    })
  ).items;

export const listRoles = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: RoleInfo[] }>("/admin/roles", { signal })).items;

export const createRole = async (input: {
  key: string;
  name: string;
  description?: string;
  permissions: string[];
}) =>
  (
    await apiFetch<{ role: RoleInfo }>("/admin/roles", {
      method: "POST",
      body: input,
    })
  ).role;

export const updateRole = async (
  id: number,
  patch: {
    name?: string;
    description?: string;
    isActive?: boolean;
    permissions?: string[];
  },
) =>
  (
    await apiFetch<{ role: RoleInfo }>(`/admin/roles/${id}`, {
      method: "PATCH",
      body: patch,
    })
  ).role;

export const deleteRole = (id: number) =>
  apiFetch<void>(`/admin/roles/${id}`, { method: "DELETE" });

export const assignRole = async (userId: number, roleId: number) =>
  (
    await apiFetch<{ roles: UserRoleChip[] }>(
      `/admin/users/${userId}/roles/${roleId}`,
      { method: "POST" },
    )
  ).roles;

export const revokeRole = async (userId: number, roleId: number) =>
  (
    await apiFetch<{ roles: UserRoleChip[] }>(
      `/admin/users/${userId}/roles/${roleId}`,
      { method: "DELETE" },
    )
  ).roles;

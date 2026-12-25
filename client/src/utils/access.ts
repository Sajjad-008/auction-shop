import type { User } from "../types";

type HasPermissions = Pick<User, "permissions"> | null | undefined;

export const can = (user: HasPermissions, permission: string): boolean =>
  !!user && user.permissions.includes(permission);

export const canAny = (user: HasPermissions, permissions: string[]): boolean =>
  permissions.some((permission) => can(user, permission));

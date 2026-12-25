import type { PermissionInfo } from "../types";

export const permissionGroupLabels: Record<string, string> = {
  buyer: "خریدار",
  seller: "فروشنده",
  support: "پشتیبانی",
  moderation: "مدیریت محتوا",
  admin: "مدیریت سامانه",
};

export interface PermissionGroup {
  group: string;
  label: string;
  items: PermissionInfo[];
}

export const groupPermissions = (list: PermissionInfo[]): PermissionGroup[] => {
  const groups: PermissionGroup[] = [];
  for (const item of list) {
    let group = groups.find((g) => g.group === item.group);
    if (!group) {
      group = {
        group: item.group,
        label: permissionGroupLabels[item.group] ?? item.group,
        items: [],
      };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
};

export const togglePermission = (current: string[], key: string): string[] =>
  current.includes(key) ? current.filter((k) => k !== key) : [...current, key];

export const toggleGroup = (
  current: string[],
  groupKeys: string[],
): string[] =>
  groupKeys.every((k) => current.includes(k))
    ? current.filter((k) => !groupKeys.includes(k))
    : [...new Set([...current, ...groupKeys])];

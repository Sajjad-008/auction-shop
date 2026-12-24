export const ROLE_PRIORITY = [
  "admin",
  "moderator",
  "support",
  "seller",
  "buyer",
];

// نقش اصلی فقط برای انتخاب پنل پیش‌فرض و نمایش است؛ دسترسی همیشه از مجوزها می‌آید
export const primaryRole = (roles: string[]): string =>
  ROLE_PRIORITY.find((key) => roles.includes(key)) ?? roles[0] ?? "none";

export const can = (
  user: { permissions: string[] } | undefined,
  permission: string,
): boolean => user !== undefined && user.permissions.includes(permission);

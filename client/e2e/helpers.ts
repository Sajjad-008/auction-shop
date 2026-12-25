import { expect } from "@playwright/test";
import type { APIRequestContext, BrowserContext } from "@playwright/test";

export const PASSWORD = "e2e-password-123";
export const ORIGIN = "http://localhost:5174";

export const accounts = {
  admin: { email: "admin@e2e.test", name: "مدیر آزمایشی" },
  moderator: { email: "moderator@e2e.test", name: "مدیر محتوای آزمایشی" },
  support: { email: "support@e2e.test", name: "پشتیبان آزمایشی" },
  seller: { email: "seller@e2e.test", name: "فروشنده آزمایشی" },
  buyer: { email: "buyer@e2e.test", name: "خریدار آزمایشی" },
  buyer2: { email: "buyer2@e2e.test", name: "خریدار دوم آزمایشی" },
} as const;

export type AccountKey = keyof typeof accounts;

export const apiLogin = async (
  context: BrowserContext,
  key: AccountKey,
): Promise<void> => {
  const res = await context.request.post("/api/v1/auth/login", {
    data: { email: accounts[key].email, password: PASSWORD },
    headers: { Origin: ORIGIN },
  });

  const body = await res.text();

  expect(
    res.ok(),
    `login as ${key} | HTTP ${res.status()} | Response: ${body}`,
  ).toBeTruthy();
};

export const apiPost = (
  request: APIRequestContext,
  url: string,
  data: object,
) => request.post(url, { data, headers: { Origin: ORIGIN } });

export const apiPostImage = (request: APIRequestContext, url: string) =>
  request.post(url, {
    data: Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(48),
    ]),
    headers: { Origin: ORIGIN, "Content-Type": "image/png" },
  });

export const uniqueTitle = (prefix: string): string =>
  `${prefix} ${Date.now().toString().slice(-6)}`;

export const cleanAuction = (title: string) => ({
  title,
  category: "watches",
  description:
    "ساعت مچی کلاسیک با بدنه‌ی استیل و مکانیزم اتوماتیک، همراه با جعبه‌ی اصلی.",
  startPrice: 1_000_000,
  bidStep: 100_000,
  durationMinutes: 60,
});

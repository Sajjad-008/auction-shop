import { expect, test } from "@playwright/test";
import { accounts, apiLogin, PASSWORD } from "./helpers";
import type { AccountKey } from "./helpers";

test.describe("login and menus", () => {
  test("a guest who opens a protected page is sent to the login page", async ({
    page,
  }) => {
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/login/);
  });

  test("a buyer can log in with the form and then sees the buying menu", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel(/ایمیل/).fill(accounts.buyer.email);
    await page.getByLabel(/رمز عبور/).fill(PASSWORD);
    await page.getByRole("button", { name: /^ورود/ }).click();
    await expect(
      page.getByRole("link", { name: "پیشنهادهای من" }),
    ).toBeVisible();
  });

  test("a wrong password shows an error and does not log in", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel(/ایمیل/).fill(accounts.buyer.email);
    await page.getByLabel(/رمز عبور/).fill("wrong-password-1");
    await page.getByRole("button", { name: /^ورود/ }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  const menus: { key: AccountKey; shown: string[]; hidden: string[] }[] = [
    {
      key: "buyer",
      shown: ["پیشنهادهای من", "خریدهای من"],
      hidden: ["ساخت مزایده", "کاربران", "صندوق پشتیبانی"],
    },
    {
      key: "seller",
      shown: ["ساخت مزایده", "سفارش‌ها"],
      hidden: ["پیشنهادهای من", "کاربران"],
    },
    {
      key: "support",
      shown: ["صندوق پشتیبانی"],
      hidden: ["پیشنهادهای من", "ساخت مزایده", "کاربران"],
    },
    {
      key: "moderator",
      shown: ["بررسی تصویرها", "عبارت‌های ممنوع"],
      hidden: ["کاربران", "نقش‌ها و دسترسی‌ها", "گزارش ممیزی"],
    },
    {
      key: "admin",
      shown: ["کاربران", "نقش‌ها و دسترسی‌ها", "گزارش ممیزی", "همه‌ی سفارش‌ها"],
      hidden: ["صندوق پشتیبانی", "پیشنهادهای من", "ساخت مزایده"],
    },
  ];

  for (const menu of menus) {
    test(`the menu of ${menu.key} shows only what the permissions allow`, async ({
      context,
      page,
    }) => {
      await apiLogin(context, menu.key);
      await page.goto("/auctions");
      for (const label of menu.shown)
        await expect(
          page.getByRole("link", { name: label, exact: true }),
        ).toBeVisible();
      for (const label of menu.hidden)
        await expect(
          page.getByRole("link", { name: label, exact: true }),
        ).toHaveCount(0);
    });
  }
});

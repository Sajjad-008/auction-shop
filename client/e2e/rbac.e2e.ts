import { expect, test } from "@playwright/test";
import { accounts, apiLogin, ORIGIN } from "./helpers";

const forbidden = /مجوز دسترسی به این بخش را ندارد|مخصوص حساب/;

test.describe("access control in the browser", () => {
  test("a buyer opening administrator pages sees the 403 page", async ({
    context,
    page,
  }) => {
    await apiLogin(context, "buyer");
    for (const path of [
      "/admin/users",
      "/admin/roles",
      "/admin/audit",
      "/seller/new",
      "/desk",
    ]) {
      await page.goto(path);
      await expect(page.getByText(forbidden), path).toBeVisible();
    }
  });

  test("an administrator cannot open the support desk or the buying pages", async ({
    context,
    page,
  }) => {
    await apiLogin(context, "admin");
    for (const path of ["/desk", "/my-bids", "/seller/new"]) {
      await page.goto(path);
      await expect(page.getByText(forbidden), path).toBeVisible();
    }
  });

  test("the API refuses what the menu hides, even when called directly", async ({
    context,
  }) => {
    await apiLogin(context, "buyer");
    for (const url of [
      "/api/v1/admin/users",
      "/api/v1/admin/roles",
      "/api/v1/admin/stats",
      "/api/v1/support/tickets",
    ]) {
      expect((await context.request.get(url)).status(), url).toBe(403);
    }
  });

  test("an administrator hands a responsibility to a buyer and takes it back, without any code change", async ({
    browser,
  }) => {
    const adminContext = await browser.newContext();
    const buyerContext = await browser.newContext();

    await apiLogin(adminContext, "admin");
    await apiLogin(buyerContext, "buyer");

    const admin = await adminContext.newPage();
    const buyer = await buyerContext.newPage();

    await admin.goto("/admin/roles");
    await admin.getByRole("button", { name: "ساخت نقش جدید" }).click();
    await admin.getByLabel("شناسه‌ی نقش").fill("e2e_catalog");
    await admin.getByLabel("نام نقش").fill("نقش آزمایشی");
    await admin.getByLabel("مدیریت دسته‌بندی‌ها").check();
    await admin.getByRole("button", { name: "ذخیره‌ی نقش" }).click();

    await expect(admin.getByText("نقش آزمایشی")).toBeVisible();

    await buyer.goto("/admin/categories");
    await expect(buyer.getByText(forbidden)).toBeVisible();

    await admin.goto("/admin/users");
    await admin.getByLabel("جستجوی کاربر").fill(accounts.buyer.email);

    await admin
      .getByLabel(`انتخاب نقش برای ${accounts.buyer.name}`)
      .selectOption({ label: "نقش آزمایشی" });

    await admin
      .getByRole("button", {
        name: `افزودن نقش به ${accounts.buyer.name}`,
      })
      .click();

    await expect(
      admin
        .getByRole("list", { name: `نقش‌های ${accounts.buyer.name}` })
        .getByText("نقش آزمایشی"),
    ).toBeVisible();

    await buyer.goto("/auctions");

    await expect(
      buyer.getByRole("link", { name: "دسته‌بندی‌ها", exact: true }),
    ).toBeVisible();

    await buyer.goto("/admin/categories");
    await expect(buyer.getByText(forbidden)).toHaveCount(0);

    await admin
      .getByRole("button", {
        name: `لغو نقش نقش آزمایشی از ${accounts.buyer.name}`,
      })
      .click();

    await expect(
      admin.getByRole("button", {
        name: `لغو نقش نقش آزمایشی از ${accounts.buyer.name}`,
      }),
    ).toHaveCount(0);

    await buyer.goto("/admin/categories");
    await expect(buyer.getByText(forbidden)).toBeVisible();

    await adminContext.close();
    await buyerContext.close();
  });

  test("the last administrator cannot be stripped of the role", async ({
    context,
  }) => {
    await apiLogin(context, "admin");

    const users = await (
      await context.request.get("/api/v1/admin/users?q=admin@e2e.test")
    ).json();

    const me = users.items[0];

    const roles = await (
      await context.request.get("/api/v1/admin/roles")
    ).json();

    const adminRole = roles.items.find(
      (r: { key: string }) => r.key === "admin",
    );

    const res = await context.request.delete(
      `/api/v1/admin/users/${me.id}/roles/${adminRole.id}`,
      {
        headers: { Origin: ORIGIN },
      },
    );

    expect([409]).toContain(res.status());
  });
});

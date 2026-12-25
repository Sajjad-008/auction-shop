import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  apiLogin,
  apiPost,
  cleanAuction,
  uniqueTitle,
  ORIGIN,
} from "./helpers";

test.describe("an auction from creation to the dashboards", () => {
  test("a seller creates an auction in the form, a buyer bids and the dashboards show it", async ({
    browser,
  }) => {
    const title = uniqueTitle("ساعت مچی کلاسیک");
    const sellerContext = await browser.newContext();
    const buyerContext = await browser.newContext();
    const adminContext = await browser.newContext();

    await apiLogin(sellerContext, "seller");
    await apiLogin(buyerContext, "buyer");
    await apiLogin(adminContext, "admin");

    const seller = await sellerContext.newPage();
    const buyer = await buyerContext.newPage();
    const admin = await adminContext.newPage();

    await seller.goto("/seller/new");
    await seller.getByLabel("عنوان مزایده").fill(title);
    await seller
      .getByLabel("دسته‌بندی", { exact: true })
      .selectOption("watches");
    await seller
      .getByLabel("توضیحات")
      .fill(
        "ساعت مچی کلاسیک با بدنه‌ی استیل و مکانیزم اتوماتیک، همراه با جعبه‌ی اصلی.",
      );
    await seller.getByLabel(/قیمت پایه/).fill("1000000");
    await seller.getByLabel(/گام پیشنهاد/).fill("100000");
    await seller.getByRole("button", { name: "ثبت مزایده" }).click();

    await expect(seller).toHaveURL(/\/seller\/auctions/);
    await expect(seller.getByText(/منتشر شد/)).toBeVisible();

    await buyer.goto("/auctions");
    await expect(buyer.getByText(title)).toBeVisible();

    const mine = await (
      await sellerContext.request.get("/api/v1/seller/auctions")
    ).json();

    const id = mine.items.find((a: { title: string }) => a.title === title)
      .id as number;

    const bid = await buyerContext.request.post(`/api/v1/auctions/${id}/bids`, {
      data: { amount: 1_000_000 },
      headers: {
        Origin: ORIGIN,
        "Idempotency-Key": randomUUID(),
      },
    });

    expect(bid.status()).toBe(201);

    await buyer.goto("/my-bids");
    await expect(buyer.getByText(title, { exact: true })).toBeVisible();

    await buyer.goto("/me");
    await expect(buyer.getByText("پیشنهادهای ثبت‌شده")).toBeVisible();

    await seller.goto("/seller");
    await expect(
      seller
        .getByRole("region", { name: "آمار فروش" })
        .getByText("مجموع پیشنهادها", { exact: true }),
    ).toBeVisible();
    await admin.goto("/admin");
    await expect(admin.getByText("مزایده‌های فعال")).toBeVisible();
    await expect(
      admin.getByRole("list", {
        name: /پیشنهادهای ۷ روز اخیر/,
      }),
    ).toBeVisible();

    const own = await sellerContext.request.post(
      `/api/v1/auctions/${id}/bids`,
      {
        data: { amount: 1_100_000 },
        headers: {
          Origin: ORIGIN,
          "Idempotency-Key": randomUUID(),
        },
      },
    );

    expect(own.status()).toBe(403);

    await sellerContext.close();
    await buyerContext.close();
    await adminContext.close();
  });

  test("a lower bid than the minimum is refused with a message", async ({
    browser,
  }) => {
    const sellerContext = await browser.newContext();
    const buyerContext = await browser.newContext();

    await apiLogin(sellerContext, "seller");
    await apiLogin(buyerContext, "buyer2");

    const created = await apiPost(
      sellerContext.request,
      "/api/v1/auctions",
      cleanAuction(uniqueTitle("دوربین کلاسیک")),
    );

    const id = (await created.json()).auction.id as number;

    const low = await buyerContext.request.post(`/api/v1/auctions/${id}/bids`, {
      data: { amount: 1000 },
      headers: {
        Origin: ORIGIN,
        "Idempotency-Key": randomUUID(),
      },
    });

    expect(low.status()).toBeGreaterThanOrEqual(400);
    expect(low.status()).toBeLessThan(500);

    await sellerContext.close();
    await buyerContext.close();
  });
});

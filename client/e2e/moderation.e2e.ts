import { expect, test } from "@playwright/test";
import {
  apiLogin,
  apiPost,
  apiPostImage,
  cleanAuction,
  ORIGIN,
  uniqueTitle,
} from "./helpers";

test.describe("content moderation", () => {
  test("a prohibited title is rejected in the form and explained to the seller", async ({
    context,
    page,
  }) => {
    await apiLogin(context, "seller");

    await page.goto("/seller/new");
    await page.getByLabel("عنوان مزایده").fill("فروش اسلحه کلت قدیمی");
    await page.getByLabel("دسته‌بندی", { exact: true }).selectOption("watches");

    await page
      .getByLabel("توضیحات")
      .fill(
        "یک قطعه‌ی قدیمی و کمیاب برای مجموعه‌داران با شرایط عالی و کارکرد کم.",
      );

    await page.getByLabel(/قیمت پایه/).fill("1000000");
    await page.getByLabel(/گام پیشنهاد/).fill("100000");
    await page.getByRole("button", { name: "ثبت مزایده" }).click();

    await expect(
      page.getByRole("status").filter({ hasText: /رد شد/ }),
    ).toBeVisible();
  });

  test("an image of a clean auction stays hidden from visitors until an administrator approves it, and a rejected file is blocked everywhere", async ({
    browser,
  }) => {
    const sellerContext = await browser.newContext();
    const adminContext = await browser.newContext();
    const visitor = await browser.newContext();

    await apiLogin(sellerContext, "seller");
    await apiLogin(adminContext, "admin");

    const created = await apiPost(
      sellerContext.request,
      "/api/v1/auctions",
      cleanAuction(uniqueTitle("ساعت مچی تصویری")),
    );

    const id = (await created.json()).auction.id as number;

    const upload = await apiPostImage(
      sellerContext.request,
      `/api/v1/auctions/${id}/images`,
    );

    expect(upload.status()).toBe(201);
    expect((await upload.json()).status).toBe("pending");

    expect(
      (await visitor.request.get(`/api/v1/auctions/${id}/images/1`)).status(),
    ).toBe(404);

    expect(
      (
        await sellerContext.request.get(`/api/v1/auctions/${id}/images/1`)
      ).status(),
    ).toBe(200);

    const admin = await adminContext.newPage();

    await admin.goto("/admin/images");
    await expect(admin.getByRole("img").first()).toBeVisible();

    await admin.getByRole("button", { name: "رد تصویر" }).first().click();

    await admin.getByLabel("دلیل").fill("نمایش سلاح در تصویر");
    await admin.getByRole("button", { name: "ثبت رد" }).click();

    await expect(admin.getByText(/تصویری برای بررسی نیست/)).toBeVisible();

    // همان فایل دوباره پذیرفته نمی‌شود
    const again = await apiPostImage(
      sellerContext.request,
      `/api/v1/auctions/${id}/images`,
    );

    expect(again.status()).toBe(422);
    expect((await again.json()).code).toBe("IMAGE_BLOCKED");

    expect(
      (await visitor.request.get(`/api/v1/auctions/${id}/images/1`)).status(),
    ).toBe(404);

    await sellerContext.close();
    await adminContext.close();
    await visitor.close();
  });

  test("an administrator adds a prohibited term and the next auction with it is refused", async ({
    browser,
  }) => {
    const adminContext = await browser.newContext();
    const sellerContext = await browser.newContext();

    await apiLogin(adminContext, "admin");
    await apiLogin(sellerContext, "seller");

    const term = `قدیمی${Date.now().toString().slice(-5)}`;

    const added = await adminContext.request.post(
      "/api/v1/admin/moderation/terms",
      {
        data: { kind: "illegal", term },
        headers: { Origin: ORIGIN },
      },
    );

    expect(added.status()).toBe(201);

    const refused = await apiPost(
      sellerContext.request,
      "/api/v1/auctions",
      cleanAuction(`کالای ${term}`),
    );

    expect((await refused.json()).auction.status).toBe("rejected");

    await adminContext.close();
    await sellerContext.close();
  });
});

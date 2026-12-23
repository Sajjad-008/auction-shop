import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import { loadDatabaseConfig } from "../config.js";
import { createDb } from "../db/connection.js";
import { hashPassword } from "../modules/identity/password.js";
import { normalizeText } from "../modules/moderation/normalize.js";

dotenv.config({ quiet: true });

const PASSWORD = "demo-password-123";

interface DemoAuction {
  title: string;
  category: string;
  description: string;
  startPrice: number;
  bidStep: number;
  endInMinutes: number;
  bids: number;
  images: string[];
}

const demo: DemoAuction[] = [
  {
    title: "ساعت مچی کلاسیک رترو",
    category: "watches",
    description:
      "ساعت مچی کلاسیک با بدنه‌ی استیل و مکانیزم اتوماتیک. وضعیت عالی، همراه با جعبه‌ی اصلی و کارت گارانتی.",
    startPrice: 10_000_000,
    bidStep: 250_000,
    endInMinutes: 165,
    bids: 3,
    images: ["auction-1.jpg", "auction-3.jpg", "auction-5.jpg"],
  },
  {
    title: "گوشی هوشمند پرچمدار",
    category: "phones",
    description:
      "گوشی هوشمند پرچمدار با ۲۵۶ گیگ حافظه، بدون خط و خش، همراه با تمام ملحقات و گارانتی معتبر.",
    startPrice: 35_000_000,
    bidStep: 500_000,
    endInMinutes: 4,
    bids: 2,
    images: ["auction-2.jpg"],
  },
  {
    title: "دوربین آنالوگ قدیمی",
    category: "cameras",
    description:
      "دوربین آنالوگ فیلمی کلکسیونی، سالم و آماده‌ی عکاسی. همراه با کیف چرمی اصلی.",
    startPrice: 7_000_000,
    bidStep: 200_000,
    endInMinutes: 100,
    bids: 1,
    images: ["auction-3.jpg"],
  },
  {
    title: "فرش دستباف کاشان",
    category: "rugs",
    description:
      "فرش دستباف کاشان، ابعاد ۶ متری، با طرح لچک‌ترنج و رنگ‌بندی سنتی.",
    startPrice: 38_000_000,
    bidStep: 1_000_000,
    endInMinutes: -10,
    bids: 1,
    images: ["auction-4.jpg"],
  },
  {
    title: "هدفون حرفه‌ای استودیویی",
    category: "headphones",
    description:
      "هدفون استودیویی با کیفیت صدای بالا، مناسب میکس و مانیتورینگ. بدون استفاده‌ی زیاد.",
    startPrice: 4_000_000,
    bidStep: 100_000,
    endInMinutes: 240,
    bids: 1,
    images: ["auction-5.jpg"],
  },
  {
    title: "تابلوی نقاشی رنگ‌روغن",
    category: "paintings",
    description:
      "تابلوی نقاشی رنگ‌روغن روی بوم، ابعاد ۷۰ در ۱۰۰ سانتی‌متر، همراه با قاب چوبی.",
    startPrice: 14_000_000,
    bidStep: 400_000,
    endInMinutes: 60,
    bids: 2,
    images: ["auction-6.jpg"],
  },
];

const run = async (): Promise<number> => {
  if (process.env.NODE_ENV === "production") {
    console.error("Refusing to seed demo data in production.");
    return 1;
  }

  const db = createDb(loadDatabaseConfig(process.env).DATABASE_URL);

  try {
    const exists = await db
      .selectFrom("users")
      .select("id")
      .where("email", "=", "seller@demo.test")
      .executeTakeFirst();

    if (exists) {
      console.log("Demo data already exists. Nothing to do.");
      return 0;
    }

    const passwordHash = await hashPassword(PASSWORD);

    const addUser = async (
      name: string,
      email: string,
      role: "buyer" | "seller" | "support",
    ) => {
      const row = await db
        .insertInto("users")
        .values({ name, email, password_hash: passwordHash, role })
        .returning("id")
        .executeTakeFirstOrThrow();

      return row.id;
    };

    const sellerId = await addUser(
      "فروشنده‌ی نمونه",
      "seller@demo.test",
      "seller",
    );

    const buyerIds = [
      await addUser("علی رضایی", "ali@demo.test", "buyer"),
      await addUser("مریم احمدی", "maryam@demo.test", "buyer"),
      await addUser("رضا کریمی", "reza@demo.test", "buyer"),
      await addUser("پشتیبان نمونه", "support@demo.test", "support"),
    ];

    const categoryRows = await db
      .selectFrom("categories")
      .select(["id", "slug"])
      .execute();

    const categoryIds = new Map(categoryRows.map((c) => [c.slug, c.id]));
    const now = Date.now();

    for (const item of demo) {
      const amounts = Array.from(
        { length: item.bids },
        (_, i) => item.startPrice + i * item.bidStep,
      );

      const lastBidder =
        item.bids > 0 ? buyerIds[(item.bids - 1) % buyerIds.length] : null;

      const auction = await db
        .insertInto("auctions")
        .values({
          seller_id: sellerId,
          category_id: categoryIds.get(item.category)!,
          title: item.title,
          description: item.description,
          search_text: normalizeText(`${item.title} ${item.description}`),
          start_price: item.startPrice,
          bid_step: item.bidStep,
          duration_minutes: 1440,
          status: "running",
          published_at: new Date(now - 2 * 60 * 60_000),
          end_at: new Date(now + item.endInMinutes * 60_000),
          highest_bid: amounts.length ? amounts[amounts.length - 1] : null,
          highest_bidder_id: lastBidder,
          bid_count: item.bids,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      for (let i = 0; i < amounts.length; i += 1) {
        await db
          .insertInto("bids")
          .values({
            auction_id: auction.id,
            user_id: buyerIds[i % buyerIds.length],
            amount: amounts[i],
            created_at: new Date(now - (amounts.length - i) * 10 * 60_000),
          })
          .execute();
      }

      let position = 0;

      for (const file of item.images) {
        try {
          const data = await readFile(
            path.resolve(
              process.cwd(),
              "..",
              "client",
              "public",
              "images",
              file,
            ),
          );

          position += 1;

          await db
            .insertInto("auction_images")
            .values({
              auction_id: auction.id,
              position,
              content_type: "image/jpeg",
              data,
              content_hash: createHash("sha256").update(data).digest("hex"),
              review_status: "approved",
            })
            .execute();
        } catch {
          console.warn(
            `No image "${file}" for "${item.title}"; continuing without it.`,
          );
        }
      }

      if (position > 0) {
        await db
          .updateTable("auctions")
          .set({ has_image: true, cover_position: 1 })
          .where("id", "=", auction.id)
          .execute();
      }
    }

    console.log("Demo data created.");
    console.log(
      `Accounts (password: ${PASSWORD}): seller@demo.test, ali@demo.test, maryam@demo.test, reza@demo.test`,
    );

    return 0;
  } finally {
    await db.destroy();
  }
};

process.exitCode = await run();

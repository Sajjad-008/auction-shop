import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

export const DURATION_PRESETS: readonly number[] = [
  10, 60, 360, 1440, 4320, 10080,
];

const MAX_MONEY = 999_999_999_999;

const text = {
  titleRequired: "عنوان مزایده را وارد کنید.",
  titleLength: "عنوان باید بین ۵ تا ۱۲۰ حرف باشد.",
  categoryRequired: "دسته‌بندی را انتخاب کنید.",
  descriptionRequired: "توضیحات را وارد کنید.",
  descriptionLength: "توضیحات باید بین ۲۰ تا ۲۰۰۰ حرف باشد.",
  startPrice:
    "قیمت پایه باید عددی صحیح بین ۱۰۰٬۰۰۰ تا ۹۹۹٬۹۹۹٬۹۹۹٬۹۹۹ تومان باشد.",
  bidStep:
    "گام پیشنهاد باید عددی صحیح بین ۱۰٬۰۰۰ تا ۹۹۹٬۹۹۹٬۹۹۹٬۹۹۹ تومان باشد.",
  stepTooBig: "گام پیشنهاد نباید از قیمت پایه بیشتر باشد.",
  duration: "مدت مزایده باید یکی از گزینه‌های مجاز باشد.",
  reason: "برای رد کردن، دلیل را بنویسید.",
  decision: "تصمیم باید تأیید یا رد باشد.",
};

export const createAuctionSchema = z
  .object({
    title: z
      .string({ message: text.titleRequired })
      .trim()
      .min(5, { message: text.titleLength })
      .max(120, { message: text.titleLength }),
    category: z
      .string({ message: text.categoryRequired })
      .trim()
      .min(1, { message: text.categoryRequired }),
    description: z
      .string({ message: text.descriptionRequired })
      .trim()
      .min(20, { message: text.descriptionLength })
      .max(2000, { message: text.descriptionLength }),
    startPrice: z
      .number({ message: text.startPrice })
      .int({ message: text.startPrice })
      .min(100_000, { message: text.startPrice })
      .max(MAX_MONEY, { message: text.startPrice }),
    bidStep: z
      .number({ message: text.bidStep })
      .int({ message: text.bidStep })
      .min(10_000, { message: text.bidStep })
      .max(MAX_MONEY, { message: text.bidStep }),
    durationMinutes: z
      .number({ message: text.duration })
      .refine((value) => DURATION_PRESETS.includes(value), {
        message: text.duration,
      }),
  })
  .refine((value) => value.bidStep <= value.startPrice, {
    path: ["bidStep"],
    message: text.stepTooBig,
  });

export const listQuerySchema = z.object({
  category: z.string().trim().min(1).optional(),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["running", "ended"]).optional(),
  sort: z
    .enum(["end", "newest", "priceAsc", "priceDesc", "bids"])
    .default("end"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

export const decisionSchema = z
  .object({
    decision: z.enum(["approve", "reject"], { message: text.decision }),
    reason: z.string().trim().max(500).optional(),
  })
  .refine(
    (value) => value.decision === "approve" || (value.reason ?? "").length >= 3,
    {
      path: ["reason"],
      message: text.reason,
    },
  );

export const removeSchema = z.object({
  reason: z
    .string({ message: text.reason })
    .trim()
    .min(3, { message: text.reason })
    .max(300, { message: text.reason }),
});

export type CreateAuctionInput = z.infer<typeof createAuctionSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type DecisionInput = z.infer<typeof decisionSchema>;

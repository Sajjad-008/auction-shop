import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

const text = {
  name: "نام گیرنده باید بین ۳ تا ۸۰ حرف باشد.",
  phone: "شماره‌ی موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.",
  postal: "کد پستی باید ۱۰ رقم باشد.",
  address: "نشانی باید بین ۱۰ تا ۳۰۰ حرف باشد.",
  outcome: "نتیجه‌ی پرداخت باید موفق یا ناموفق باشد.",
};

export const addressSchema = z.object({
  recipientName: z
    .string({ message: text.name })
    .trim()
    .min(3, { message: text.name })
    .max(80, { message: text.name }),
  phone: z
    .string({ message: text.phone })
    .trim()
    .regex(/^09\d{9}$/, { message: text.phone }),
  postalCode: z
    .string({ message: text.postal })
    .trim()
    .regex(/^\d{10}$/, { message: text.postal }),
  address: z
    .string({ message: text.address })
    .trim()
    .min(10, { message: text.address })
    .max(300, { message: text.address }),
});

export const paymentResultSchema = z.object({
  outcome: z.enum(["success", "failure"], { message: text.outcome }),
});

export type AddressInput = z.infer<typeof addressSchema>;

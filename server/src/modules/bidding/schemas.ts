import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

const MAX_MONEY = 999_999_999_999;
const amountMessage = "مبلغ پیشنهاد باید عددی صحیح و مثبت باشد.";

export const placeBidSchema = z.object({
  amount: z
    .number({ message: amountMessage })
    .int({ message: amountMessage })
    .min(1, { message: amountMessage })
    .max(MAX_MONEY, { message: amountMessage }),
});

export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,100}$/;

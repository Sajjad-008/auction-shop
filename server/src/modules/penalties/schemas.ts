import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

const reasonText = "دلیل بخشودگی باید بین ۳ تا ۳۰۰ حرف باشد.";

export const waiveSchema = z.object({
  reason: z
    .string({ message: reasonText })
    .trim()
    .min(3, { message: reasonText })
    .max(300, { message: reasonText }),
});

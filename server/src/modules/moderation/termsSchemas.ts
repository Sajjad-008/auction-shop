import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

export const TERM_KINDS = [
  "weapons",
  "drugs",
  "adult",
  "illegal",
  "weak",
] as const;

const kindText = "نوع عبارت معتبر نیست.";
const termText = "عبارت باید بین ۲ تا ۶۰ حرف باشد.";

export const addTermSchema = z.object({
  kind: z.enum(TERM_KINDS, { message: kindText }),
  term: z
    .string({ message: termText })
    .trim()
    .min(2, { message: termText })
    .max(60, { message: termText }),
});

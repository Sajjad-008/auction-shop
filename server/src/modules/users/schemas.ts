import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

const reasonText = "دلیل مسدودسازی باید بین ۳ تا ۳۰۰ حرف باشد.";

export const suspendSchema = z.object({
  reason: z
    .string({ message: reasonText })
    .trim()
    .min(3, { message: reasonText })
    .max(300, { message: reasonText }),
});

export const userListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{1,29}$/)
    .optional(),
  status: z.enum(["active", "suspended"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;

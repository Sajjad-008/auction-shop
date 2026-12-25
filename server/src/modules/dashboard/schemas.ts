import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

export const orderListQuerySchema = z.object({
  status: z
    .string()
    .trim()
    .regex(/^[a-z_]{2,30}$/)
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

export const ROLE_KEY_PATTERN = /^[a-z][a-z0-9_]{1,29}$/;

const text = {
  key: "شناسه‌ی نقش باید با حرف کوچک انگلیسی شروع شود و فقط حروف کوچک، عدد و زیرخط داشته باشد (۲ تا ۳۰ نویسه).",
  name: "نام نقش باید بین ۲ تا ۴۰ حرف باشد.",
  description: "توضیح نقش حداکثر ۲۰۰ حرف می‌تواند باشد.",
  permissions: "فهرست مجوزها معتبر نیست.",
  empty: "حداقل یک فیلد را برای تغییر ارسال کنید.",
};

const name = z
  .string({ message: text.name })
  .trim()
  .min(2, { message: text.name })
  .max(40, { message: text.name });
const description = z
  .string({ message: text.description })
  .trim()
  .max(200, { message: text.description });
const permissionList = z
  .array(z.string().min(1).max(60), { message: text.permissions })
  .max(100, { message: text.permissions });

export const createRoleSchema = z.object({
  key: z
    .string({ message: text.key })
    .trim()
    .regex(ROLE_KEY_PATTERN, { message: text.key }),
  name,
  description: description.optional(),
  permissions: permissionList.default([]),
});

export const updateRoleSchema = z
  .object({
    name: name.optional(),
    description: description.optional(),
    isActive: z.boolean().optional(),
    permissions: permissionList.optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: text.empty,
  });

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const text = {
  name: "نام دسته‌بندی باید بین ۲ تا ۶۰ حرف باشد.",
  slug: "شناسه فقط شامل حروف کوچک انگلیسی، عدد و خط تیره است (۲ تا ۴۰ نویسه).",
  active: "وضعیت فعال بودن باید درست یا نادرست باشد.",
  position: "ترتیب باید عددی صحیح بین ۰ تا ۱۰٬۰۰۰ باشد.",
  empty: "حداقل یک فیلد را برای تغییر ارسال کنید.",
};

const name = z
  .string({ message: text.name })
  .trim()
  .min(2, { message: text.name })
  .max(60, { message: text.name });

const slug = z
  .string({ message: text.slug })
  .trim()
  .min(2, { message: text.slug })
  .max(40, { message: text.slug })
  .regex(SLUG_PATTERN, { message: text.slug });

export const createCategorySchema = z.object({
  name,
  slug: slug.optional(),
  parentSlug: slug.nullable().optional(),
});

export const updateCategorySchema = z
  .object({
    name: name.optional(),
    isActive: z.boolean({ message: text.active }).optional(),
    position: z
      .number({ message: text.position })
      .int({ message: text.position })
      .min(0, { message: text.position })
      .max(10_000, { message: text.position })
      .optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: text.empty,
  });

export const moveCategorySchema = z.object({ parentSlug: slug.nullable() });

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

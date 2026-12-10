import { z } from "zod";
import { AppError, messages } from "../../errors.js";

const text = {
  nameRequired: "نام و نام خانوادگی را وارد کنید.",
  nameLength: "نام باید بین ۳ تا ۸۰ حرف باشد.",
  emailRequired: "ایمیل را وارد کنید.",
  emailInvalid: "ایمیل معتبر نیست.",
  passwordRequired: "رمز عبور را وارد کنید.",
  passwordLength: "رمز عبور باید بین ۸ تا ۱۲۸ کاراکتر باشد.",
  roleInvalid: "نوع حساب باید خریدار یا فروشنده باشد.",
};

export const registerSchema = z.object({
  name: z
    .string({ message: text.nameRequired })
    .trim()
    .min(3, { message: text.nameLength })
    .max(80, { message: text.nameLength }),
  email: z
    .string({ message: text.emailRequired })
    .trim()
    .toLowerCase()
    .max(254, { message: text.emailInvalid })
    .regex(/^\S+@\S+\.\S+$/, { message: text.emailInvalid }),
  password: z
    .string({ message: text.passwordRequired })
    .min(8, { message: text.passwordLength })
    .max(128, { message: text.passwordLength }),
  role: z.enum(["buyer", "seller"], { message: text.roleInvalid }),
});

export const loginSchema = z.object({
  email: z
    .string({ message: text.emailRequired })
    .trim()
    .toLowerCase()
    .min(1, { message: text.emailRequired }),
  password: z
    .string({ message: text.passwordRequired })
    .min(1, { message: text.passwordRequired })
    .max(128, { message: text.passwordLength }),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const parseWith = <T>(schema: z.ZodType<T>, data: unknown): T => {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!(key in fields))
      fields[key] = key === "_form" ? messages.validation : issue.message;
  }
  throw new AppError(422, "VALIDATION_ERROR", messages.validation, fields);
};

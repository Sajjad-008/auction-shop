import { z } from "zod";

export { parseWith } from "../identity/schemas.js";

export const TICKET_CATEGORIES = [
  "technical",
  "auction",
  "account",
  "other",
] as const;

const text = {
  category: "دسته‌بندی تیکت معتبر نیست.",
  title: "عنوان باید بین ۵ تا ۱۲۰ حرف باشد.",
  message: "متن پیام باید بین ۱۰ تا ۲۰۰۰ حرف باشد.",
  reply: "متن پیام باید بین ۲ تا ۲۰۰۰ حرف باشد.",
  status: "وضعیت تیکت معتبر نیست.",
};

export const createTicketSchema = z.object({
  category: z.enum(TICKET_CATEGORIES, { message: text.category }),
  title: z
    .string({ message: text.title })
    .trim()
    .min(5, { message: text.title })
    .max(120, { message: text.title }),
  message: z
    .string({ message: text.message })
    .trim()
    .min(10, { message: text.message })
    .max(2000, { message: text.message }),
});

export const replySchema = z.object({
  text: z
    .string({ message: text.reply })
    .trim()
    .min(2, { message: text.reply })
    .max(2000, { message: text.reply }),
});

export const statusSchema = z.object({
  status: z.enum(["open", "closed"], { message: text.status }),
});

export const statusFilterSchema = z.object({
  status: z
    .enum(["open", "answered", "closed"], { message: text.status })
    .optional(),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;

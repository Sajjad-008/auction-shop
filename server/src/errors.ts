import type { Response } from "express";

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export interface ErrorBody {
  code: string;
  message: string;
  requestId: string;
  fields?: Record<string, string>;
}

export const messages = {
  notFound: "مسیر درخواستی یافت نشد.",
  invalidJson: "بدنه‌ی درخواست معتبر نیست.",
  payloadTooLarge: "حجم درخواست بیش از حد مجاز است.",
  internal: "خطایی در سرور رخ داد. لطفاً بعداً دوباره تلاش کنید.",
  validation: "اطلاعات واردشده معتبر نیست.",
  unauthenticated: "برای ادامه باید وارد حساب کاربری شوید.",
  forbidden: "دسترسی به این بخش مجاز نیست.",
  tooManyRequests:
    "تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.",
  originNotAllowed: "درخواست از این مبدأ پذیرفته نمی‌شود.",
  emailTaken: "این ایمیل پیش‌تر ثبت‌نام شده است.",
  invalidCredentials: "ایمیل یا رمز عبور نادرست است.",
  suspended:
    "حساب کاربری شما مسدود شده است. برای پیگیری با پشتیبانی تماس بگیرید.",
  auctionNotFound: "مزایده‌ای با این شناسه یافت نشد.",
  auctionHasBids: "مزایده‌ای که پیشنهاد دارد قابل حذف نیست.",
  invalidImage: "فقط تصویر JPEG، PNG یا WebP پذیرفته می‌شود.",
  invalidState: "وضعیت فعلی مزایده اجازه‌ی این کار را نمی‌دهد.",
  categoryUnknown: "دسته‌بندی انتخاب‌شده معتبر نیست.",
  moderationUnavailable:
    "بررسی خودکار در دسترس نبود؛ مزایده برای بررسی مدیر ارسال شد.",
};

export const sendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
): void => {
  const requestId =
    typeof res.locals.requestId === "string" ? res.locals.requestId : "unknown";
  const body: ErrorBody = {
    code,
    message,
    requestId,
    ...(fields ? { fields } : {}),
  };
  res.status(status).json(body);
};

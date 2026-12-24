import type { Response } from "express";

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

export interface ErrorBody {
  code: string;
  message: string;
  requestId: string;
  fields?: Record<string, string>;
  details?: Record<string, unknown>;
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
  auctionEnded: "زمان این مزایده به پایان رسیده است.",
  alreadyHighest: "پیشنهاد شما هم‌اکنون بالاترین پیشنهاد است.",
  roleNotAllowed: "تنها حساب خریدار می‌تواند پیشنهاد ثبت کند.",
  idempotencyInvalid:
    "کلید یکتای درخواست (Idempotency-Key) الزامی است و باید ۸ تا ۱۰۰ نویسه‌ی معتبر داشته باشد.",
  keyReused: "این کلید قبلاً برای درخواست دیگری استفاده شده است.",
  settlementNotFound: "سفارش مورد نظر یافت نشد.",
  paymentNotFound: "پرداخت مورد نظر یافت نشد.",
  addressRequired: "ابتدا نشانی ارسال را ثبت کنید.",
  deadlinePassed: "مهلت پرداخت این سفارش به پایان رسیده است.",
  alreadyPaid: "این سفارش پیش‌تر پرداخت شده است.",
  paymentClosed: "این پرداخت دیگر قابل تغییر نیست.",
  paymentPending: "نتیجه‌ی پرداخت هنوز مشخص نشده است.",
  penaltyNotFound: "جریمه‌ی مورد نظر یافت نشد.",
  fineUnpaid: "تا پرداخت جریمه‌ی عدم پرداخت، امکان ثبت پیشنهاد وجود ندارد.",
  bidderBarred: "شما به‌دلیل عدم پرداخت، از این مزایده محروم شده‌اید.",
  suspendedUserNotFound: "حساب مسدودشده‌ای با این شناسه یافت نشد.",
  categoryNotFound: "دسته‌بندی مورد نظر یافت نشد.",
  categorySlugTaken: "این شناسه‌ی دسته‌بندی قبلاً استفاده شده است.",
  categoryTooDeep: "عمق دسته‌بندی‌ها نمی‌تواند از ۴ سطح بیشتر شود.",
  categoryCycle: "یک دسته‌بندی را نمی‌توان به زیرمجموعه‌ی خودش منتقل کرد.",
  categoryNotEmpty: "دسته‌بندی‌ای که زیرمجموعه یا مزایده دارد قابل حذف نیست.",
  categoryNotLeaf:
    "این دسته‌بندی زیرمجموعه دارد؛ دسته‌ی دقیق‌تر را انتخاب کنید.",
  aiInvalid: "پاسخ بررسی خودکار معتبر نبود؛ مزایده برای بررسی مدیر ارسال شد.",
  ticketNotFound: "تیکت مورد نظر یافت نشد.",
  messageNotFound: "پیام مورد نظر یافت نشد.",
  ticketClosed: "این تیکت بسته شده است. برای ادامه، آن را دوباره باز کنید.",
  tooManyImages: "هر پیام حداکثر دو تصویر می‌تواند داشته باشد.",
  tooManyAuctionImages: "هر مزایده حداکثر ۶ تصویر می‌تواند داشته باشد.",
  imageNotFound: "تصویر مورد نظر یافت نشد.",
  notificationNotFound: "اعلان مورد نظر یافت نشد.",
  userNotFound: "کاربر مورد نظر یافت نشد.",
  cannotSuspendSelf: "نمی‌توانید حساب خودتان را مسدود کنید.",
  cannotSuspendAdmin: "حساب مدیر سامانه قابل مسدود شدن نیست.",
  imageBlocked:
    "این تصویر پیش‌تر به‌دلیل نقض قوانین رد شده است و پذیرفته نمی‌شود.",
  imageNeedsReview:
    "تصویر برای بررسی به مدیر ارسال شد و پس از تأیید نمایش داده می‌شود.",
  editLocked: "پس از ثبت پیشنهاد فقط توضیحات مزایده قابل ویرایش است.",
  editRejected: "متن ویرایش‌شده با قوانین سایت سازگار نیست.",
  editNeedsReview:
    "متن ویرایش‌شده برای تأیید نیاز به بررسی دارد؛ عبارت‌های مبهم را اصلاح کنید یا از پشتیبانی کمک بگیرید.",
  termExists: "این عبارت قبلاً ثبت شده است.",
  termNotFound: "عبارت مورد نظر یافت نشد.",
  roleNotFound: "نقش مورد نظر یافت نشد.",
  roleKeyTaken: "این شناسه‌ی نقش قبلاً استفاده شده است.",
  roleLocked: "مجوزها و وضعیت نقش «مدیر سامانه» قابل تغییر نیست.",
  roleSystem: "نقش‌های سامانه قابل حذف نیستند.",
  roleInUse:
    "نقشی که به کاربران اختصاص داده شده قابل حذف نیست؛ ابتدا آن را از کاربران بگیرید.",
  roleInactive: "نقش غیرفعال قابل اختصاص نیست.",
  roleAlreadyAssigned: "این نقش از قبل به کاربر اختصاص داده شده است.",
  roleNotAssigned: "این نقش به کاربر اختصاص داده نشده است.",
  cannotModifySelf: "نمی‌توانید نقش‌های خودتان را تغییر دهید.",
  lastAdmin: "این کاربر آخرین مدیر فعال سامانه است و نقش او قابل لغو نیست.",
  adminRoleRestricted:
    "اختصاص یا لغو نقش مدیر سامانه فقط توسط مدیر سامانه ممکن است.",
  unknownPermissions: "یک یا چند مجوز معتبر نیست.",
};

export const sendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
  details?: Record<string, unknown>,
): void => {
  const requestId =
    typeof res.locals.requestId === "string" ? res.locals.requestId : "unknown";
  const body: ErrorBody = {
    code,
    message,
    requestId,
    ...(fields ? { fields } : {}),
    ...(details ? { details } : {}),
  };
  res.status(status).json(body);
};

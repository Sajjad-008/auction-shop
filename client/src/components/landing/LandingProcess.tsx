import {
  CreditCard,
  Gavel,
  PackageCheck,
  Trophy,
  Truck,
  UserPlus,
} from "lucide-react";

const steps = [
  {
    icon: UserPlus,
    title: "ثبت‌نام و انتخاب",
    text: "حساب خریدار یا فروشنده بسازید و مزایده‌ها را در دسته‌بندی‌های درختی پیدا کنید.",
  },
  {
    icon: Gavel,
    title: "ثبت پیشنهاد",
    text: "مبلغی برابر یا بیشتر از حداقل پیشنهاد بدهید؛ شمارش معکوس زنده‌ی پایان مزایده را می‌بینید.",
  },
  {
    icon: Trophy,
    title: "برنده شدن",
    text: "اگر در پایان مزایده بالاترین پیشنهاد با شما باشد، برنده‌ی مزایده می‌شوید.",
  },
  {
    icon: CreditCard,
    title: "نشانی و پرداخت",
    text: "تا ۴۸ ساعت فرصت دارید نشانی ارسال را ثبت کنید و هزینه را بپردازید.",
  },
  {
    icon: Truck,
    title: "ارسال کالا",
    text: "فروشنده فقط پس از پرداخت، نشانی شما را می‌بیند و کالا را ارسال می‌کند.",
  },
  {
    icon: PackageCheck,
    title: "تأیید دریافت",
    text: "پس از دریافت کالا، آن را تأیید کنید تا خرید تکمیل شود.",
  },
];

export default function LandingProcess() {
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12"
    >
      <div className="mb-8 space-y-2 text-center">
        <h2 id="how-title" className="text-2xl font-bold sm:text-3xl">
          از پیشنهاد تا دریافت کالا
        </h2>
        <p className="mx-auto max-w-2xl text-muted">
          مسیر یک خرید در اوج‌بها از اولین پیشنهاد تا تأیید دریافت کالا.
        </p>
      </div>

      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="flex gap-4 rounded-2xl border border-line bg-surface p-5"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <step.icon size={22} aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h3 className="font-bold">
                <span className="text-primary">
                  {(index + 1).toLocaleString("fa-IR")}.{" "}
                </span>
                {step.title}
              </h3>
              <p className="text-sm leading-7 text-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

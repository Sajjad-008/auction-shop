import { Link } from "react-router-dom";
import {
  EyeOff,
  Info,
  ListTree,
  RefreshCw,
  Scale,
  ShieldCheck,
} from "lucide-react";

const rules = [
  {
    icon: ShieldCheck,
    title: "بررسی محتوای مزایده‌ها",
    text: "هر مزایده‌ی تازه پیش از انتشار به‌صورت خودکار بررسی می‌شود. کالاهای ممنوع مانند سلاح، مواد مخدر و محتوای نامناسب رد می‌شوند و موارد مشکوک را مدیر بررسی می‌کند.",
  },
  {
    icon: Scale,
    title: "جریمه‌ی عدم پرداخت",
    text: "اگر برنده تا ۴۸ ساعت پس از پایان مزایده نشانی و پرداخت را تکمیل نکند، ۱۰٪ مبلغ برد (در بار دوم ۲۰٪) جریمه می‌شود. تا پرداخت جریمه، ثبت پیشنهاد در همه‌ی مزایده‌ها ممکن نیست و در بار سوم حساب تا بررسی مدیر مسدود می‌شود.",
  },
  {
    icon: RefreshCw,
    title: "باز شدن دوباره‌ی مزایده",
    text: "پیشنهادهای برنده‌ی متخلف باطل می‌شود و مزایده با بالاترین پیشنهاد باقی‌مانده، تا دو بار و هر بار ۲۴ ساعت، دوباره باز می‌شود. متخلف از آن مزایده کنار گذاشته می‌شود.",
  },
  {
    icon: EyeOff,
    title: "حفظ حریم خصوصی",
    text: "نام پیشنهاددهندگان نیمه‌پنهان نمایش داده می‌شود. نشانی ارسال ۷۲ ساعت پس از ثبت ارسال پاک می‌شود و مزایده‌ی پرداخت‌شده ۷۲ ساعت پس از پرداخت از فهرست عمومی کنار می‌رود.",
  },
  {
    icon: Info,
    title: "درگاه نمایشی",
    text: "در این نسخه پرداخت‌ها و جریمه‌ها از طریق یک درگاه نمایشی انجام می‌شود و هیچ مبلغ واقعی کسر نمی‌شود.",
  },
];

export default function LandingRules() {
  return (
    <section
      aria-labelledby="rules-title"
      className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12"
    >
      <div className="mb-8 space-y-2 text-center">
        <h2 id="rules-title" className="text-2xl font-bold sm:text-3xl">
          قوانین و تضمین‌ها
        </h2>
        <p className="mx-auto max-w-2xl text-muted">
          برای اینکه مزایده‌ها منصفانه و امن بمانند، این قواعد برای همه‌ی
          کاربران یکسان اجرا می‌شود.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rules.map((rule) => (
          <article
            key={rule.title}
            className="space-y-2 rounded-2xl border border-line bg-surface p-5"
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <rule.icon size={22} aria-hidden="true" />
            </span>
            <h3 className="font-bold">{rule.title}</h3>
            <p className="text-sm leading-7 text-muted">{rule.text}</p>
          </article>
        ))}

        <article className="space-y-2 rounded-2xl border border-line bg-surface p-5">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <ListTree size={22} aria-hidden="true" />
          </span>
          <h3 className="font-bold">دسته‌بندی درختی</h3>
          <p className="text-sm leading-7 text-muted">
            مزایده‌ها در دسته‌ها و زیردسته‌های تودرتو سازمان‌دهی شده‌اند و
            دسته‌بندی‌ها همواره گسترش می‌یابند.
          </p>
          <Link
            to="/auctions?view=tree"
            className="inline-block text-sm font-bold text-primary hover:underline"
          >
            مشاهده‌ی نمای درختی
          </Link>
        </article>
      </div>
    </section>
  );
}

import type { NotificationType } from "../../db/types.js";

export interface Template {
  type: NotificationType;
  title: string;
  text: string;
  link: string;
}

const toman = (amount: number): string =>
  `${amount.toLocaleString("fa-IR")} تومان`;

export const templates = {
  bidPlaced: (p: {
    auctionId: number;
    title: string;
    amount: number;
  }): Template => ({
    type: "bid",
    title: "پیشنهاد شما ثبت شد",
    text: `پیشنهاد ${toman(p.amount)} برای «${p.title}» ثبت شد.`,
    link: `/auction/${p.auctionId}`,
  }),
  outbid: (p: {
    auctionId: number;
    title: string;
    amount: number;
  }): Template => ({
    type: "outbid",
    title: "پیشنهاد بالاتری ثبت شد",
    text: `پیشنهاد جدیدی به مبلغ ${toman(p.amount)} برای «${p.title}» ثبت شد و پیشنهاد شما دیگر بالاترین نیست.`,
    link: `/auction/${p.auctionId}`,
  }),
  won: (p: {
    settlementId: number;
    title: string;
    amount: number;
  }): Template => ({
    type: "won",
    title: "شما برنده شدید",
    text: `شما برنده‌ی «${p.title}» با مبلغ ${toman(p.amount)} شدید. تا پایان مهلت پرداخت، نشانی ارسال را ثبت و هزینه را پرداخت کنید.`,
    link: `/settlements/${p.settlementId}`,
  }),
  soldToWinner: (p: { title: string; amount: number }): Template => ({
    type: "system",
    title: "مزایده‌ی شما برنده دارد",
    text: `«${p.title}» با مبلغ ${toman(p.amount)} به پایان رسید. پس از پرداخت خریدار می‌توانید کالا را ارسال کنید.`,
    link: "/seller/orders",
  }),
  paid: (p: { title: string }): Template => ({
    type: "system",
    title: "پرداخت انجام شد",
    text: `خریدار هزینه‌ی «${p.title}» را پرداخت کرد. نشانی ارسال را ببینید و کالا را ارسال کنید.`,
    link: "/seller/orders",
  }),
  shipped: (p: { settlementId: number; title: string }): Template => ({
    type: "system",
    title: "کالا ارسال شد",
    text: `فروشنده «${p.title}» را ارسال کرد. پس از دریافت، آن را تأیید کنید.`,
    link: `/settlements/${p.settlementId}`,
  }),
  defaultedWinner: (p: { title: string; fine: number }): Template => ({
    type: "system",
    title: "جریمه‌ی عدم پرداخت",
    text: `مهلت پرداخت «${p.title}» به پایان رسید. جریمه‌ی ${toman(p.fine)} برای شما ثبت شد؛ تا پرداخت آن امکان ثبت پیشنهاد ندارید.`,
    link: "/penalties",
  }),
  defaultedSeller: (p: { title: string; reopened: boolean }): Template => ({
    type: "system",
    title: "خریدار پرداخت نکرد",
    text: `برنده‌ی «${p.title}» در مهلت مقرر پرداخت نکرد${p.reopened ? " و مزایده دوباره باز شد" : ""}.`,
    link: "/seller/auctions",
  }),
  penaltyWaived: (p: { title: string }): Template => ({
    type: "system",
    title: "جریمه‌ی شما بخشوده شد",
    text: `جریمه‌ی مربوط به «${p.title}» توسط مدیر بخشوده شد و می‌توانید دوباره پیشنهاد بدهید.`,
    link: "/penalties",
  }),
  reviewApproved: (p: { auctionId: number; title: string }): Template => ({
    type: "system",
    title: "مزایده‌ی شما منتشر شد",
    text: `«${p.title}» بررسی شد و اکنون برای همه نمایش داده می‌شود.`,
    link: `/auction/${p.auctionId}`,
  }),
  reviewPending: (p: { title: string }): Template => ({
    type: "system",
    title: "مزایده در انتظار بررسی مدیر است",
    text: `«${p.title}» برای بررسی بیشتر به مدیر ارسال شد؛ پس از تأیید منتشر می‌شود.`,
    link: "/seller/auctions",
  }),
  reviewRejected: (p: { title: string; reason: string | null }): Template => ({
    type: "system",
    title: "مزایده‌ی شما رد شد",
    text: `«${p.title}» منتشر نشد.${p.reason ? ` دلیل: ${p.reason}` : ""}`,
    link: "/seller/auctions",
  }),
  supportReply: (p: { ticketId: number; title: string }): Template => ({
    type: "support",
    title: "پاسخ پشتیبانی",
    text: `به تیکت «${p.title}» پاسخ داده شد.`,
    link: `/support/${p.ticketId}`,
  }),
  endingSoon: (p: { auctionId: number; title: string }): Template => ({
    type: "ending",
    title: "مزایده در آستانه‌ی پایان است",
    text: `کمتر از ۲ ساعت تا پایان «${p.title}» مانده است.`,
    link: `/auction/${p.auctionId}`,
  }),
  imageRejected: (p: {
    auctionId: number;
    title: string;
    reason: string | null;
  }): Template => ({
    type: "system",
    title: "تصویر مزایده رد شد",
    text: `یکی از تصویرهای «${p.title}» پذیرفته نشد و نمایش داده نمی‌شود.${p.reason ? ` دلیل: ${p.reason}` : ""}`,
    link: `/seller/edit/${p.auctionId}`,
  }),
  auctionRemoved: (p: { title: string; reason: string }): Template => ({
    type: "system",
    title: "مزایده‌ی شما برداشته شد",
    text: `«${p.title}» توسط مدیر برداشته شد. دلیل: ${p.reason}`,
    link: "/seller/auctions",
  }),
  auctionCancelled: (p: { title: string }): Template => ({
    type: "system",
    title: "مزایده لغو شد",
    text: `مزایده‌ی «${p.title}» که در آن پیشنهاد داده بودید، به‌دلیل نقض قوانین برداشته شد.`,
    link: "/my-bids",
  }),
};

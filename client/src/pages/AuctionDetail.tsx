import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { getAuction } from "../api/auctions";
import { ApiError } from "../api/client";
import AuctionGallery from "../components/auction/AuctionGallery";
import ImageReviewNotice from "../components/auction/ImageReviewNotice";
import BidForm from "../components/auction/BidForm";
import BidHistory from "../components/auction/BidHistory";
import CountdownTimer from "../components/auction/CountdownTimer";
import FavoriteButton from "../components/auction/FavoriteButton";
import PriceChart from "../components/auction/PriceChart";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import { formatToman, getCurrentPrice, isEnded } from "../utils/auction";
import type { AuctionDetail as AuctionDetailData, MyStatus } from "../types";

const POLL_MS = 15_000;

const myStatusText: Record<MyStatus, { text: string; cls: string }> = {
  leading: {
    text: "بالاترین پیشنهاد در حال حاضر با شماست.",
    cls: "bg-success-soft text-success",
  },
  outbid: {
    text: "پیشنهاد بالاتری ثبت شده است. می‌توانید دوباره پیشنهاد دهید.",
    cls: "bg-danger-soft text-danger",
  },
  won: {
    text: "تبریک! برنده‌ی این مزایده شدید.",
    cls: "bg-success-soft text-success",
  },
  lost: {
    text: "در این مزایده برنده نشدید.",
    cls: "bg-line text-muted",
  },
};

const reviewNote = (a: AuctionDetailData): string | null => {
  if (a.status === "pending_review") {
    return "این مزایده در انتظار بررسی مدیر است و هنوز برای عموم نمایش داده نمی‌شود.";
  }
  if (a.status === "rejected") {
    return `این مزایده رد شده است.${a.reviewReason ? ` دلیل: ${a.reviewReason}` : ""}`;
  }
  return null;
};

export default function AuctionDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi(
    (signal) => getAuction(id ?? "", signal),
    [id],
  );

  useEffect(() => {
    if (!data || data.status !== "running" || isEnded(data)) return;
    const timer = setInterval(reload, POLL_MS);
    return () => clearInterval(timer);
  }, [data, reload]);

  if (loading && !data) return <Loading />;

  if (!data) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <div className="space-y-3 rounded-2xl border border-line bg-surface py-16 text-center">
          <p className="text-muted">این مزایده یافت نشد.</p>
          <Link
            to="/auctions"
            className="font-bold text-primary hover:underline"
          >
            بازگشت به مزایده‌ها
          </Link>
        </div>
      );
    }
    return (
      <ErrorBlock
        error={error ?? new Error("خطایی رخ داد.")}
        onRetry={reload}
      />
    );
  }

  const ended = isEnded(data);
  const running = data.status === "running";
  const note = reviewNote(data);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="space-y-6">
        <section className="space-y-3">
          <h2 className="text-xl font-bold">نمودار تغییرات قیمت</h2>
          <PriceChart auction={data} />
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-bold">تاریخچه پیشنهادها</h2>
          <BidHistory bids={data.bids} />
        </section>

        <section className="space-y-2 rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-lg font-bold">توضیحات</h2>
          <p className="whitespace-pre-line leading-8 text-muted">
            {data.description}
          </p>
        </section>
      </div>

      <section className="h-fit space-y-4 rounded-2xl border border-line bg-surface p-5">
        <AuctionGallery images={data.images} title={data.title} />

        {data.isOwner && <ImageReviewNotice statuses={data.imageStatuses} />}

        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{data.title}</h1>
            {data.editedAt && <p className="text-xs text-muted">ویرایش‌شده</p>}
          </div>

          <FavoriteButton
            auctionId={data.id}
            className="shrink-0 rounded-full border border-line p-2"
          />
        </div>

        {running && !ended && data.endAt && (
          <CountdownTimer endAt={data.endAt} />
        )}

        <div className="space-y-1 rounded-xl bg-primary-soft p-4">
          <p className="text-sm text-muted">
            {ended ? "قیمت نهایی" : "قیمت فعلی"}
          </p>
          <p className="text-2xl font-bold text-primary">
            {formatToman(getCurrentPrice(data))}
          </p>
          <p className="text-xs text-muted">
            {data.bidCount.toLocaleString("fa-IR")} پیشنهاد ثبت شده
          </p>
        </div>

        {note && (
          <p
            role="status"
            className="rounded-xl bg-primary-soft px-4 py-3 text-sm font-medium text-primary"
          >
            {note}
          </p>
        )}

        {data.round > 1 && (
          <p
            role="status"
            className="rounded-xl bg-primary-soft px-4 py-3 text-sm font-medium text-primary"
          >
            این مزایده به‌دلیل عدم پرداخت برنده‌ی قبلی دوباره باز شده است (دور{" "}
            {data.round.toLocaleString("fa-IR")}).
          </p>
        )}

        {data.myStatus && (
          <p
            className={`rounded-xl px-4 py-3 text-sm font-medium ${myStatusText[data.myStatus].cls}`}
          >
            {myStatusText[data.myStatus].text}
          </p>
        )}

        {data.myStatus === "won" && (
          <Link
            to="/settlements"
            className="block rounded-xl bg-btn py-3 text-center font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
          >
            تکمیل خرید و پرداخت
          </Link>
        )}

        {running && <BidForm auction={data} onPlaced={reload} />}
      </section>
    </div>
  );
}

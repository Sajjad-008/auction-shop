import { useState } from "react";
import { Link } from "react-router-dom";
import { listMyBids } from "../api/auctions";
import AuctionImage from "../components/auction/AuctionImage";
import CountdownTimer from "../components/auction/CountdownTimer";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import useAppContext from "../hooks/useAppContext";
import { formatToman } from "../utils/auction";
import type { MyBidItem, MyStatus } from "../types";

const statusMeta: Record<MyStatus, { label: string; cls: string }> = {
  leading: {
    label: "بالاترین پیشنهاد با شماست",
    cls: "bg-success-soft text-success",
  },
  outbid: {
    label: "پیشنهاد بالاتری ثبت شده",
    cls: "bg-danger-soft text-danger",
  },
  won: {
    label: "برنده شدید",
    cls: "bg-success-soft text-success",
  },
  lost: {
    label: "برنده نشدید",
    cls: "bg-line text-muted",
  },
};

const tabs: { key: string; label: string; test: (i: MyBidItem) => boolean }[] =
  [
    { key: "all", label: "همه", test: () => true },
    {
      key: "active",
      label: "در جریان",
      test: (i) => i.status === "leading" || i.status === "outbid",
    },
    { key: "won", label: "برنده‌شده", test: (i) => i.status === "won" },
    { key: "lost", label: "برنده‌نشده", test: (i) => i.status === "lost" },
  ];

export default function MyBids() {
  const { user } = useAppContext();
  const [tab, setTab] = useState("all");
  const { data, error, loading, reload } = useApi(
    async (signal) => (user ? listMyBids(signal) : []),
    [user?.email],
  );

  if (!user) {
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-surface py-16 text-center">
        <p className="text-muted">
          برای دیدن پیشنهادهای خود وارد حساب کاربری شوید.
        </p>
        <Link
          to="/login"
          state={{ from: "/my-bids" }}
          className="font-bold text-primary hover:underline"
        >
          ورود به حساب
        </Link>
      </div>
    );
  }

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data ?? [];
  const test = tabs.find((t) => t.key === tab)!.test;
  const list = items.filter(test);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={`rounded-full border px-4 py-2 text-sm transition-colors ${
              tab === t.key
                ? "border-transparent bg-primary-soft font-bold text-primary"
                : "border-line bg-surface hover:bg-hover active:bg-primary-soft"
            }`}
          >
            {t.label} ({items.filter(t.test).length.toLocaleString("fa-IR")})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-line bg-surface py-16 text-center">
          <p className="text-muted">در این بخش پیشنهادی ندارید.</p>
          <Link
            to="/auctions"
            className="font-bold text-primary hover:underline"
          >
            مشاهده‌ی مزایده‌ها
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((item) => {
            const meta = statusMeta[item.status];
            const running =
              item.status === "leading" || item.status === "outbid";

            return (
              <Link
                key={item.id}
                to={`/auction/${item.id}`}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface p-3 transition-colors hover:bg-hover"
              >
                <AuctionImage
                  src={item.image}
                  alt={item.title}
                  className="h-20 w-20 shrink-0 rounded-xl"
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate font-bold">{item.title}</p>
                  <p className="text-sm text-muted">
                    بالاترین پیشنهاد شما: {formatToman(item.myBestBid)}
                  </p>
                  <p className="text-sm">
                    قیمت فعلی: {formatToman(item.currentPrice)}
                  </p>

                  {item.status === "won" && (
                    <p className="text-xs font-bold text-primary">
                      برای تکمیل خرید به «خریدهای من» بروید.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}
                  >
                    {meta.label}
                  </span>

                  {running && item.endAt && (
                    <CountdownTimer endAt={item.endAt} />
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

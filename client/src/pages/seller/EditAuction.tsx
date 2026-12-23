import { Link, useParams } from "react-router-dom";
import { getAuction } from "../../api/auctions";
import { ApiError } from "../../api/client";
import AuctionForm from "../../components/seller/AuctionForm";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import { useCategories } from "../../hooks/useCategories";
import { isEnded } from "../../utils/auction";
import { leafOptions } from "../../utils/categoryTree";

function Notice({ text }: { text: string }) {
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface py-16 text-center">
      <p className="text-muted">{text}</p>
      <Link
        to="/seller/auctions"
        className="font-bold text-primary hover:underline"
      >
        بازگشت به مزایده‌های من
      </Link>
    </div>
  );
}

export default function EditAuction() {
  const { id } = useParams<{ id: string }>();
  const { categories } = useCategories();
  const { data, error, loading, reload } = useApi(
    (signal) => getAuction(id ?? "", signal),
    [id],
  );

  if (loading && !data) return <Loading />;
  if (!data) {
    if (error instanceof ApiError && error.status === 404)
      return <Notice text="این مزایده یافت نشد." />;
    return (
      <ErrorBlock
        error={error ?? new Error("خطایی رخ داد.")}
        onRetry={reload}
      />
    );
  }
  if (!data.isOwner) return <Notice text="این مزایده یافت نشد." />;

  const rejected = data.status === "rejected";
  const running = data.status === "running";

  if (!rejected && !running)
    return <Notice text="این مزایده در انتظار بررسی است و قابل ویرایش نیست." />;
  if (running && isEnded(data))
    return <Notice text="مزایده‌ی پایان‌یافته قابل ویرایش نیست." />;
  if (running && data.archived)
    return <Notice text="این مزایده بایگانی شده و قابل ویرایش نیست." />;

  // اگر دسته‌ی قبلی دیگر قابل انتخاب نیست (مثلاً دسته‌ی اصلی بوده)، فروشنده باید دوباره انتخاب کند
  const stillValid = leafOptions(categories).some(
    (o) => o.slug === data.category,
  );

  return (
    <div className="space-y-4">
      {rejected && data.reviewReason && (
        <p
          role="status"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          دلیل رد قبلی: {data.reviewReason}
        </p>
      )}
      <AuctionForm
        key={data.id}
        mode="edit"
        kind={running ? "live" : "resubmit"}
        auctionId={data.id}
        bidCount={data.bidCount}
        initialValues={{
          title: data.title,
          category: stillValid ? data.category : "",
          description: data.description,
          startPrice: String(data.startPrice),
          bidStep: String(data.bidStep),
          duration: data.durationMinutes,
        }}
        initialImages={data.images}
        initialImageStatuses={data.imageStatuses}
      />
    </div>
  );
}

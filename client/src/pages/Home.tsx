import { useParams } from "react-router-dom";
import { listAuctions } from "../api/auctions";
import AuctionCard from "../components/auction/AuctionCard";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";

export default function Home() {
  const { key } = useParams<{ key: string }>();
  const { data, error, loading, reload } = useApi(
    (signal) =>
      listAuctions({ category: key, sort: "newest", pageSize: 50 }, signal),
    [key],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const list = data?.items ?? [];
  if (list.length === 0)
    return <p className="text-muted">مزایده‌ای در این بخش نیست.</p>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((a) => (
          <AuctionCard key={a.id} auction={a} />
        ))}
      </div>
      {data && data.total > list.length && (
        <p className="text-center text-sm text-muted">
          {list.length.toLocaleString("fa-IR")} مزایده‌ی اول از{" "}
          {data.total.toLocaleString("fa-IR")} مزایده نمایش داده شده است. برای
          یافتن مورد دیگر از جستجو استفاده کنید.
        </p>
      )}
    </div>
  );
}

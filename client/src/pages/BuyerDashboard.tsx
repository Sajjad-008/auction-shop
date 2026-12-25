import { Link } from "react-router-dom";
import { getBuyerStats } from "../api/stats";
import Breakdown from "../components/ui/Breakdown";
import StatCard from "../components/ui/StatCard";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import { orderStatusLabels } from "../utils/statusLabels";

export default function BuyerDashboard() {
  const { data, error, loading, reload } = useApi(
    (signal) => getBuyerStats(signal),
    [],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          label="پیشنهادهای ثبت‌شده"
          value={data.bidsPlaced}
          to="/my-bids"
        />
        <StatCard
          label="مزایده‌هایی که در صدر هستید"
          value={data.leading}
          to="/my-bids"
        />
        <StatCard
          label="پیشنهاد بالاتر ثبت شد"
          value={data.outbid}
          to="/my-bids"
        />
        <StatCard
          label="علاقه‌مندی‌ها"
          value={data.favorites}
          to="/favorites"
        />
        <StatCard
          label="اعلان‌های خوانده‌نشده"
          value={data.unreadNotifications}
          to="/notifications"
        />
      </div>

      <Breakdown
        title="خریدهای شما"
        items={data.orders}
        labels={orderStatusLabels}
      />

      <div className="flex flex-wrap gap-4 text-sm font-bold text-primary">
        <Link to="/settlements" className="hover:underline">
          خریدهای من
        </Link>
        <Link to="/penalties" className="hover:underline">
          جریمه‌ها
        </Link>
        <Link to="/auctions" className="hover:underline">
          مشاهده‌ی مزایده‌ها
        </Link>
      </div>
    </div>
  );
}

import { getSellerStats } from "../../api/stats";
import BarChart from "../ui/BarChart";
import Breakdown from "../ui/Breakdown";
import StatCard from "../ui/StatCard";
import { ErrorBlock, Loading } from "../ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import { formatToman } from "../../utils/auction";
import { toBars } from "../../utils/chart";
import {
  auctionStatusLabels,
  countOf,
  orderStatusLabels,
} from "../../utils/statusLabels";

export default function SellerStatsPanel() {
  const { data, error, loading, reload } = useApi(
    (signal) => getSellerStats(signal),
    [],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <section aria-label="آمار فروش" className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="مزایده‌های در جریان"
          value={countOf(data.auctions, "running")}
          to="/seller/auctions"
        />
        <StatCard
          label="در انتظار بررسی"
          value={countOf(data.auctions, "pending_review")}
        />
        <StatCard label="ردشده" value={countOf(data.auctions, "rejected")} />
        <StatCard label="مجموع پیشنهادها" value={data.totalBids} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-bold">پیشنهادهای ۷ روز اخیر</h2>
          <BarChart
            title="پیشنهادهای ۷ روز اخیر"
            data={toBars(data.bidsPerDay)}
          />
        </section>
        <div className="space-y-4">
          <Breakdown
            title="مزایده‌ها بر اساس وضعیت"
            items={data.auctions}
            labels={auctionStatusLabels}
          />
          <Breakdown
            title="سفارش‌ها و مبلغ"
            items={data.orders}
            labels={orderStatusLabels}
            money={formatToman}
          />
        </div>
      </div>
    </section>
  );
}

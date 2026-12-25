import { getAdminStats } from "../../api/stats";
import BarChart from "../../components/ui/BarChart";
import Breakdown from "../../components/ui/Breakdown";
import StatCard from "../../components/ui/StatCard";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import useAppContext from "../../hooks/useAppContext";
import { can } from "../../utils/access";
import { formatToman } from "../../utils/auction";
import { toBars } from "../../utils/chart";
import {
  auctionStatusLabels,
  countOf,
  orderStatusLabels,
} from "../../utils/statusLabels";
import { roleLabel } from "../../utils/paths";

export default function AdminDashboard() {
  const { user } = useAppContext();
  const { data, error, loading, reload } = useApi(
    (signal) => getAdminStats(signal),
    [],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;
  if (!data) return null;

  const pendingReview = countOf(data.auctions.byStatus, "pending_review");
  const roleLabels: Record<string, string> = Object.fromEntries(
    data.users.byRole.map((r) => [r.key, roleLabel(r.key)]),
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          label="کاربران"
          value={data.users.total}
          hint={`${data.users.suspended.toLocaleString("fa-IR")} مسدود`}
        />
        <StatCard label="مزایده‌های فعال" value={data.auctions.active} />
        <StatCard
          label="مزایده در انتظار بررسی"
          value={pendingReview}
          to={can(user, "auctions.review") ? "/admin/review" : undefined}
        />
        <StatCard
          label="تصویر در انتظار بررسی"
          value={data.pendingImages}
          to={can(user, "images.review") ? "/admin/images" : undefined}
        />
        <StatCard
          label="سفارش‌ها"
          value={data.orders.reduce((sum, o) => sum + o.n, 0)}
          to={can(user, "orders.view_all") ? "/admin/orders" : undefined}
        />
      </div>

      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <h2 className="font-bold">پیشنهادهای ۷ روز اخیر</h2>
        <BarChart
          title="پیشنهادهای ۷ روز اخیر"
          data={toBars(data.bidsPerDay)}
        />
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Breakdown
          title="مزایده‌ها بر اساس وضعیت"
          items={data.auctions.byStatus}
          labels={auctionStatusLabels}
        />
        <Breakdown
          title="سفارش‌ها بر اساس وضعیت"
          items={data.orders}
          labels={orderStatusLabels}
          money={formatToman}
        />
        <Breakdown
          title="کاربران بر اساس نقش"
          items={data.users.byRole}
          labels={roleLabels}
        />
      </div>
    </div>
  );
}

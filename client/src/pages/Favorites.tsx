import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { getAuction } from "../api/auctions";
import AuctionCard from "../components/auction/AuctionCard";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import useAppContext from "../hooks/useAppContext";

export default function Favorites() {
  const { user, favorites } = useAppContext();

  const { data, error, loading, reload } = useApi(
    async (signal) => {
      const results = await Promise.allSettled(
        favorites.map((id) => getAuction(id, signal)),
      );
      return results.flatMap((r) =>
        r.status === "fulfilled" ? [r.value] : [],
      );
    },
    [favorites.join(",")],
  );

  if (!user) {
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-surface py-16 text-center">
        <p className="text-muted">
          برای استفاده از علاقه‌مندی‌ها وارد حساب کاربری شوید.
        </p>
        <Link
          to="/login"
          state={{ from: "/favorites" }}
          className="font-bold text-primary hover:underline"
        >
          ورود به حساب
        </Link>
      </div>
    );
  }

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const list = data ?? [];

  if (list.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface py-16 text-center">
        <Heart size={40} className="text-muted" />
        <p className="text-muted">
          هنوز مزایده‌ای را به علاقه‌مندی‌ها اضافه نکرده‌اید.
        </p>
        <Link to="/auctions" className="font-bold text-primary hover:underline">
          مشاهده‌ی مزایده‌ها
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((a) => (
        <AuctionCard key={a.id} auction={a} />
      ))}
    </div>
  );
}

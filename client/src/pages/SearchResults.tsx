import { Link, useSearchParams } from "react-router-dom";
import { SearchX } from "lucide-react";

import { listAuctions } from "../api/auctions";
import AuctionCard from "../components/auction/AuctionCard";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";

import useApi from "../hooks/useApi";
import { useCategories } from "../hooks/useCategories";

export default function SearchResults() {
  const [params] = useSearchParams();

  const q = (params.get("q") ?? "").trim();

  const rawCategory = params.get("category") ?? "";
  const category = rawCategory === "all" ? "" : rawCategory;

  const { categories } = useCategories();

  const categoryLabel = categories.find((c) => c.slug === category)?.name;

  const { data, error, loading, reload } = useApi(
    (signal) =>
      listAuctions(
        {
          q,
          category: category || undefined,
          sort: "newest",
          pageSize: 50,
        },
        signal,
      ),
    [q, category],
  );

  if (loading && !data) return <Loading />;

  if (error && !data) {
    return <ErrorBlock error={error} onRetry={reload} />;
  }

  const list = data?.items ?? [];

  return (
    <div className="space-y-4">
      <p className="text-muted">
        {q ? (
          <>
            نتایج جستجو برای «<b>{q}</b>»
          </>
        ) : (
          "همه‌ی مزایده‌ها"
        )}
        {categoryLabel && <> در دسته‌ی {categoryLabel}</>} —{" "}
        {(data?.total ?? 0).toLocaleString("fa-IR")} مورد
      </p>

      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface py-16 text-center">
          <SearchX size={40} className="text-muted" />

          <p className="text-muted">مزایده‌ای با این مشخصات پیدا نشد.</p>

          <Link
            to="/auctions"
            className="font-bold text-primary hover:underline"
          >
            مشاهده‌ی همه‌ی مزایده‌ها
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => (
            <AuctionCard key={a.id} auction={a} />
          ))}
        </div>
      )}
    </div>
  );
}

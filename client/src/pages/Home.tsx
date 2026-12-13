import { Link, useParams, useSearchParams } from "react-router-dom";
import { LayoutGrid, ListTree } from "lucide-react";
import { listAuctions } from "../api/auctions";
import AuctionCard from "../components/auction/AuctionCard";
import AuctionTreeView from "../components/auction/AuctionTreeView";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import { useCategories } from "../hooks/useCategories";
import { getBreadcrumb } from "../utils/categoryTree";

const switchBtn = (active: boolean) =>
  `flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ${
    active
      ? "border-transparent bg-primary-soft font-bold text-primary"
      : "border-line bg-surface hover:bg-hover active:bg-primary-soft"
  }`;

export default function Home() {
  const { key } = useParams<{ key: string }>();
  const [params, setParams] = useSearchParams();
  const { categories } = useCategories();
  const treeView = !key && params.get("view") === "tree";

  const crumbs = key ? getBreadcrumb(categories, key) : [];
  const children = key ? categories.filter((c) => c.parentSlug === key) : [];

  const { data, error, loading, reload } = useApi(
    async (signal) =>
      treeView
        ? undefined
        : listAuctions({ category: key, sort: "newest", pageSize: 50 }, signal),
    [key, treeView],
  );

  const setView = (view: "cards" | "tree") =>
    setParams(view === "tree" ? { view } : {});

  const header = (
    <div className="space-y-3">
      {key && (
        <nav
          aria-label="مسیر دسته‌بندی"
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <Link to="/auctions" className="text-primary hover:underline">
            همه‌ی مزایده‌ها
          </Link>
          {crumbs.map((step, index) => (
            <span key={step.slug} className="flex items-center gap-2">
              <span aria-hidden="true">›</span>
              {index === crumbs.length - 1 ? (
                <span className="font-bold">{step.name}</span>
              ) : (
                <Link
                  to={`/category/${step.slug}`}
                  className="text-primary hover:underline"
                >
                  {step.name}
                </Link>
              )}
            </span>
          ))}
        </nav>
      )}

      {children.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {children.map((child) => (
            <Link
              key={child.slug}
              to={`/category/${child.slug}`}
              className="rounded-full border border-line bg-surface px-4 py-1.5 text-sm transition-colors hover:bg-hover active:bg-primary-soft"
            >
              {child.name} ({child.count.toLocaleString("fa-IR")})
            </Link>
          ))}
        </div>
      )}

      {!key && (
        <div className="flex gap-2" role="group" aria-label="شیوه‌ی نمایش">
          <button
            onClick={() => setView("cards")}
            aria-pressed={!treeView}
            className={switchBtn(!treeView)}
          >
            <LayoutGrid size={16} />
            کارت‌ها
          </button>
          <button
            onClick={() => setView("tree")}
            aria-pressed={treeView}
            className={switchBtn(treeView)}
          >
            <ListTree size={16} />
            نمای درختی
          </button>
        </div>
      )}
    </div>
  );

  if (treeView) {
    return (
      <div className="space-y-4">
        {header}
        <AuctionTreeView categories={categories} />
      </div>
    );
  }

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const list = data?.items ?? [];

  return (
    <div className="space-y-4">
      {header}
      {list.length === 0 ? (
        <p className="text-muted">مزایده‌ای در این بخش نیست.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((a) => (
              <AuctionCard key={a.id} auction={a} />
            ))}
          </div>
          {data && data.total > list.length && (
            <p className="text-center text-sm text-muted">
              {list.length.toLocaleString("fa-IR")} مزایده‌ی اول از{" "}
              {data.total.toLocaleString("fa-IR")} مزایده نمایش داده شده است.
              برای یافتن مورد دیگر از جستجو استفاده کنید.
            </p>
          )}
        </>
      )}
    </div>
  );
}

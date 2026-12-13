import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { listAuctions } from "../../api/auctions";
import { ErrorBlock, Loading } from "../ui/StatusBlocks";
import AuctionImage from "./AuctionImage";
import CountdownTimer from "./CountdownTimer";
import useApi from "../../hooks/useApi";
import { formatToman, isEnded } from "../../utils/auction";
import { buildTree } from "../../utils/categoryTree";
import type { TreeNode } from "../../utils/categoryTree";
import type { Category } from "../../types";

type Node = TreeNode<Category>;

function LeafAuctions({ node }: { node: Node }) {
  const { data, error, loading, reload } = useApi(
    (signal) =>
      listAuctions(
        { category: node.slug, sort: "newest", pageSize: 6 },
        signal,
      ),
    [node.slug],
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBlock error={error} onRetry={reload} />;

  const items = data?.items ?? [];
  if (items.length === 0)
    return <p className="text-sm text-muted">مزایده‌ای در این دسته نیست.</p>;

  return (
    <ul className="space-y-2">
      {items.map((a) => (
        <li key={a.id}>
          <Link
            to={`/auction/${a.id}`}
            className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2 transition-colors hover:bg-hover"
          >
            <AuctionImage
              src={a.image}
              alt={a.title}
              className="h-14 w-14 shrink-0 rounded-lg"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{a.title}</span>
              <span className="block text-sm text-primary">
                {formatToman(a.currentPrice)}
              </span>
            </span>
            {a.endAt && !isEnded(a) && <CountdownTimer endAt={a.endAt} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Branch({ node }: { node: Node }) {
  const [open, setOpen] = useState(false);
  const leaf = node.children.length === 0;

  return (
    <li role="treeitem" aria-expanded={open} aria-selected={false}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`${open ? "بستن" : "باز کردن"} ${node.name}`}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-start transition-colors hover:bg-hover active:bg-primary-soft"
      >
        <span className="flex items-center gap-2 font-bold">
          <ChevronDown
            size={18}
            className={`transition-transform ${open ? "" : "rotate-90"}`}
          />
          {node.name}
        </span>
        <span className="rounded-full bg-hover px-2 text-xs text-muted">
          {node.count.toLocaleString("fa-IR")}
        </span>
      </button>

      {open && (
        <div className="ms-6 mt-2 space-y-2 border-s border-line ps-3">
          {leaf ? (
            <LeafAuctions node={node} />
          ) : (
            <ul role="group" className="space-y-2">
              {node.children.map((child) => (
                <Branch key={child.slug} node={child} />
              ))}
            </ul>
          )}
          <Link
            to={`/category/${node.slug}`}
            className="inline-block text-sm font-bold text-primary hover:underline"
          >
            مشاهده‌ی همه‌ی مزایده‌های {node.name}
          </Link>
        </div>
      )}
    </li>
  );
}

export default function AuctionTreeView({
  categories,
}: {
  categories: Category[];
}) {
  const tree = useMemo(() => buildTree(categories), [categories]);

  if (tree.length === 0)
    return <p className="text-muted">هنوز دسته‌بندی‌ای وجود ندارد.</p>;

  return (
    <ul
      role="tree"
      aria-label="مزایده‌ها به‌تفکیک دسته‌بندی"
      className="space-y-2"
    >
      {tree.map((node) => (
        <Branch key={node.slug} node={node} />
      ))}
    </ul>
  );
}

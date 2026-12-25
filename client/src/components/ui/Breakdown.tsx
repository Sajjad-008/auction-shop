import type { CountItem } from "../../types";
import { labelOf } from "../../utils/statusLabels";

interface Props {
  title: string;
  items: (CountItem & { amount?: number })[];
  labels: Record<string, string>;
  money?: (amount: number) => string;
}

export default function Breakdown({ title, items, labels, money }: Props) {
  return (
    <section className="space-y-2 rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">موردی وجود ندارد.</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span>{labelOf(labels, item.key)}</span>
              <span className="text-muted">
                {item.n.toLocaleString("fa-IR")}
                {money && item.amount !== undefined
                  ? ` • ${money(item.amount)}`
                  : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

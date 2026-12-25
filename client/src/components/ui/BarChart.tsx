interface Props {
  title: string;
  data: { label: string; value: number }[];
}

export default function BarChart({ title, data }: Props) {
  if (data.length === 0) {
    return <p className="text-sm text-muted">داده‌ای برای نمایش نیست.</p>;
  }
  const max = Math.max(...data.map((d) => d.value), 0);

  return (
    <ul aria-label={title} className="flex h-48 items-stretch gap-2">
      {data.map((d) => (
        <li
          key={d.label}
          className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
        >
          <span className="text-xs font-medium">
            {d.value.toLocaleString("fa-IR")}
          </span>
          <div className="flex h-full w-full items-end">
            <div
              data-bar
              className="w-full rounded-t-lg bg-primary transition-all"
              style={{ height: `${max === 0 ? 0 : (d.value / max) * 100}%` }}
            />
          </div>
          <span className="w-full truncate text-center text-xs text-muted">
            {d.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

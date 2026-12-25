import { Link } from "react-router-dom";

interface Props {
  label: string;
  value: number | string;
  hint?: string;
  to?: string;
}

export default function StatCard({ label, value, hint, to }: Props) {
  const shown =
    typeof value === "number" ? value.toLocaleString("fa-IR") : value;
  const body = (
    <>
      <span className="text-sm text-muted">{label}</span>
      <span className="text-3xl font-bold">{shown}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </>
  );
  const base =
    "flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4";

  if (to) {
    return (
      <Link
        to={to}
        className={`${base} transition-colors hover:bg-hover active:bg-primary-soft`}
      >
        {body}
      </Link>
    );
  }
  return <div className={base}>{body}</div>;
}

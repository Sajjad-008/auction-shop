import Spinner from "./Spinner";

export function Loading({ label = "در حال بارگذاری..." }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-3 py-16 text-muted"
    >
      <Spinner size={28} className="text-primary" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBlock({
  error,
  onRetry,
}: {
  error: Error;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface py-12 text-center"
    >
      <p className="font-medium text-danger">{error.message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-xl border border-line px-5 py-2 text-sm font-medium transition-colors hover:bg-hover active:bg-primary-soft"
        >
          تلاش دوباره
        </button>
      )}
    </div>
  );
}

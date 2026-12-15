import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getPayment, submitPaymentResult } from "../api/settlements";
import { ApiError } from "../api/client";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import { formatToman } from "../utils/auction";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

export default function PaymentGateway() {
  const { ref } = useParams<{ ref: string }>();
  const navigate = useNavigate();

  const { data, error, loading, reload } = useApi(
    (signal) => getPayment(ref ?? "", signal),
    [ref],
  );

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (loading && !data) return <Loading />;

  if (!data)
    return (
      <ErrorBlock error={error ?? new Error(GENERIC_ERROR)} onRetry={reload} />
    );

  const finish = async (outcome: "success" | "failure") => {
    setBusy(true);
    setMessage("");

    try {
      const result = await submitPaymentResult(data.reference, outcome);

      navigate(
        result.penaltyId !== null
          ? "/penalties"
          : `/settlements/${result.settlementId}`,
        { state: { payment: result.status } },
      );
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6">
      <p className="rounded-xl bg-primary-soft px-4 py-3 text-sm font-medium text-primary">
        این درگاه پرداخت نمایشی است. هیچ مبلغی از حساب شما کسر نمی‌شود.
      </p>

      <div className="space-y-1 text-center">
        <p className="text-sm text-muted">
          {data.kind === "penalty" ? "جریمه‌ی عدم پرداخت برای" : "پرداخت بابت"}
        </p>{" "}
        <p className="text-lg font-bold">{data.auctionTitle}</p>
        <p className="text-2xl font-bold text-primary">
          {formatToman(data.amount)}
        </p>
      </div>

      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {data.status === "pending" ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => void finish("success")}
            disabled={busy}
            aria-busy={busy}
            className="rounded-xl bg-btn py-3 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:opacity-60"
          >
            پرداخت موفق
          </button>

          <button
            onClick={() => void finish("failure")}
            disabled={busy}
            aria-busy={busy}
            className="rounded-xl border border-line py-3 font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60"
          >
            پرداخت ناموفق
          </button>
        </div>
      ) : (
        <p className="text-center text-sm text-muted">
          این پرداخت بسته شده است.{" "}
          <Link
            to={
              data.kind === "penalty"
                ? "/penalties"
                : `/settlements/${data.settlementId}`
            }
            className="font-bold text-primary hover:underline"
          >
            بازگشت
          </Link>
        </p>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  confirmSettlement,
  getSettlement,
  saveAddress,
  startPayment,
} from "../api/settlements";
import { ApiError } from "../api/client";
import CountdownTimer from "../components/auction/CountdownTimer";
import { settlementStatusMeta } from "../components/settlement/statusMeta";
import { ErrorBlock, Loading } from "../components/ui/StatusBlocks";
import useApi from "../hooks/useApi";
import { formatToman } from "../utils/auction";
import { normalizeAddress, validateAddress } from "../utils/address";
import type { ShippingAddress } from "../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

const empty: ShippingAddress = {
  recipientName: "",
  phone: "",
  postalCode: "",
  address: "",
};

const inputClass =
  "w-full rounded-xl border bg-bg px-4 py-3 outline-none focus:border-primary";

const fields: {
  name: keyof ShippingAddress;
  label: string;
  ltr?: boolean;
  multiline?: boolean;
}[] = [
  { name: "recipientName", label: "نام و نام خانوادگی گیرنده" },
  { name: "phone", label: "شماره‌ی موبایل", ltr: true },
  { name: "postalCode", label: "کد پستی", ltr: true },
  { name: "address", label: "نشانی کامل", multiline: true },
];

export default function SettlementDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const paymentState = (
    useLocation().state as { payment?: "succeeded" | "failed" } | null
  )?.payment;

  const { data, error, loading, reload } = useApi(
    (signal) => getSettlement(id ?? "", signal),
    [id],
  );

  const [form, setForm] = useState<ShippingAddress>(empty);
  const [filled, setFilled] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (data?.address && !filled) {
      setForm(data.address);
      setFilled(true);
    }
  }, [data, filled]);

  if (loading && !data) return <Loading />;

  if (!data) {
    return (
      <ErrorBlock error={error ?? new Error(GENERIC_ERROR)} onRetry={reload} />
    );
  }

  const meta = settlementStatusMeta[data.status];
  const errors = validateAddress(form);

  const showError = (name: keyof ShippingAddress) =>
    submitted ? errors[name] : undefined;

  const editable = data.status === "awaiting_payment";

  const onChange =
    (name: keyof ShippingAddress) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [name]: e.target.value }));

  const fail = (e: unknown) =>
    setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setMessage("");

    if (busy || Object.keys(errors).length > 0) return;

    setBusy(true);

    try {
      await saveAddress(data.id, normalizeAddress(form));
      const payment = await startPayment(data.id);
      navigate(payment.paymentUrl);
    } catch (err) {
      fail(err);
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setMessage("");

    try {
      await confirmSettlement(data.id);
      reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="space-y-3 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{data.auctionTitle}</h2>
            <p className="text-sm text-muted">
              مبلغ برد: {formatToman(data.amount)}
            </p>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${meta.cls}`}
          >
            {meta.label}
          </span>
        </div>

        {paymentState === "failed" && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
          >
            پرداخت ناموفق بود. تا پایان مهلت می‌توانید دوباره تلاش کنید.
          </p>
        )}

        {paymentState === "succeeded" && (
          <p
            role="status"
            className="rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success"
          >
            پرداخت با موفقیت انجام شد.
          </p>
        )}

        {data.status === "awaiting_payment" && (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted">زمان باقی‌مانده برای پرداخت:</span>
            <CountdownTimer endAt={data.dueAt} />
          </div>
        )}

        {data.status === "defaulted" && (
          <p className="rounded-xl bg-line px-4 py-3 text-sm text-muted">
            مهلت پرداخت این سفارش به پایان رسیده است. جریمه‌ی عدم پرداخت را در{" "}
            <Link
              to="/penalties"
              className="font-bold text-primary hover:underline"
            >
              صفحه‌ی جریمه‌ها
            </Link>{" "}
            ببینید.
          </p>
        )}

        {data.status === "paid" && (
          <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">
            پرداخت انجام شد. منتظر ارسال کالا توسط فروشنده باشید.
          </p>
        )}

        {data.status === "shipped" && (
          <div className="space-y-2 rounded-xl bg-primary-soft px-4 py-3 text-sm">
            <p className="text-primary">
              فروشنده کالا را ارسال کرده است. پس از دریافت، آن را تأیید کنید.
            </p>

            <button
              onClick={() => void confirm()}
              disabled={busy}
              aria-busy={busy}
              className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
            >
              تأیید دریافت کالا
            </button>
          </div>
        )}

        {data.status === "completed" && (
          <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">
            این خرید تکمیل شد.
          </p>
        )}

        {message && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
          >
            {message}
          </p>
        )}
      </div>

      {editable ? (
        <form
          onSubmit={submit}
          noValidate
          className="space-y-4 rounded-2xl border border-line bg-surface p-5"
        >
          <h3 className="font-bold">نشانی ارسال</h3>

          {fields.map((f) => (
            <div key={f.name} className="space-y-1.5">
              <label htmlFor={f.name} className="block text-sm font-medium">
                {f.label}
              </label>

              {f.multiline ? (
                <textarea
                  id={f.name}
                  rows={3}
                  value={form[f.name]}
                  onChange={onChange(f.name)}
                  className={`${inputClass} ${showError(f.name) ? "border-danger" : "border-line"}`}
                />
              ) : (
                <input
                  id={f.name}
                  dir={f.ltr ? "ltr" : undefined}
                  value={form[f.name]}
                  onChange={onChange(f.name)}
                  className={`${inputClass} ${showError(f.name) ? "border-danger" : "border-line"}`}
                />
              )}

              {showError(f.name) && (
                <p role="alert" className="text-sm font-medium text-danger">
                  {showError(f.name)}
                </p>
              )}
            </div>
          ))}

          <button
            type="submit"
            disabled={busy}
            aria-busy={busy}
            className="w-full rounded-xl bg-btn py-3 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy
              ? "لطفاً صبر کنید..."
              : `ثبت نشانی و پرداخت ${formatToman(data.amount)}`}
          </button>
        </form>
      ) : data.address ? (
        <section className="space-y-1 rounded-2xl border border-line bg-surface p-5 text-sm">
          <h3 className="mb-2 font-bold">نشانی ارسال</h3>
          <p>
            {data.address.recipientName} • {data.address.phone}
          </p>
          <p className="text-muted">کد پستی: {data.address.postalCode}</p>
          <p className="leading-7">{data.address.address}</p>
        </section>
      ) : data.addressPurged ? (
        <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-muted">
          نشانی ارسال پس از مدت نگهداری پاک شده است.
        </p>
      ) : null}

      <Link
        to="/settlements"
        className="inline-block text-sm font-bold text-primary hover:underline"
      >
        بازگشت به خریدهای من
      </Link>
    </div>
  );
}

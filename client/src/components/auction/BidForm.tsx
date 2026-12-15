import { useState } from "react";
import type { ChangeEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { placeBid } from "../../api/auctions";
import { ApiError } from "../../api/client";
import useAppContext from "../../hooks/useAppContext";
import { formatToman, isEnded, toEnglishDigits } from "../../utils/auction";
import { newIdempotencyKey } from "../../utils/idempotency";
import type { AuctionDetail } from "../../types";

interface Props {
  auction: AuctionDetail;
  onPlaced: () => void;
}

interface Feedback {
  ok: boolean;
  message: string;
}

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

export default function BidForm({ auction, onPlaced }: Props) {
  const { user, notify } = useAppContext();
  const { pathname } = useLocation();

  const [value, setValue] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [fineBlock, setFineBlock] = useState(false);

  const ended = isEnded(auction);
  const min = auction.minNextBid;
  const amount = value ? Number(value) : 0;

  if (!user && !ended)
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-line bg-bg p-4 text-sm">
          <p className="font-medium">
            برای ثبت پیشنهاد باید وارد حساب کاربری خود شوید.
          </p>
          <p className="mt-1 text-xs text-muted">
            حداقل پیشنهاد بعدی: {formatToman(min)}
          </p>
        </div>

        <Link
          to="/login"
          state={{ from: pathname }}
          className="block w-full rounded-xl bg-btn py-3 text-center font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
        >
          ورود برای ثبت پیشنهاد
        </Link>

        <p className="text-center text-sm text-muted">
          حساب کاربری ندارید؟{" "}
          <Link
            to="/signup"
            state={{ from: pathname }}
            className="font-bold text-primary hover:underline"
          >
            ثبت‌نام کنید
          </Link>
        </p>
      </div>
    );

  if (user && user.role !== "buyer" && !ended)
    return (
      <div className="rounded-xl border border-line bg-bg p-4 text-sm">
        <p className="font-medium">
          تنها حساب خریدار می‌تواند پیشنهاد ثبت کند.
        </p>
        <p className="mt-1 text-xs text-muted">
          برای ثبت پیشنهاد، با حساب خریدار وارد شوید.
        </p>
      </div>
    );

  const resetConfirmation = () => {
    setConfirming(false);
    setKey(null);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setValue(toEnglishDigits(e.target.value).slice(0, 12));
    resetConfirmation();
    setFeedback(null);
    setFineBlock(false);
  };

  const ask = () => {
    if (!amount) {
      setFeedback({ ok: false, message: "مبلغ پیشنهاد را وارد کنید." });
      return;
    }

    if (amount < min) {
      setFeedback({
        ok: false,
        message: `حداقل پیشنهاد ${formatToman(min)} است.`,
      });
      return;
    }

    setFeedback(null);
    setKey(newIdempotencyKey());
    setConfirming(true);
  };

  const submit = async () => {
    if (submitting || !key) return;

    setSubmitting(true);

    try {
      const receipt = await placeBid(auction.id, amount, key);

      setFeedback({ ok: true, message: "پیشنهاد شما ثبت شد." });
      setFineBlock(false);

      notify({
        type: "bid",
        title: "پیشنهاد شما ثبت شد",
        text: `پیشنهاد ${formatToman(receipt.bid.amount)} برای «${auction.title}» ثبت شد.`,
        link: `/auction/${auction.id}`,
      });

      setValue("");
      resetConfirmation();
      onPlaced();
    } catch (error) {
      if (error instanceof ApiError) {
        setFineBlock(error.code === "FINE_UNPAID");
        setFeedback({ ok: false, message: error.message });

        if (error.code !== "NETWORK_ERROR") {
          resetConfirmation();
          onPlaced();
        }
      } else {
        setFeedback({ ok: false, message: GENERIC_ERROR });
        resetConfirmation();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <label htmlFor="bid-amount" className="block text-sm font-medium">
        مبلغ پیشنهاد شما (تومان)
      </label>

      <input
        id="bid-amount"
        type="text"
        inputMode="numeric"
        disabled={ended}
        value={value ? Number(value).toLocaleString("fa-IR") : ""}
        onChange={handleChange}
        placeholder={min.toLocaleString("fa-IR")}
        className={`w-full rounded-xl border bg-bg px-4 py-3 outline-none focus:border-primary disabled:opacity-50 ${
          feedback && !feedback.ok ? "border-danger" : "border-line"
        }`}
      />

      <div className="flex items-center justify-between text-xs text-muted">
        <span>حداقل پیشنهاد بعدی: {formatToman(min)}</span>

        {!ended && (
          <button
            type="button"
            onClick={() => {
              setValue(String(min));
              setFeedback(null);
              setFineBlock(false);
              resetConfirmation();
            }}
            className="font-medium text-primary hover:underline"
          >
            استفاده از حداقل
          </button>
        )}
      </div>

      {feedback && (
        <p
          role={feedback.ok ? "status" : "alert"}
          className={`rounded-xl px-4 py-3 text-sm font-medium ${
            feedback.ok
              ? "bg-success-soft text-success"
              : "bg-danger-soft text-danger"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {fineBlock && (
        <Link
          to="/penalties"
          className="block rounded-xl border border-line px-4 py-3 text-center text-sm font-bold text-primary transition-colors hover:bg-hover active:bg-primary-soft"
        >
          مشاهده و پرداخت جریمه‌ها
        </Link>
      )}

      {confirming ? (
        <div className="space-y-2 rounded-xl border border-line p-3">
          <p className="text-sm">
            پیشنهاد <b>{formatToman(amount)}</b> ثبت شود؟ پس از ثبت، امکان
            بازگرداندن آن وجود ندارد.
          </p>

          <div className="flex gap-2">
            <button
              onClick={submit}
              disabled={submitting}
              aria-busy={submitting}
              className="flex-1 rounded-xl bg-btn py-2.5 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "در حال ثبت..." : "تأیید"}
            </button>

            <button
              onClick={() => {
                resetConfirmation();
                setFeedback(null);
              }}
              disabled={submitting}
              className="flex-1 rounded-xl border border-line py-2.5 font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60"
            >
              انصراف
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={ask}
          disabled={ended}
          className="w-full rounded-xl bg-btn py-3 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
        >
          {ended ? "مزایده پایان یافته" : "ثبت پیشنهاد"}
        </button>
      )}
    </div>
  );
}

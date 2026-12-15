import { useState } from "react";
import type { ChangeEvent, FocusEvent, FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ApiError } from "../api/client";
import AuthShell from "../components/auth/AuthShell";
import FormField from "../components/ui/FormField";
import { panelPath } from "../utils/paths";
import { validateEmail, validateRequired } from "../utils/validation";
import type { User } from "../types";

interface Props {
  user: User | null;
  onLogin: (email: string, password: string) => Promise<void>;
  dark: boolean;
  onToggleTheme: () => void;
}

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

export default function Login({ user, onLogin, dark, onToggleTheme }: Props) {
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [values, setValues] = useState({ email: "", password: "" });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  if (user) return <Navigate to={from ?? panelPath(user.role)} replace />;

  const errors = {
    email: validateEmail(values.email),
    password: validateRequired(values.password),
  };

  const show = (k: keyof typeof errors) =>
    (touched[k] || submitted) && errors[k];

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [e.target.name]: e.target.value }));
    setFormError("");
  };

  const handleBlur = (e: FocusEvent<HTMLInputElement>) =>
    setTouched((t) => ({ ...t, [e.target.name]: true }));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setFormError("");

    if (submitting || Object.values(errors).some(Boolean)) return;

    setSubmitting(true);

    try {
      await onLogin(values.email.trim(), values.password);
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : GENERIC_ERROR);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="ورود به حساب"
      subtitle="برای ثبت پیشنهاد وارد شوید"
      dark={dark}
      onToggleTheme={onToggleTheme}
      footer={
        <>
          حساب کاربری ندارید؟{" "}
          <Link
            to="/signup"
            state={{ from }}
            className="font-bold text-primary hover:underline"
          >
            ثبت‌نام کنید
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormField
          label="ایمیل"
          name="email"
          type="email"
          ltr
          autoComplete="email"
          placeholder="example@mail.com"
          value={values.email}
          onChange={handleChange}
          onBlur={handleBlur}
          error={show("email")}
        />

        <FormField
          label="رمز عبور"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={values.password}
          onChange={handleChange}
          onBlur={handleBlur}
          error={show("password")}
        />

        {formError && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className="w-full rounded-xl bg-btn py-3 font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "در حال ورود..." : "ورود"}
        </button>
      </form>
    </AuthShell>
  );
}

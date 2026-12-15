import { useState } from "react";
import type { ChangeEvent, FocusEvent, FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ShoppingBag, Store } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ApiError } from "../api/client";
import type { RegisterInput } from "../api/auth";
import AuthShell from "../components/auth/AuthShell";
import FormField from "../components/ui/FormField";
import { panelPath } from "../utils/paths";
import {
  validateName,
  validateEmail,
  validatePassword,
  validateConfirm,
} from "../utils/validation";
import type { Role, User } from "../types";

interface Props {
  user: User | null;
  onRegister: (input: RegisterInput) => Promise<void>;
  dark: boolean;
  onToggleTheme: () => void;
}

type SignupRole = RegisterInput["role"];

const roleOptions: {
  key: SignupRole;
  icon: LucideIcon;
  title: string;
  text: string;
}[] = [
  {
    key: "buyer",
    icon: ShoppingBag,
    title: "خریدار",
    text: "در مزایده‌ها پیشنهاد می‌دهم و آن‌ها را دنبال می‌کنم.",
  },
  {
    key: "seller",
    icon: Store,
    title: "فروشنده",
    text: "کالای خود را به مزایده می‌گذارم.",
  },
];

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

export default function Signup({
  user,
  onRegister,
  dark,
  onToggleTheme,
}: Props) {
  const state = useLocation().state as { from?: string; role?: Role } | null;
  const from = state?.from;

  const [role, setRole] = useState<SignupRole>(
    state?.role === "seller" ? "seller" : "buyer",
  );

  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
    confirm: "",
    terms: false,
  });

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [serverFields, setServerFields] = useState<Record<string, string>>({});

  if (user) return <Navigate to={from ?? panelPath(user.role)} replace />;

  const errors = {
    name: validateName(values.name),
    email: validateEmail(values.email),
    password: validatePassword(values.password),
    confirm: validateConfirm(values.password, values.confirm),
    terms: values.terms ? "" : "پذیرش قوانین الزامی است.",
  };

  const show = (k: keyof typeof errors) =>
    (touched[k] || submitted) && errors[k]
      ? errors[k]
      : serverFields[k] || false;

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;

    setValues((v) => ({
      ...v,
      [name]: type === "checkbox" ? checked : value,
    }));

    setServerFields((f) => {
      if (!(name in f)) return f;

      const { [name]: _removed, ...rest } = f;
      return rest;
    });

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
      await onRegister({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        role,
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_TAKEN") {
        setServerFields({ email: error.message });
      } else if (error instanceof ApiError && error.fields) {
        setServerFields(error.fields);
        setFormError(error.message);
      } else {
        setFormError(error instanceof ApiError ? error.message : GENERIC_ERROR);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="ساخت حساب جدید"
      subtitle="با چند گام ساده وارد مزایده‌ها شوید"
      dark={dark}
      onToggleTheme={onToggleTheme}
      footer={
        <>
          حساب کاربری دارید؟{" "}
          <Link
            to="/login"
            state={{ from }}
            className="font-bold text-primary hover:underline"
          >
            وارد شوید
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <span id="role-label" className="block text-sm font-medium">
            نوع حساب
          </span>

          <div
            role="radiogroup"
            aria-labelledby="role-label"
            className="grid grid-cols-2 gap-3"
          >
            {roleOptions.map((r) => {
              const on = role === r.key;

              return (
                <button
                  key={r.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setRole(r.key)}
                  className={`space-y-1 rounded-xl border p-3 text-right transition-colors active:bg-primary-soft ${
                    on
                      ? "border-primary bg-primary-soft"
                      : "border-line bg-surface hover:bg-hover"
                  }`}
                >
                  <span
                    className={`flex items-center gap-2 font-bold ${on ? "text-primary" : ""}`}
                  >
                    <r.icon size={18} />
                    {r.title}
                  </span>

                  <span className="block text-xs text-muted">{r.text}</span>
                </button>
              );
            })}
          </div>
        </div>

        <FormField
          label="نام و نام خانوادگی"
          name="name"
          autoComplete="name"
          placeholder="علی رضایی"
          value={values.name}
          onChange={handleChange}
          onBlur={handleBlur}
          error={show("name")}
        />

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
          autoComplete="new-password"
          placeholder="حداقل ۸ کاراکتر"
          value={values.password}
          onChange={handleChange}
          onBlur={handleBlur}
          error={show("password")}
        />

        <FormField
          label="تکرار رمز عبور"
          name="confirm"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          value={values.confirm}
          onChange={handleChange}
          onBlur={handleBlur}
          error={show("confirm")}
        />

        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="terms"
              checked={values.terms}
              onChange={handleChange}
              onBlur={handleBlur}
              className="h-4 w-4 cursor-pointer accent-[var(--btn)]"
            />
            قوانین و شرایط استفاده را می‌پذیرم
          </label>

          {show("terms") && (
            <p role="alert" className="text-sm font-medium text-danger">
              {errors.terms}
            </p>
          )}
        </div>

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
          {submitting ? "در حال ساخت حساب..." : "ایجاد حساب"}
        </button>
      </form>
    </AuthShell>
  );
}

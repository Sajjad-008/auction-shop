import { useState } from "react";
import type { FormEvent } from "react";
import {
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  updateRole,
} from "../../api/roles";
import { ApiError } from "../../api/client";
import { ErrorBlock, Loading } from "../../components/ui/StatusBlocks";
import useApi from "../../hooks/useApi";
import useAppContext from "../../hooks/useAppContext";
import { can } from "../../utils/access";
import {
  groupPermissions,
  toggleGroup,
  togglePermission,
} from "../../utils/permissionGroups";
import type { RoleInfo } from "../../types";

const GENERIC_ERROR = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
const KEY_PATTERN = /^[a-z][a-z0-9_]{1,29}$/;
const inputClass =
  "w-full rounded-xl border border-line bg-bg px-4 py-2.5 outline-none focus:border-primary";
const smallBtn =
  "rounded-xl border border-line px-4 py-2 text-sm font-medium transition-colors enabled:hover:bg-hover enabled:active:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50";

type Editor = { kind: "create" } | { kind: "edit"; role: RoleInfo } | null;

export default function AdminRoles() {
  const { user } = useAppContext();
  const roles = useApi((signal) => listRoles(signal), []);
  const permissions = useApi((signal) => listPermissions(signal), []);
  const [editor, setEditor] = useState<Editor>(null);
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (
    (roles.loading && !roles.data) ||
    (permissions.loading && !permissions.data)
  )
    return <Loading />;
  if (roles.error && !roles.data)
    return <ErrorBlock error={roles.error} onRetry={roles.reload} />;
  if (permissions.error && !permissions.data)
    return (
      <ErrorBlock error={permissions.error} onRetry={permissions.reload} />
    );

  const list = roles.data ?? [];
  const groups = groupPermissions(permissions.data ?? []);
  const locked = editor?.kind === "edit" && editor.role.key === "admin";

  const openCreate = () => {
    setEditor({ kind: "create" });
    setKey("");
    setName("");
    setDescription("");
    setSelected([]);
    setMessage("");
  };

  const openEdit = (role: RoleInfo) => {
    setEditor({ kind: "edit", role });
    setName(role.name);
    setDescription(role.description);
    setSelected(role.permissions);
    setMessage("");
  };

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setEditor(null);
      setConfirming(null);
      roles.reload();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editor) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setMessage("نام نقش باید بین ۲ تا ۴۰ حرف باشد.");
      return;
    }
    if (editor.kind === "create") {
      if (!KEY_PATTERN.test(key.trim())) {
        setMessage(
          "شناسه‌ی نقش باید با حرف کوچک انگلیسی شروع شود و فقط حروف کوچک، عدد و زیرخط داشته باشد.",
        );
        return;
      }
      void run(() =>
        createRole({
          key: key.trim(),
          name: trimmed,
          description: description.trim(),
          permissions: selected,
        }),
      );
    } else {
      void run(() =>
        updateRole(editor.role.id, {
          name: trimmed,
          description: description.trim(),
          ...(locked ? {} : { permissions: selected }),
        }),
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          نقش‌ها مجموعه‌ای از مجوزها هستند و می‌توانند بدون تغییر کد به کاربران
          اختصاص داده شوند. تغییر مجوزهای یک نقش فوراً برای همه‌ی دارندگان آن
          اعمال می‌شود.
        </p>
        {can(user, "roles.create") && (
          <button
            type="button"
            onClick={openCreate}
            className="rounded-xl bg-btn px-4 py-2 font-bold text-white transition-colors hover:bg-btn-hover active:bg-btn-active"
          >
            ساخت نقش جدید
          </button>
        )}
      </div>

      {message && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {message}
        </p>
      )}

      {editor && (
        <form
          onSubmit={submit}
          noValidate
          aria-label="ویرایشگر نقش"
          className="space-y-4 rounded-2xl border border-line bg-surface p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {editor.kind === "create" && (
              <div className="space-y-1">
                <label htmlFor="role-key" className="block text-sm font-medium">
                  شناسه‌ی نقش
                </label>
                <input
                  id="role-key"
                  dir="ltr"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  className={inputClass}
                />
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="role-name" className="block text-sm font-medium">
                نام نقش
              </label>
              <input
                id="role-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label
                htmlFor="role-description"
                className="block text-sm font-medium"
              >
                توضیح
              </label>
              <input
                id="role-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {locked && (
            <p className="rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary">
              مجوزهای نقش «مدیر سامانه» قفل است و تغییر نمی‌کند.
            </p>
          )}

          <div className="space-y-3">
            {groups.map((group) => (
              <fieldset
                key={group.group}
                disabled={locked}
                className="space-y-2 rounded-xl border border-line p-3"
              >
                <legend className="px-2 text-sm font-bold">
                  {group.label}
                </legend>
                <button
                  type="button"
                  aria-label={`انتخاب همه‌ی ${group.label}`}
                  onClick={() =>
                    setSelected(
                      toggleGroup(
                        selected,
                        group.items.map((p) => p.key),
                      ),
                    )
                  }
                  className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                >
                  انتخاب یا لغو همه
                </button>
                <div className="grid gap-2 sm:grid-cols-2">
                  {group.items.map((p) => (
                    <label
                      key={p.key}
                      className="flex items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(p.key)}
                        onChange={() =>
                          setSelected(togglePermission(selected, p.key))
                        }
                        className="h-4 w-4 accent-[var(--btn)]"
                      />
                      {p.description}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="rounded-xl bg-btn px-5 py-2 text-sm font-bold text-white transition-colors enabled:hover:bg-btn-hover enabled:active:bg-btn-active disabled:opacity-60"
            >
              ذخیره‌ی نقش
            </button>
            <button
              type="button"
              onClick={() => setEditor(null)}
              className={smallBtn}
            >
              انصراف
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2">
        {list.map((role) => (
          <article
            key={role.id}
            className="space-y-2 rounded-2xl border border-line bg-surface p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold">{role.name}</p>
                <p className="text-xs text-muted" dir="ltr">
                  {role.key}
                </p>
                {role.description && (
                  <p className="mt-1 text-sm text-muted">{role.description}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-medium">
                <span className="rounded-full bg-hover px-3 py-1 text-muted">
                  {role.isSystem ? "نقش سامانه" : "نقش سفارشی"}
                </span>
                <span
                  className={`rounded-full px-3 py-1 ${role.isActive ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}
                >
                  {role.isActive ? "فعال" : "غیرفعال"}
                </span>
                <span className="rounded-full bg-hover px-3 py-1 text-muted">
                  {role.userCount.toLocaleString("fa-IR")} کاربر
                </span>
                <span className="rounded-full bg-hover px-3 py-1 text-muted">
                  {role.permissions.length.toLocaleString("fa-IR")} مجوز
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {can(user, "roles.update") && (
                <>
                  <button
                    type="button"
                    aria-label={`ویرایش ${role.name}`}
                    onClick={() => openEdit(role)}
                    className={smallBtn}
                  >
                    ویرایش
                  </button>
                  <button
                    type="button"
                    aria-label={`${role.isActive ? "غیرفعال کردن" : "فعال کردن"} ${role.name}`}
                    disabled={busy || role.key === "admin"}
                    onClick={() =>
                      void run(() =>
                        updateRole(role.id, { isActive: !role.isActive }),
                      )
                    }
                    className={smallBtn}
                  >
                    {role.isActive ? "غیرفعال" : "فعال"}
                  </button>
                </>
              )}
              {can(user, "roles.delete") &&
                (confirming === role.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void run(() => deleteRole(role.id))}
                      disabled={busy}
                      aria-busy={busy}
                      className="rounded-xl bg-danger-soft px-4 py-2 text-sm font-bold text-danger"
                    >
                      بله، حذف شود
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className={smallBtn}
                    >
                      خیر
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    aria-label={`حذف ${role.name}`}
                    disabled={role.isSystem || role.userCount > 0}
                    title={
                      role.isSystem
                        ? "نقش سامانه حذف نمی‌شود"
                        : role.userCount > 0
                          ? "ابتدا نقش را از کاربران بگیرید"
                          : undefined
                    }
                    onClick={() => setConfirming(role.id)}
                    className={`${smallBtn} text-danger`}
                  >
                    حذف
                  </button>
                ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

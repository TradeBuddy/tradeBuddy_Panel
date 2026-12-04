import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, X } from "lucide-react";
import { useChangePasswordMutation } from "../api/authApi";
import type { ApiErrorShape } from "../api/baseApi";

interface ChangePasswordDialogProps {
  open: boolean;
  onClose: () => void;
  userName: string;
  userEmail?: string | null;
  dark: boolean;
}

/** Modal dialog for changing the signed-in user's account password. */
export function ChangePasswordDialog({
  open,
  onClose,
  userName,
  userEmail,
  dark,
}: ChangePasswordDialogProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const [changePassword, state] = useChangePasswordMutation();

  useEffect(() => {
    if (!open) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setLocalError(null);
      setSucceeded(false);
      state.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !state.isLoading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, state.isLoading]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);

    if (!currentPassword) {
      setLocalError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setLocalError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword === currentPassword) {
      setLocalError("New password must be different from your current password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError("New password and confirmation do not match.");
      return;
    }

    try {
      await changePassword({ currentPassword, newPassword }).unwrap();
      setSucceeded(true);
    } catch (err) {
      const apiErr = err as ApiErrorShape | undefined;
      if (apiErr?.status === 404) {
        setLocalError("Password change endpoint is not enabled on the server yet.");
      } else {
        setLocalError(apiErr?.message ?? "Couldn't update password. Please try again.");
      }
    }
  };

  const inputClass = `h-10 w-full rounded-xl border pl-3.5 pr-10 text-xs outline-none transition-colors ${
    dark
      ? "border-[#272c38] bg-[#12151c] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/70"
      : "border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white"
  }`;

  const toggleBtnClass = `absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-1 transition-colors ${
    dark ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-800"
  }`;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={() => !state.isLoading && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        onClick={(event) => event.stopPropagation()}
        className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
          dark
            ? "border-[#272c38] bg-[#171b24] text-slate-100"
            : "border-slate-200 bg-white text-slate-900"
        }`}
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-[#2962ff] to-blue-500" aria-hidden />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  dark
                    ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                    : "border-blue-200 bg-blue-50 text-blue-700"
                }`}
              >
                <KeyRound size={18} aria-hidden />
              </span>
              <div>
                <h3
                  id="change-password-title"
                  className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}
                >
                  Change password
                </h3>
                <p className={`m-0 mt-0.5 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  {userName}
                  {userEmail ? ` · ${userEmail}` : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={state.isLoading}
              aria-label="Close change password dialog"
              className={`cursor-pointer rounded-lg border p-1 transition-colors disabled:opacity-50 ${
                dark
                  ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-white"
                  : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800"
              }`}
            >
              <X size={14} aria-hidden />
            </button>
          </div>

          {succeeded ? (
            <div className="mt-5">
              <div
                role="status"
                className={`flex items-start gap-3 rounded-xl border p-4 ${
                  dark
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                    : "border-emerald-300 bg-emerald-50 text-emerald-900"
                }`}
              >
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden />
                <div>
                  <strong className="block text-xs font-extrabold">Password updated</strong>
                  <span className="mt-0.5 block text-xs opacity-90">
                    Your TradeBuddy password has been changed successfully.
                  </span>
                </div>
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex cursor-pointer items-center justify-center rounded-xl border-0 bg-[#2962ff] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5" noValidate>
              <div>
                <label
                  htmlFor="cp-current"
                  className={`mb-1.5 block text-xs font-bold ${dark ? "text-slate-300" : "text-slate-700"}`}
                >
                  Current password
                </label>
                <div className="relative">
                  <input
                    id="cp-current"
                    type={showCurrent ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your current password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={showCurrent ? "Hide current password" : "Show current password"}
                    className={toggleBtnClass}
                  >
                    {showCurrent ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="cp-new"
                    className={`block text-xs font-bold ${dark ? "text-slate-300" : "text-slate-700"}`}
                  >
                    New password
                  </label>
                  <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    Min. 8 characters
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="cp-new"
                    type={showNew ? "text" : "password"}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter a new password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={showNew ? "Hide new password" : "Show new password"}
                    className={toggleBtnClass}
                  >
                    {showNew ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cp-confirm"
                  className={`mb-1.5 block text-xs font-bold ${dark ? "text-slate-300" : "text-slate-700"}`}
                >
                  Confirm new password
                </label>
                <div className="relative">
                  <input
                    id="cp-confirm"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    className={toggleBtnClass}
                  >
                    {showConfirm ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
                  </button>
                </div>
              </div>

              {localError && (
                <p
                  role="alert"
                  className={`m-0 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    dark
                      ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                      : "border-rose-300 bg-rose-50 text-rose-800"
                  }`}
                >
                  {localError}
                </p>
              )}

              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={state.isLoading}
                  className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                    dark
                      ? "border-[#363d4d] bg-[#12151c] text-slate-200 hover:border-slate-500"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={state.isLoading}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 bg-[#2962ff] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {state.isLoading ? (
                    <>
                      <Loader2 size={13} className="animate-spin" aria-hidden />
                      Updating…
                    </>
                  ) : (
                    "Update Password"
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

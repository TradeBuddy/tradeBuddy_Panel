import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck, X } from "lucide-react";
import { useGetPinStatusQuery, useSetPinMutation } from "../api/authApi";
import type { ApiErrorShape } from "../api/baseApi";
import { SegmentedPinInput } from "./SegmentedPinInput";

interface SignInPinFormProps {
  dark: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  submitLabel?: string;
}

/**
 * Shared 4-digit sign-in PIN setup / change form used in Preferences and the profile dialog.
 */
export function SignInPinForm({ dark, onSuccess, onCancel, submitLabel }: SignInPinFormProps) {
  const { data: pinStatus, isLoading: statusLoading, isError: statusError, refetch } = useGetPinStatusQuery();
  const [setPin, setPinState] = useSetPinMutation();

  const pinLength = pinStatus?.pinLength ?? 4;
  const isChange = Boolean(pinStatus?.pinSet);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showDigits, setShowDigits] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [succeededMessage, setSucceededMessage] = useState<string | null>(null);

  const lockedUntilMs = pinStatus?.lockedUntil ? Date.parse(pinStatus.lockedUntil) : NaN;
  const isLocked = Number.isFinite(lockedUntilMs) && lockedUntilMs > Date.now();

  const resetFields = () => {
    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
    setLocalError(null);
    setPinState.reset();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    setSucceededMessage(null);

    if (isChange && currentPin.length !== pinLength) {
      setLocalError(`Enter your current ${pinLength}-digit PIN.`);
      return;
    }
    if (newPin.length !== pinLength) {
      setLocalError(`Enter a ${pinLength}-digit PIN.`);
      return;
    }
    if (isChange && currentPin === newPin) {
      setLocalError("Choose a PIN different from your current one.");
      return;
    }
    if (newPin !== confirmPin) {
      setLocalError("PINs do not match. Please re-enter to confirm.");
      return;
    }

    try {
      await setPin({ pin: newPin, ...(isChange ? { currentPin } : {}) }).unwrap();
      resetFields();
      setSucceededMessage(isChange ? "Your sign-in PIN has been updated." : "Sign-in PIN is now active for future logins.");
      onSuccess?.();
    } catch (err) {
      const apiErr = err as ApiErrorShape | undefined;
      setLocalError(apiErr?.message ?? "Couldn't save your PIN. Please try again.");
    }
  };

  if (statusLoading) {
    return (
      <div className={`flex items-center gap-2 py-4 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
        <Loader2 size={14} className="animate-spin" aria-hidden />
        Checking sign-in PIN status…
      </div>
    );
  }

  if (statusError) {
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-xs ${
          dark ? "border-rose-500/35 bg-rose-500/10 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-800"
        }`}
      >
        <span>Couldn&apos;t load your PIN status right now.</span>
        <button
          type="button"
          onClick={() => void refetch()}
          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
            dark ? "border-rose-400/40 bg-rose-500/20 text-rose-200" : "border-rose-300 bg-white text-rose-800"
          }`}
        >
          Retry
        </button>
      </div>
    );
  }

  const hasMismatch = newPin.length === pinLength && confirmPin.length === pinLength && newPin !== confirmPin;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
          dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"
        }`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
              isChange
                ? dark
                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800"
                : dark
                  ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                  : "border-amber-300 bg-amber-50 text-amber-800"
            }`}
          >
            {isChange ? "PIN active" : "Not set"}
          </span>
          <span className={dark ? "text-slate-300" : "text-slate-600"}>
            {isChange
              ? "Asked as a quick second step when signing in."
              : `Add a ${pinLength}-digit PIN for faster verification on login.`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowDigits((prev) => !prev)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
            dark
              ? "border-[#2c3446] bg-[#171b24] text-blue-400 hover:border-blue-500/40 hover:text-blue-300"
              : "border-slate-200 bg-white text-blue-700 hover:border-blue-300"
          }`}
        >
          {showDigits ? <EyeOff size={12} aria-hidden /> : <Eye size={12} aria-hidden />}
          {showDigits ? "Hide digits" : "Show digits"}
        </button>
      </div>

      {isLocked && (
        <p
          role="alert"
          className={`m-0 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            dark ? "border-amber-500/35 bg-amber-500/15 text-amber-300" : "border-amber-300 bg-amber-50 text-amber-800"
          }`}
        >
          PIN changes are temporarily locked until{" "}
          {new Date(lockedUntilMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
        </p>
      )}

      {succeededMessage && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200" : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden />
          <span>{succeededMessage}</span>
        </div>
      )}

      {isChange && (
        <div className="max-w-xs">
          <SegmentedPinInput
            id="pin-current"
            label="Current PIN"
            length={pinLength}
            value={currentPin}
            onChange={(val) => {
              setCurrentPin(val);
              setLocalError(null);
            }}
            dark={dark}
            showDigits={showDigits}
            disabled={setPinState.isLoading || isLocked}
            autoComplete="off"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SegmentedPinInput
          id="pin-new"
          label={isChange ? "New PIN" : `${pinLength}-digit PIN`}
          length={pinLength}
          value={newPin}
          onChange={(val) => {
            setNewPin(val);
            setLocalError(null);
          }}
          dark={dark}
          showDigits={showDigits}
          disabled={setPinState.isLoading || isLocked}
          autoComplete="new-password"
        />

        <SegmentedPinInput
          id="pin-confirm"
          label="Confirm PIN"
          length={pinLength}
          value={confirmPin}
          onChange={(val) => {
            setConfirmPin(val);
            setLocalError(null);
          }}
          dark={dark}
          showDigits={showDigits}
          invalid={hasMismatch}
          disabled={setPinState.isLoading || isLocked}
          autoComplete="new-password"
        />
      </div>

      <p className={`m-0 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
        Avoid repeated (like 1111) or sequential digits (like 1234).
      </p>

      {localError && (
        <p
          role="alert"
          className={`m-0 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
          }`}
        >
          {localError}
        </p>
      )}

      <div className="mt-1 flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={setPinState.isLoading}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
              dark
                ? "border-[#363d4d] bg-[#12151c] text-slate-200 hover:border-slate-500"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={setPinState.isLoading || isLocked}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-0 bg-[#2962ff] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {setPinState.isLoading && <Loader2 size={13} className="animate-spin" aria-hidden />}
          {setPinState.isLoading ? "Saving…" : submitLabel ?? (isChange ? "Update PIN" : "Set PIN")}
        </button>
      </div>
    </form>
  );
}

interface PinSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  userName: string;
  userEmail?: string | null;
  dark: boolean;
}

/** Modal dialog for setting or updating the signed-in user's 4-digit sign-in PIN. */
export function PinSettingsDialog({ open, onClose, userName, userEmail, dark }: PinSettingsDialogProps) {
  const { data: pinStatus } = useGetPinStatusQuery(undefined, { skip: !open });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pin-settings-title"
        onClick={(event) => event.stopPropagation()}
        className={`w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
          dark ? "border-[#272c38] bg-[#171b24] text-slate-100" : "border-slate-200 bg-white text-slate-900"
        }`}
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-[#2962ff] to-emerald-500" aria-hidden />
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-400" : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                <ShieldCheck size={18} aria-hidden />
              </span>
              <div>
                <h3 id="pin-settings-title" className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                  {pinStatus?.pinSet ? "Change sign-in PIN" : "Set sign-in PIN"}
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
              aria-label="Close sign-in PIN dialog"
              className={`cursor-pointer rounded-lg border p-1 transition-colors ${
                dark ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-white" : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800"
              }`}
            >
              <X size={14} aria-hidden />
            </button>
          </div>

          <SignInPinForm dark={dark} onCancel={onClose} />
        </div>
      </div>
    </div>,
    document.body
  );
}

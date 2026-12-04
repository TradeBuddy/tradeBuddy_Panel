import { useEffect } from "react";
import { createPortal } from "react-dom";
import { LogOut, X } from "lucide-react";

interface LogoutConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  userName: string;
  userEmail?: string | null;
  dark: boolean;
}

/** Shared logout confirmation modal rendered in a portal over the workspace. */
export function LogoutConfirmDialog({
  open,
  onClose,
  onConfirm,
  userName,
  userEmail,
  dark,
}: LogoutConfirmDialogProps) {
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
        aria-labelledby="logout-confirm-title"
        onClick={(event) => event.stopPropagation()}
        className={`w-full max-w-sm overflow-hidden rounded-2xl border shadow-2xl ${
          dark
            ? "border-[#272c38] bg-[#171b24] text-slate-100"
            : "border-slate-200 bg-white text-slate-900"
        }`}
      >
        <div className="h-[3px] w-full bg-rose-500" aria-hidden />
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  dark
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : "border-rose-200 bg-rose-50 text-rose-600"
                }`}
              >
                <LogOut size={18} aria-hidden />
              </span>
              <div>
                <h3
                  id="logout-confirm-title"
                  className={`m-0 text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}
                >
                  Log out of TradeBuddy?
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
              aria-label="Cancel logout"
              className={`cursor-pointer rounded-lg border p-1 transition-colors ${
                dark
                  ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-white"
                  : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800"
              }`}
            >
              <X size={14} aria-hidden />
            </button>
          </div>

          <p className={`m-0 mt-3.5 text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
            This ends your current session on this browser. Active monitored trades, positions, and alerts continue safely on the server.
          </p>

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                dark
                  ? "border-[#363d4d] bg-[#12151c] text-slate-200 hover:border-slate-500"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onConfirm();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-600 bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-rose-700"
            >
              <LogOut size={13} aria-hidden /> Confirm Log Out
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

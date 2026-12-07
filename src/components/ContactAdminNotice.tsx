import { useEffect, useState, useSyncExternalStore } from "react";
import { Mail, RadioTower, RefreshCw } from "lucide-react";
import { Dialog } from "./Dialog";
import { useLocation } from "react-router-dom";
import { useLiveData } from "../features/market/useLiveData";
import { useAppSelector } from "../app/hooks";
import { isLegalPath } from "../features/legal/legal";

/** Optional - set VITE_ADMIN_CONTACT_EMAIL to give users an "Email admin" button. */
export const ADMIN_CONTACT_EMAIL = (import.meta.env.VITE_ADMIN_CONTACT_EMAIL as string | undefined)?.trim() || null;

/** The one message users get whenever live data is off - users have no Upstox setup, so the only fix is the admin's. */
export function liveDataOffCopy(expired: boolean): { title: string; badge: string; summary: string; hint: string; message: string } {
  return expired
    ? {
        title: "Live data is paused",
        badge: "Session expired",
        summary: "TradeBuddy's market data connection has expired. Please contact your admin to reconnect it.",
        hint: "Prices resume automatically once reconnected — no refresh needed.",
        message: "TradeBuddy's market data connection has expired. Please contact your admin to reconnect it - prices come back on their own once it's done.",
      }
    : {
        title: "Live data is unavailable",
        badge: "Feed offline",
        summary: "TradeBuddy's market data connection is currently offline. Please contact your admin to restore it.",
        hint: "Prices, the option chain, and the radar resume automatically once reconnected.",
        message: "TradeBuddy's market data connection is offline. Please contact your admin - prices, the option chain and the radar come back on their own once it's reconnected.",
      };
}

export function ContactAdminButton({ className = "btn-primary px-4 py-1.5 text-xs" }: { className?: string }) {
  if (!ADMIN_CONTACT_EMAIL) return null;
  const href = `mailto:${ADMIN_CONTACT_EMAIL}?subject=${encodeURIComponent("TradeBuddy live data is offline")}`;
  return (
    <a href={href} className={`inline-flex items-center gap-1.5 no-underline ${className}`}>
      <Mail size={13} aria-hidden /> Contact admin
    </a>
  );
}

const SNOOZE_KEY = "tradebuddy.liveDataOffNoticeSnoozed";

// How many LiveDataGates are on screen - their own overlay already says "contact your admin", so the app-wide
// popup stays out of the way there instead of stacking a second dialog on top.
let mountedGates = 0;
const gateListeners = new Set<() => void>();
const subscribeGates = (listener: () => void) => {
  gateListeners.add(listener);
  return () => gateListeners.delete(listener);
};

/** Called by LiveDataGate while it is mounted. */
export function useRegisterLiveDataGate(): void {
  useEffect(() => {
    mountedGates++;
    gateListeners.forEach((l) => l());
    return () => {
      mountedGates--;
      gateListeners.forEach((l) => l());
    };
  }, []);
}

/**
 * App-wide popup for traders: the moment live data goes off (the central
 * Upstox account disconnected or its token expired), tell them to contact
 * the admin. "OK" hides it for this browser session; it shows again after
 * live data has come back and dropped once more.
 */
export function LiveDataOfflinePrompt() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { pathname } = useLocation();
  const skip = !isAuthenticated || pathname === "/login" || pathname.startsWith("/onboarding") || isLegalPath(pathname);
  const { off, isLoading, centralExpired } = useLiveData({ skip });
  const [snoozed, setSnoozed] = useState(() => {
    try {
      return sessionStorage.getItem(SNOOZE_KEY) === "1";
    } catch {
      return false;
    }
  });

  // Live again: forget the snooze so the next drop is announced.
  const liveAgain = !off && !isLoading;
  useEffect(() => {
    if (!liveAgain) return;
    try {
      sessionStorage.removeItem(SNOOZE_KEY);
    } catch {
      // ignore
    }
    setSnoozed(false);
  }, [liveAgain]);

  const onGatedPage = useSyncExternalStore(subscribeGates, () => mountedGates > 0);

  if (skip || !off || isLoading || snoozed || onGatedPage) return null;

  const dismiss = () => {
    setSnoozed(true);
    try {
      sessionStorage.setItem(SNOOZE_KEY, "1");
    } catch {
      // Not remembered across reloads - still hidden on this page.
    }
  };
  const { title, badge, summary, hint } = liveDataOffCopy(centralExpired);

  return (
    <Dialog
      role="alertdialog"
      title={title}
      onClose={dismiss}
      width={420}
      headerless
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500"
      />
      <div className="flex flex-col items-start pr-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/20 bg-[var(--warning-soft)] text-[var(--warning)]">
            <RadioTower size={21} aria-hidden />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--warning-soft)] px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-[var(--warning)]">
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
            {badge}
          </span>
        </div>

        <h3 className="mt-4 mb-1.5 text-[18px] font-bold tracking-tight text-ink">{title}</h3>
        <p className="m-0 text-[13px] leading-[1.6] text-ink-muted">{summary}</p>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-border bg-surface-alt/70 px-3.5 py-2.5 text-[12px] leading-[1.5] text-ink-muted">
        <RefreshCw size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden />
        <span>{hint}</span>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          className={ADMIN_CONTACT_EMAIL ? "btn-secondary px-4 py-2 text-xs font-semibold" : "btn-primary min-w-[104px] px-5 py-2 text-xs font-semibold"}
          onClick={dismiss}
        >
          OK
        </button>
        <ContactAdminButton className="btn-primary px-4 py-2 text-xs font-semibold" />
      </div>
    </Dialog>
  );
}

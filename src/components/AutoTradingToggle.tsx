import { useContext, useSyncExternalStore } from "react";
import { ReactReduxContext } from "react-redux";
import type { RootState } from "../app/store";
import { getStoredEmail } from "../api/baseApi";
import { useGetTradeAlertPrefsQuery, useUpdateTradeAlertPrefsMutation } from "../api/tradeAlertsApi";

export function useCurrentUserEmail(): string | null {
  const reduxContext = useContext(ReactReduxContext);
  const store = reduxContext?.store;

  const emailFromStore = useSyncExternalStore(
    (callback) => {
      if (!store) return () => {};
      return store.subscribe(callback);
    },
    () => (store?.getState() as RootState | undefined)?.auth?.user?.email ?? null,
    () => null
  );

  return emailFromStore ?? getStoredEmail();
}

export interface AutoTradingToggleProps {
  userEmail?: string;
}

/** Shared state for every auto-trading control, so the Dashboard card and the sidebar button stay in step. */
function useAutoTrading(userEmail?: string) {
  const currentEmail = useCurrentUserEmail();
  const effectiveEmail = userEmail ?? currentEmail;
  const hidden = effectiveEmail?.trim().toLowerCase() === "drishti@gmail.com";
  const { data, isFetching, isError, refetch } = useGetTradeAlertPrefsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    skip: hidden,
  });
  const [update, state] = useUpdateTradeAlertPrefsMutation();
  const enabled = data?.overrides.autoPilotEnabled === true;
  const toggle = async () => {
    try {
      await update({ autoPilotEnabled: !enabled }).unwrap();
    } catch { /* Keep the saved state and render the error. */ }
  };
  return {
    hidden,
    enabled,
    toggle,
    refetch,
    loadError: isError,
    saveError: state.isError,
    saving: state.isLoading,
    loading: !data && isFetching,
    disabled: !data || isFetching || isError || state.isLoading,
  };
}

export function AutoTradingToggle({ userEmail }: AutoTradingToggleProps = {}) {
  const auto = useAutoTrading(userEmail);

  if (auto.hidden) {
    return null;
  }

  return (
    <section aria-label="Auto trading" className="mb-4 rounded-lg border border-border bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-ink">Auto trading · Paper</h2>
          <p className="mt-1 text-2xs text-ink-muted">Automatically open and close qualifying paper trades - options and futures. Trades you bought yourself are also closed when their plan says exit, except ones entered at your own prices or matched to your broker. Disabled by default; your choice is saved to your account.</p>
          <p className="mt-1 text-2xs font-semibold text-ink">Paper = practice only. No real money is used, and the profits and losses it shows are not real.</p>
          <p className="mt-1 text-2xs text-ink-faint">Runs during market hours when the server allows auto trading. Disabling stops automatic entries and exits; existing positions stay open.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Auto trading"
          aria-checked={auto.enabled}
          disabled={auto.disabled}
          onClick={() => void auto.toggle()}
          className={`rounded-md border px-3 py-2 text-2xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed ${auto.enabled ? "border-profit/30 bg-profit-soft text-profit" : "border-border bg-surface-alt text-ink-muted"}`}
        >
          {auto.saving ? "Saving…" : auto.loading ? "Loading…" : auto.enabled ? "Disable auto trading" : "Enable auto trading"}
        </button>
      </div>
      {auto.loadError && <p role="alert" className="mt-2 text-2xs text-loss">Could not load auto trading settings. <button type="button" className="underline" onClick={() => void auto.refetch()}>Retry</button></p>}
      {auto.saveError && <p role="alert" className="mt-2 text-2xs text-loss">Could not save your choice. Please try again.</p>}
    </section>
  );
}

/** Compact on/off button for the sidebar footer, so auto trading can be switched from any page. */
export function AutoTradingSidebarSwitch({ dark, userEmail }: { dark: boolean; userEmail?: string }) {
  const auto = useAutoTrading(userEmail);

  if (auto.hidden) {
    return null;
  }

  const title = auto.loadError
    ? "Could not load auto trading settings"
    : auto.saveError
      ? "Could not save your choice. Please try again."
      : "Automatically buy and sell qualifying paper trades (practice only, no real money)";

  return (
    <div
      className={`rounded-xl border px-3 py-2 ${dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-200 bg-slate-50"}`}
      title={title}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}>
          Auto trading <span className="font-normal opacity-70">· Paper</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-label="Auto trading"
          aria-checked={auto.enabled}
          disabled={auto.disabled}
          onClick={() => void auto.toggle()}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
            auto.enabled
              ? dark
                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
                : "border-emerald-300 bg-emerald-50 text-emerald-700"
              : dark
                ? "border-[#363d4d] bg-[#12151c] text-slate-200"
                : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${auto.enabled ? "bg-emerald-400" : "bg-slate-400"}`} />
          {auto.saving ? "Saving…" : auto.loading ? "Loading…" : auto.enabled ? "On" : "Enable"}
        </button>
      </div>
      {(auto.loadError || auto.saveError) && (
        <p role="alert" className="mt-1 text-[10px] font-semibold text-rose-400">
          {auto.loadError ? "Couldn't load." : "Couldn't save."}{" "}
          {auto.loadError && <button type="button" className="cursor-pointer underline" onClick={() => void auto.refetch()}>Retry</button>}
        </p>
      )}
    </div>
  );
}

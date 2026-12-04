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

export function AutoTradingToggle({ userEmail }: AutoTradingToggleProps = {}) {
  const currentEmail = useCurrentUserEmail();
  const effectiveEmail = userEmail ?? currentEmail;
  const isDrishti = effectiveEmail?.trim().toLowerCase() === "drishti@gmail.com";
  const { data, isFetching, isError, refetch } = useGetTradeAlertPrefsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    skip: isDrishti,
  });
  const [update, state] = useUpdateTradeAlertPrefsMutation();
  const enabled = data?.overrides.autoPilotEnabled === true;

  if (isDrishti) {
    return null;
  }

  const toggle = async () => {
    try {
      await update({ autoPilotEnabled: !enabled }).unwrap();
    } catch { /* Keep the saved state and render the error below. */ }
  };

  return (
    <section aria-label="Auto trading" className="mb-4 rounded-lg border border-border bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-ink">Auto trading · Paper</h2>
          <p className="mt-1 text-2xs text-ink-muted">Automatically open and close qualifying paper trades. Disabled by default; your choice is saved to your account.</p>
          <p className="mt-1 text-2xs font-semibold text-ink">Paper = practice only. No real money is used, and the profits and losses it shows are not real.</p>
          <p className="mt-1 text-2xs text-ink-faint">Runs during market hours when the server allows auto trading. Disabling stops automatic entries and exits; existing positions stay open.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Auto trading"
          aria-checked={enabled}
          disabled={!data || isFetching || isError || state.isLoading}
          onClick={() => void toggle()}
          className={`rounded-md border px-3 py-2 text-2xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed ${enabled ? "border-profit/30 bg-profit-soft text-profit" : "border-border bg-surface-alt text-ink-muted"}`}
        >
          {state.isLoading ? "Saving…" : !data && isFetching ? "Loading…" : enabled ? "Disable auto trading" : "Enable auto trading"}
        </button>
      </div>
      {isError && <p role="alert" className="mt-2 text-2xs text-loss">Could not load auto trading settings. <button type="button" className="underline" onClick={() => void refetch()}>Retry</button></p>}
      {state.isError && <p role="alert" className="mt-2 text-2xs text-loss">Could not save your choice. Please try again.</p>}
    </section>
  );
}

import { ArrowRight, Check, ExternalLink, Link2, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useGetConnectionStatusQuery, useLazyGetLoginUrlQuery } from "../../api/connectionApi";
import type { ApiErrorShape } from "../../api/baseApi";
import { OnboardingShell } from "./OnboardingShell";
import { UpstoxAutoLoginSetup } from "../../components/UpstoxAutoLoginSetup";
import { UpstoxAppSetup } from "../../components/UpstoxAppSetup";
import { useAppTheme } from "../../features/theme/ThemeProvider";

export function UpstoxOnboardingPage() {
  const { dark } = useAppTheme();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading, error, refetch } = useGetConnectionStatusQuery(undefined, { skipPollingIfUnfocused: true, pollingInterval: 5000 });
  const [getLoginUrl, loginState] = useLazyGetLoginUrlQuery();
  const connected = data?.status === "CONNECTED";

  const [callbackError] = useState(() => searchParams.get("error"));
  useEffect(() => {
    if (searchParams.has("connected") || searchParams.has("error")) {
      if (searchParams.get("connected") === "1") refetch();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    try {
      const result = await getLoginUrl().unwrap();
      window.location.assign(result.loginUrl);
    } catch {
      /* rendered */
    }
  };

  return (
    <OnboardingShell>
      <section
        className={`mx-auto max-w-[740px] overflow-hidden rounded-[22px] border transition-colors ${
          dark
            ? "border-[#272c38] bg-[#171b24] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.85)]"
            : "border-slate-300/90 bg-white shadow-[0_4px_18px_-4px_rgba(15,23,42,0.1)]"
        }`}
      >
        <div
          className={`h-[3px] w-full ${
            connected
              ? "bg-gradient-to-r from-emerald-500 to-teal-400"
              : "bg-gradient-to-r from-[#2962ff] via-violet-500 to-blue-500"
          }`}
          aria-hidden
        />

        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 ${
            dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.14em] ${
              dark ? "text-blue-400" : "text-blue-700"
            }`}
          >
            <Link2 size={13} aria-hidden /> Broker Connection
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              connected
                ? dark
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800"
                : dark
                  ? "border-[#363d4d] bg-[#12151c] text-slate-300"
                  : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            <i className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500"}`} aria-hidden />
            {connected ? "Connected" : "Required for live data"}
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-center">
            <h1 className={`m-0 text-xl font-extrabold tracking-tight sm:text-2xl ${dark ? "text-white" : "text-slate-950"}`}>
              Connect your Upstox account
            </h1>
            <p className={`mx-auto mt-1.5 max-w-lg text-sm leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Connect Upstox to securely access live option chains, price ticks, and synced portfolio positions.
            </p>
          </div>

          {!connected && <UpstoxAppSetup />}

          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
              connected
                ? dark
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-emerald-300 bg-emerald-50/70"
                : dark
                  ? "border-[#272c38] bg-[#12151c]"
                  : "border-slate-300/90 bg-[#f4f7fc]"
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-pink-500 text-base font-black text-white shadow-sm">
                U
              </div>
              <div>
                <strong className={`block text-sm font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>Upstox</strong>
                <span
                  className={`mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold ${
                    connected
                      ? dark
                        ? "text-emerald-300"
                        : "text-emerald-700"
                      : dark
                        ? "text-slate-400"
                        : "text-slate-600"
                  }`}
                >
                  <i className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden />
                  {connected ? "Connected" : "Not connected"}
                </span>
              </div>
            </div>

            {connected ? (
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm" aria-label="Connected">
                <Check size={18} strokeWidth={3} aria-hidden />
              </span>
            ) : (
              <button
                type="button"
                onClick={connect}
                disabled={loginState.isFetching}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {loginState.isFetching ? "Opening Upstox…" : "Connect Upstox"}
                <ExternalLink size={14} aria-hidden />
              </button>
            )}
          </div>

          <div
            className={`mt-4 flex items-start gap-3 rounded-2xl border p-4 text-left ${
              dark
                ? "border-amber-500/35 bg-amber-500/10 text-amber-200"
                : "border-amber-300 bg-amber-50 text-amber-900"
            }`}
          >
            <ShieldCheck size={18} className={`mt-0.5 shrink-0 ${dark ? "text-amber-300" : "text-amber-700"}`} aria-hidden />
            <div>
              <strong className="block text-xs font-extrabold">Your credentials stay private</strong>
              <span className={`mt-0.5 block text-xs leading-relaxed ${dark ? "text-amber-200/85" : "text-amber-800"}`}>
                You&apos;ll authorize directly with Upstox. TradeBuddy never sees your password or exposes access tokens.
              </span>
            </div>
          </div>

          {callbackError && (
            <div
              role="alert"
              className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              <span>Upstox couldn&apos;t be connected: {callbackError}.</span>
              <button
                type="button"
                onClick={connect}
                className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs font-extrabold text-inherit underline"
              >
                <RefreshCw size={12} aria-hidden /> Try again
              </button>
            </div>
          )}

          {(((error as ApiErrorShape | undefined)?.status !== 404 && error) || loginState.isError) && (
            <div
              role="alert"
              className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              <span>Unable to connect Upstox.</span>
              <button
                type="button"
                onClick={() => refetch()}
                className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs font-extrabold text-inherit underline"
              >
                <RefreshCw size={12} aria-hidden /> Try again
              </button>
            </div>
          )}

          {connected && <UpstoxAutoLoginSetup />}

          {connected && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => navigate("/onboarding/settings")}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto sm:min-w-[220px]"
              >
                Continue to Preferences <ArrowRight size={16} aria-hidden />
              </button>
            </div>
          )}

          {!connected && (
            <p className={`m-0 mt-4 text-center text-xs ${dark ? "text-slate-400" : "text-slate-600"}`}>
              {isLoading ? "Checking connection…" : "After authorization, you'll return here automatically."}
            </p>
          )}
        </div>
      </section>
    </OnboardingShell>
  );
}

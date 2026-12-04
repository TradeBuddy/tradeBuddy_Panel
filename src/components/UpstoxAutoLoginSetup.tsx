import { AlertTriangle, CheckCircle2, ExternalLink, KeyRound, Send } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { ApiErrorShape } from "../api/baseApi";
import {
  useCreateUpstoxAutoLoginTelegramLinkMutation,
  useGetUpstoxAutoLoginQuery,
  useSaveUpstoxAutoLoginMutation,
} from "../api/connectionApi";

/**
 * Morning Upstox login over Telegram - set up once, right after Upstox connects:
 * the user saves their Upstox mobile + PIN, Telegram opens on the bot, they tap
 * START, and from then on they only reply with the OTP each trading morning.
 * Hidden entirely while the server has the feature off.
 */
export function UpstoxAutoLoginSetup() {
  const [waitingForStart, setWaitingForStart] = useState(false);
  const [editing, setEditing] = useState(false);
  const { data } = useGetUpstoxAutoLoginQuery(undefined, { skipPollingIfUnfocused: true, pollingInterval: waitingForStart ? 3000 : 0 });
  const [save, saveState] = useSaveUpstoxAutoLoginMutation();
  const [newLink, newLinkState] = useCreateUpstoxAutoLoginTelegramLinkMutation();
  const [mobile, setMobile] = useState("");
  const [pin, setPin] = useState("");

  const linked = Boolean(data?.telegramLinked);
  useEffect(() => {
    if (linked) setWaitingForStart(false);
  }, [linked]);

  if (!data?.serverEnabled) return null;

  const bot = data.telegramBot ? `@${data.telegramBot}` : "the TradeBuddy bot";
  const pinRejected = data.lastResult === "PIN_REJECTED" && !data.enabled;
  const showForm = !data.configured || editing || pinRejected;

  const openTelegram = (link: string | null, tab: Window | null) => {
    if (!link) {
      tab?.close();
      return;
    }
    if (tab) tab.location.href = link;
    else window.location.href = link; // popup blocked - same tab
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Opened inside the click so the browser doesn't block it; pointed at Telegram once the save succeeds.
    const tab = linked ? null : window.open("", "_blank");
    try {
      const result = await save({ mobile, pin }).unwrap();
      setPin("");
      setEditing(false);
      if (result.telegramLinked) {
        tab?.close();
        return;
      }
      openTelegram(result.telegramLink, tab);
      setWaitingForStart(true);
    } catch {
      tab?.close();
    }
  };

  const reopen = async () => {
    const tab = window.open("", "_blank");
    try {
      const result = await newLink().unwrap();
      openTelegram(result.telegramLink, tab);
      setWaitingForStart(true);
    } catch {
      tab?.close();
    }
  };

  const saveError = (saveState.error as ApiErrorShape | undefined)?.message;

  return (
    <section className="mt-4 rounded-xl border border-border bg-surface p-4 text-left shadow-sm" aria-label="Morning Upstox login on Telegram">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary" aria-hidden>
          <Send size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-sm font-bold text-ink">Daily login on Telegram</h2>
          <p className="m-0 mt-0.5 text-2xs text-ink-muted">
            Upstox sessions end every day. Set this up once and each trading morning at {data.loginAtIst} IST {bot} asks for your OTP. You just reply with it.
          </p>
        </div>
      </div>

      {pinRejected && (
        <p className="mb-0 mt-3 flex items-center gap-2 rounded-lg border border-loss/30 bg-loss-soft px-3 py-2 text-2xs text-loss" role="alert">
          <AlertTriangle size={14} aria-hidden /> Upstox rejected the saved PIN, so the morning login is paused. Enter the correct PIN to turn it back on.
        </p>
      )}

      {showForm && (
        <form
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_180px_auto] md:items-end"
          onSubmit={submit}
        >
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="upstox-telegram-mobile" className="!mb-0 text-2xs font-semibold text-ink-muted">
              Upstox mobile number
            </label>
            <input
              id="upstox-telegram-mobile"
              required
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="98XXXXXXXX"
              value={mobile}
              onChange={(event) => setMobile(event.target.value)}
              className="h-10 w-full min-w-0 rounded-xl border border-border bg-surface-alt !px-3 !py-2 text-xs text-ink"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="upstox-telegram-pin" className="!mb-0 text-2xs font-semibold text-ink-muted">
              6-digit Upstox PIN
            </label>
            <input
              id="upstox-telegram-pin"
              required
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="\d{6}"
              maxLength={6}
              placeholder="••••••"
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
              className="h-10 w-full min-w-0 rounded-xl border border-border bg-surface-alt !px-3 !py-2 text-xs tracking-widest text-ink"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-0 !bg-[#2962ff] !px-4 !py-0 text-xs font-extrabold text-white shadow-sm transition-colors hover:!bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={saveState.isLoading}
          >
            <KeyRound size={14} aria-hidden /> {saveState.isLoading ? "Saving…" : linked ? "Save" : "Save & open Telegram"}
          </button>
          {saveError && <p className="m-0 text-2xs text-loss md:col-span-3" role="alert">{saveError}</p>}
          <p className="m-0 text-2xs text-ink-faint md:col-span-3">
            Your number and PIN are stored encrypted and only used to sign in to Upstox for you. The bot never asks for them.
          </p>
        </form>
      )}

      {!showForm && !linked && (
        <div className="mt-3 rounded-lg border border-border bg-surface-alt p-3 text-2xs text-ink-muted">
          <strong className="block text-xs text-ink">{waitingForStart ? "Telegram opened - tap START in the bot chat" : "One step left: link Telegram"}</strong>
          <span className="mt-1 block">
            {waitingForStart ? "This page updates by itself once you've tapped START." : `Open ${bot} and tap START.`}
            {data.telegramLinkCode && (
              <> If there's no START button, send <code className="rounded bg-surface px-1">/start {data.telegramLinkCode}</code> to {bot}.</>
            )}
          </span>
          <button type="button" className="btn-secondary mt-2 inline-flex items-center gap-1.5 text-2xs" onClick={() => void reopen()} disabled={newLinkState.isLoading}>
            <ExternalLink size={12} aria-hidden /> Open Telegram
          </button>
        </div>
      )}

      {!showForm && linked && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-2xs">
          <CheckCircle2 size={15} className="text-profit" aria-hidden />
          <span className="text-ink">
            {data.enabled ? "On" : "Paused"} - Upstox ******{data.mobileLast4}, Telegram linked.
            {data.lastResult && <span className="text-ink-muted"> Last login: {data.lastResult.replace(/_/g, " ").toLowerCase()}.</span>}
          </span>
          <button type="button" className="card-action card-action-link ml-auto text-2xs" onClick={() => setEditing(true)}>
            Change number or PIN
          </button>
        </div>
      )}
    </section>
  );
}

import { useEffect, useState } from "react";
import { ChevronDown, Play, RotateCcw, Send, ShieldAlert, Volume2 } from "lucide-react";
import { useGetTradeAlertPrefsQuery, useTestTradeAlertChannelsMutation, useUpdateTradeAlertPrefsMutation } from "../api/tradeAlertsApi";
import type { AlertSeverity, TradeAlertPrefsDto } from "../api/types";
import { apiError, label } from "../features/lockedTrades/format";
import { ALERT_TUNES, actionSoundOn, alertTune, alertVolume, playAlertSound, setActionSound, setAlertTune, setAlertVolume, type AlertSoundKind, type AlertTune, type AlertVolume } from "../features/notifications/attention";

type NumberKey =
  | "cooldownMinutes"
  | "scoreDropPoints"
  | "confidenceDropPoints"
  | "giveBackPercent"
  | "adverseMovePercent"
  | "bigMovePercent"
  | "ivChangePercent"
  | "minRemainingRewardRisk"
  | "maxAcceptableLoss"
  | "legTargetPercent"
  | "legStopPercent"
  | "legStopPercentSold"
  | "protectConfirmMinutes"
  | "dailyLossLimit"
  | "dailyProfitGoal"
  | "trailPercentDebit"
  | "trailPercentCredit"
  | "dayTrailPercent"
  | "staleAfterSeconds";

type Draft = Record<NumberKey, string> & {
  popupMinSeverity: AlertSeverity;
  sensitivity: TradeAlertPrefsDto["sensitivity"];
  includeAlternatives: boolean;
  browser: boolean;
  telegramChatId: string;
  webhookUrl: string;
  externalMinSeverity: AlertSeverity;
  expiryReminderHours: string;
};

const toDraft = (prefs: TradeAlertPrefsDto): Draft => ({
  popupMinSeverity: prefs.popupMinSeverity,
  sensitivity: prefs.sensitivity ?? "MEDIUM",
  includeAlternatives: prefs.includeAlternatives ?? true,
  browser: prefs.channels?.browser ?? false,
  telegramChatId: prefs.channels?.telegramChatId ?? "",
  webhookUrl: prefs.channels?.webhookUrl ?? "",
  externalMinSeverity: prefs.channels?.externalMinSeverity ?? "HIGH",
  cooldownMinutes: String(prefs.cooldownMinutes),
  scoreDropPoints: String(prefs.scoreDropPoints),
  confidenceDropPoints: String(prefs.confidenceDropPoints ?? 15),
  giveBackPercent: String(prefs.giveBackPercent),
  adverseMovePercent: String(prefs.adverseMovePercent),
  bigMovePercent: String(prefs.bigMovePercent ?? 25),
  ivChangePercent: String(prefs.ivChangePercent),
  minRemainingRewardRisk: String(prefs.minRemainingRewardRisk ?? 0.25),
  maxAcceptableLoss: prefs.maxAcceptableLoss ? String(prefs.maxAcceptableLoss) : "",
  legTargetPercent: String(prefs.legTargetPercent ?? 50),
  legStopPercent: String(prefs.legStopPercent ?? 50),
  legStopPercentSold: String(prefs.legStopPercentSold ?? 100),
  protectConfirmMinutes: String(prefs.protectConfirmMinutes ?? 3),
  dailyLossLimit: prefs.dailyLossLimit ? String(prefs.dailyLossLimit) : "",
  dailyProfitGoal: prefs.dailyProfitGoal ? String(prefs.dailyProfitGoal) : "",
  trailPercentDebit: String(prefs.trailPercentDebit ?? 30),
  trailPercentCredit: String(prefs.trailPercentCredit ?? 25),
  dayTrailPercent: String(prefs.dayTrailPercent ?? 30),
  staleAfterSeconds: String(prefs.staleAfterSeconds),
  expiryReminderHours: prefs.expiryReminderHours.join(", "),
});

const GROUPS: Array<{ title: string; fields: Array<{ key: NumberKey; title: string; hint: string }> }> = [
  {
    title: "Risk",
    fields: [
      { key: "maxAcceptableLoss", title: "Max acceptable loss (₹)", hint: "Per position. Empty = only each plan's own risk limit" },
      { key: "minRemainingRewardRisk", title: "Little-upside alert below", hint: "Example: 0.25 means ₹1 of potential gain for every ₹4 still at risk, while in profit." },
      { key: "dailyLossLimit", title: "Daily loss limit (₹)", hint: "Realised + open, all positions. Empty = platform default" },
      { key: "dailyProfitGoal", title: "Daily profit goal (₹)", hint: "Suggests booking winners once reached. Empty = off" },
      { key: "dayTrailPercent", title: "Day's profit trail (%)", hint: "Once the goal is reached, alert when the day's total falls this far from its peak" },
    ],
  },
  {
    title: "Prediction and confidence",
    fields: [
      { key: "confidenceDropPoints", title: "Confidence drop (points)", hint: "Example: 70% to 55% is a drop of 15 points." },
      { key: "scoreDropPoints", title: "Score drop (points)", hint: "Radar score fall that counts as material" },
    ],
  },
  {
    title: "Price moves",
    fields: [
      { key: "bigMovePercent", title: "Big P&L swing (%)", hint: "Of the position's risk, within 30 minutes" },
      { key: "giveBackPercent", title: "Profit give-back (%)", hint: "Example: 30% allows ₹300 back from a ₹1,000 peak after protection activates." },
      { key: "protectConfirmMinutes", title: "Profit-protection confirm (minutes)", hint: "Breakeven, trailing floor or give-back must hold this long" },
      { key: "trailPercentDebit", title: "Trailing floor - bought positions (%)", hint: "Past Target 1, how far below its peak the profit may fall" },
      { key: "trailPercentCredit", title: "Trailing floor - sold positions (%)", hint: "Credit trades decay smoothly, so a tighter trail fits" },
      { key: "adverseMovePercent", title: "Adverse move (%)", hint: "Underlying move against the position" },
      { key: "ivChangePercent", title: "IV change (%)", hint: "Change in average implied volatility since you locked the trade." },
    ],
  },
  {
    title: "Single-leg locks",
    fields: [
      { key: "legTargetPercent", title: "Leg target (% of premium)", hint: "No strategy plan exists for one leg" },
      { key: "legStopPercent", title: "Bought-leg stop (% of premium)", hint: "Loss on the premium that alerts" },
      { key: "legStopPercentSold", title: "Sold-leg stop (% of premium)", hint: "Wider: a sold option's risk isn't capped by its premium" },
    ],
  },
  {
    title: "Noise control",
    fields: [
      { key: "cooldownMinutes", title: "Popup cooldown (minutes)", hint: "Before the same condition can alert again" },
      { key: "staleAfterSeconds", title: "Stale after (seconds)", hint: "Quotes older than this are not trusted" },
    ],
  },
];

/** Alert sound - this device only, applied at once (not part of the saved settings). */
const TUNE_PICKERS: Array<{ kind: AlertSoundKind; label: string; hint: string }> = [
  { kind: "urgent", label: "Urgent alarm", hint: "A position needs action now" },
  { kind: "notice", label: "Regular alert", hint: "New alerts and Ready setups" },
];

const SELECT_CLS =
  "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-100 dark:focus:border-blue-500/60";

const INPUT_CLS =
  "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500/60";

function AlertSoundToggle() {
  const [on, setOn] = useState(actionSoundOn);
  const [volume, setVolume] = useState<AlertVolume>(alertVolume);
  const [tunes, setTunes] = useState<Record<AlertSoundKind, AlertTune>>(() => ({ urgent: alertTune("urgent"), notice: alertTune("notice") }));
  return (
    <div className="mt-2.5 flex flex-col gap-2 border-t border-slate-200/80 pt-2.5 dark:border-[#272c38]/80">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={on}
            onChange={(event) => {
              setActionSound(event.target.checked);
              setOn(event.target.checked);
            }}
            className="accent-blue-400"
          />
          Play a sound for new alerts (this device)
        </label>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <Volume2 size={12} aria-hidden />
          Volume
          <select
            aria-label="Alert sound volume"
            value={volume}
            disabled={!on}
            onChange={(event) => {
              const next = event.target.value as AlertVolume;
              setAlertVolume(next);
              setVolume(next);
              playAlertSound("notice", { force: true, volume: next, tune: tunes.notice });
            }}
            className={`${SELECT_CLS} !py-1 !text-[11px]`}
          >
            <option value="normal">Normal</option>
            <option value="loud">Loud</option>
            <option value="max">Max</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {TUNE_PICKERS.map(({ kind, label, hint }) => (
          <div
            key={kind}
            title={hint}
            className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-[#272c38] dark:bg-[#171b24]"
          >
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}</span>
            <select
              aria-label={`${label} tune`}
              value={tunes[kind]}
              disabled={!on}
              onChange={(event) => {
                const next = event.target.value as AlertTune;
                setAlertTune(kind, next);
                setTunes((current) => ({ ...current, [kind]: next }));
                playAlertSound(kind, { force: true, volume, tune: next });
              }}
              className={`${SELECT_CLS} !py-0.5 !text-[11px]`}
            >
              {(Object.keys(ALERT_TUNES) as AlertTune[]).map((tune) => (
                <option key={tune} value={tune}>
                  {ALERT_TUNES[tune].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => playAlertSound(kind, { force: true, volume, tune: tunes[kind] })}
              aria-label={`Play ${label.toLowerCase()}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-400 dark:hover:bg-blue-500/20"
            >
              <Play size={9} fill="currentColor" aria-hidden /> Play
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Locked-position alert settings. Defaults follow the risk profile; anything
 * set here overrides them. Safety alerts (stale data, risk limit,
 * invalidation, max loss) are not affected by sensitivity and cannot be
 * switched off.
 */
export function TradeAlertSettings() {
  const { data, isLoading, isError } = useGetTradeAlertPrefsQuery();
  const [update, state] = useUpdateTradeAlertPrefsMutation();
  const [testChannels, testState] = useTestTradeAlertChannelsMutation();
  const [testResult, setTestResult] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [permission, setPermission] = useState(typeof Notification === "undefined" ? "unsupported" : Notification.permission);

  useEffect(() => {
    if (data) setDraft(toDraft(data.prefs));
  }, [data]);

  if (isError) {
    return (
      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
        We couldn’t load your alert settings. Refresh the page to try again.
      </p>
    );
  }
  if (isLoading || !draft || !data) {
    return <p className="text-xs text-slate-500 dark:text-slate-400">Loading alert settings…</p>;
  }

  const save = async (reset = false) => {
    setMessage(null);
    try {
      const num = (key: NumberKey) => Number(draft[key]);
      const body = reset
        ? ({ reset: true } as const)
        : {
            popupMinSeverity: draft.popupMinSeverity,
            sensitivity: draft.sensitivity,
            includeAlternatives: draft.includeAlternatives,
            channels: {
              popup: true as const,
              browser: draft.browser,
              telegramChatId: draft.telegramChatId.trim() || null,
              webhookUrl: draft.webhookUrl.trim() || null,
              externalMinSeverity: draft.externalMinSeverity,
            },
            cooldownMinutes: num("cooldownMinutes"),
            scoreDropPoints: num("scoreDropPoints"),
            confidenceDropPoints: num("confidenceDropPoints"),
            giveBackPercent: num("giveBackPercent"),
            adverseMovePercent: num("adverseMovePercent"),
            bigMovePercent: num("bigMovePercent"),
            ivChangePercent: num("ivChangePercent"),
            minRemainingRewardRisk: num("minRemainingRewardRisk"),
            maxAcceptableLoss: draft.maxAcceptableLoss.trim() === "" ? 0 : num("maxAcceptableLoss"),
            legTargetPercent: num("legTargetPercent"),
            legStopPercent: num("legStopPercent"),
            legStopPercentSold: num("legStopPercentSold"),
            protectConfirmMinutes: num("protectConfirmMinutes"),
            dailyLossLimit: draft.dailyLossLimit.trim() === "" ? null : num("dailyLossLimit"),
            dailyProfitGoal: draft.dailyProfitGoal.trim() === "" ? null : num("dailyProfitGoal"),
            trailPercentDebit: num("trailPercentDebit"),
            trailPercentCredit: num("trailPercentCredit"),
            dayTrailPercent: num("dayTrailPercent"),
            staleAfterSeconds: num("staleAfterSeconds"),
            expiryReminderHours: draft.expiryReminderHours.split(",").map((value) => Number(value.trim())).filter((value) => value > 0),
          };
      await update(body).unwrap();
      setMessage({ text: reset ? `Reset to the ${label(data.riskLevel).toLowerCase()} defaults.` : "Alert settings saved.", tone: "ok" });
    } catch (error) {
      setMessage({ text: apiError(error, "Could not save - check the values."), tone: "error" });
    }
  };

  // The test goes to the saved channels, so unsaved edits must be saved first.
  const saved = toDraft(data.prefs);
  const channelsDirty = draft.telegramChatId.trim() !== saved.telegramChatId || draft.webhookUrl.trim() !== saved.webhookUrl;
  const sendTest = async () => {
    setTestResult(null);
    try {
      const { results, note } = await testChannels().unwrap();
      if (!results.length) return setTestResult({ text: note || "No external channel is set.", tone: "error" });
      const failed = results.some((r) => r.status === "FAILED");
      setTestResult({ text: results.map((r) => `${label(r.channel)}: ${r.status === "SENT" ? "sent" : `failed after ${r.attempts} tries (${r.error ?? "unknown error"})`}`).join(" · "), tone: failed ? "error" : "ok" });
    } catch (error) {
      setTestResult({ text: apiError(error, "Could not send a test alert."), tone: "error" });
    }
  };

  const toggleBrowser = async (on: boolean) => {
    if (on && typeof Notification !== "undefined" && Notification.permission === "default") setPermission(await Notification.requestPermission());
    setDraft({ ...draft, browser: on });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-blue-50/60 px-3.5 py-2.5 text-xs dark:border-blue-500/25 dark:bg-[#12151c]">
        <ShieldAlert size={15} className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden />
        <div>
          <strong className="block font-bold text-slate-900 dark:text-slate-100">Your starting point: {label(data.riskLevel)} defaults</strong>
          <p className="m-0 mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            These thresholds control when TradeBuddy alerts you. Custom values override your profile defaults. Alerts never execute a trade.
          </p>
        </div>
      </div>

      {/* Primary controls grid */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 text-xs dark:border-[#272c38]/90 dark:bg-[#12151c]">
          <span>
            <strong className="block font-bold text-slate-900 dark:text-slate-100">Alert sensitivity</strong>
            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
              Low means fewer routine alerts; High means more. Safety checks stay active.
            </span>
          </span>
          <select
            className={SELECT_CLS}
            value={draft.sensitivity}
            onChange={(event) => setDraft({ ...draft, sensitivity: event.target.value as Draft["sensitivity"] })}
          >
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 text-xs dark:border-[#272c38]/90 dark:bg-[#12151c]">
          <span>
            <strong className="block font-bold text-slate-900 dark:text-slate-100">Pop up alerts from</strong>
            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
              This severity and higher open a centered popup. Lower levels stay in Alerts.
            </span>
          </span>
          <select
            className={SELECT_CLS}
            value={draft.popupMinSeverity}
            onChange={(event) => setDraft({ ...draft, popupMinSeverity: event.target.value as AlertSeverity })}
          >
            {(["INFO", "WARNING", "HIGH", "CRITICAL"] as const).map((severity) => (
              <option key={severity} value={severity}>
                {label(severity)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 text-xs dark:border-[#272c38]/90 dark:bg-[#12151c]">
          <span>
            <strong className="block font-bold text-slate-900 dark:text-slate-100">Suggest alternatives</strong>
            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">Compare other setups when a position weakens</span>
          </span>
          <input
            type="checkbox"
            checked={draft.includeAlternatives}
            onChange={(event) => setDraft({ ...draft, includeAlternatives: event.target.checked })}
            className="h-4 w-4 accent-blue-400"
          />
        </label>

        <div className="rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 text-xs dark:border-[#272c38]/90 dark:bg-[#12151c]">
          <strong className="block font-bold text-slate-900 dark:text-slate-100">Notification channels</strong>
          <label className="mt-1.5 flex items-center gap-2 text-[11.5px] text-slate-500 dark:text-slate-400">
            <input type="checkbox" checked disabled className="accent-blue-400" />
            In-app popup (always on)
          </label>
          <label className="mt-1 flex cursor-pointer items-center gap-2 text-[11.5px] text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={draft.browser}
              disabled={permission === "denied" || permission === "unsupported"}
              onChange={(event) => void toggleBrowser(event.target.checked)}
              className="accent-blue-400"
            />
            Browser notification for urgent alerts when the tab is in the background
            {permission === "denied" ? " (blocked in your browser)" : ""}
          </label>
          <AlertSoundToggle />
        </div>
      </div>

      {/* External notification channels */}
      <div className="rounded-xl border border-slate-200/90 bg-slate-50/75 p-3.5 text-xs dark:border-[#272c38]/90 dark:bg-[#12151c]">
        <strong className="block font-bold text-slate-900 dark:text-slate-100">Alerts outside the app</strong>
        <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
          Receive alerts through Telegram or your own notification service when the app is closed. Save a channel, then send a test to check it works.
        </span>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            Telegram chat id
            <input
              aria-label="Telegram chat id"
              placeholder="e.g. 123456789"
              value={draft.telegramChatId}
              onChange={(event) => setDraft({ ...draft, telegramChatId: event.target.value })}
              className={INPUT_CLS}
            />
            <span className="font-normal text-slate-500 dark:text-slate-400">Message the TradeBuddy bot first, then paste your chat id.</span>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            Webhook URL (https)
            <input
              aria-label="Webhook URL"
              placeholder="https://…"
              value={draft.webhookUrl}
              onChange={(event) => setDraft({ ...draft, webhookUrl: event.target.value })}
              className={INPUT_CLS}
            />
            <span className="font-normal text-slate-500 dark:text-slate-400">An HTTPS POST of each alert - for Slack, ntfy, an email relay.</span>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            Send from
            <select
              aria-label="Send outside the app from"
              className={SELECT_CLS}
              value={draft.externalMinSeverity}
              onChange={(event) => setDraft({ ...draft, externalMinSeverity: event.target.value as AlertSeverity })}
            >
              {(["WARNING", "HIGH", "CRITICAL"] as const).map((severity) => (
                <option key={severity} value={severity}>
                  {label(severity)} and above
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={testState.isLoading || channelsDirty || (!saved.telegramChatId && !saved.webhookUrl)}
            onClick={() => void sendTest()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-200 dark:hover:border-slate-600"
          >
            <Send size={11} aria-hidden />
            {testState.isLoading ? "Sending…" : "Send test alert"}
          </button>
          {channelsDirty && <span className="text-[11px] text-slate-500 dark:text-slate-400">Save first - the test goes to the saved channels.</span>}
          {testResult && (
            <span className={`text-[11px] font-semibold ${testResult.tone === "error" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`} role="status">
              {testResult.text}
            </span>
          )}
        </div>
      </div>

      {/* Collapsible Threshold Accordions */}
      <div className="flex flex-col gap-2">
        {GROUPS.map((group) => (
          <details
            key={group.title}
            open={group.title === "Risk"}
            className="group overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/75 dark:border-[#272c38]/90 dark:bg-[#12151c]"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100/70 dark:text-slate-100 dark:hover:bg-[#171b24]">
              <span className="flex items-center gap-2">
                <ChevronDown size={13} className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden />
                {group.title}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">View thresholds and explanations</span>
            </summary>
            <div className="grid grid-cols-1 gap-2 border-t border-slate-200/80 p-3 dark:border-[#272c38]/80 sm:grid-cols-2">
              {group.fields.map(({ key, title, hint }) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#272c38] dark:bg-[#171b24]"
                >
                  <span className="min-w-0">
                    <strong className="block font-semibold text-slate-900 dark:text-slate-100">{title}</strong>
                    <span className="block text-[10.5px] leading-snug text-slate-500 dark:text-slate-400">{hint}</span>
                  </span>
                  <input
                    inputMode="decimal"
                    aria-label={title}
                    value={draft[key]}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                    className={`${INPUT_CLS} !w-24 shrink-0 text-right font-semibold tabular-nums`}
                  />
                </label>
              ))}
            </div>
          </details>
        ))}
      </div>

      <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 text-xs dark:border-[#272c38]/90 dark:bg-[#12151c]">
        <span>
          <strong className="block font-bold text-slate-900 dark:text-slate-100">Expiry reminders (hours before)</strong>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Comma-separated, e.g. 48, 24, 4, 1</span>
        </span>
        <input
          aria-label="Expiry reminders"
          value={draft.expiryReminderHours}
          onChange={(event) => setDraft({ ...draft, expiryReminderHours: event.target.value })}
          className={`${INPUT_CLS} !w-36 shrink-0 text-right font-semibold tabular-nums`}
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/80 pt-3 dark:border-[#272c38]/80">
        <span className="text-xs" role="status">
          {message && (
            <span className={`font-semibold ${message.tone === "error" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
              {message.text}
            </span>
          )}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={state.isLoading || Object.keys(data.overrides).length === 0}
            onClick={() => void save(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-slate-600"
          >
            <RotateCcw size={11} aria-hidden />
            Use {label(data.riskLevel).toLowerCase()} defaults
          </button>
          <button
            type="button"
            disabled={state.isLoading}
            onClick={() => void save()}
            className="cursor-pointer rounded-lg border border-blue-600 bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 dark:border-blue-500/45 dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-500/25"
          >
            {state.isLoading ? "Saving…" : "Save alert settings"}
          </button>
        </div>
      </div>

      <p className="m-0 text-[11px] text-slate-500 dark:text-slate-400">
        Stale-data, risk-limit, invalidation and max-loss alerts always apply. Alerts never place, change or cancel an order.
      </p>
    </div>
  );
}

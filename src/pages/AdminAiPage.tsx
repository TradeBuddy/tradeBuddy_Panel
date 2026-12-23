import { useState, type FormEvent } from "react";
import { KeyRound, Loader2, Sparkles } from "lucide-react";
import { useGetAiAdminQuery, useRemoveAiKeyMutation, useSaveAiAdminMutation, useTestAiMutation, type AiAdminDto, type AiMode, type AiSettingsInput } from "../api/aiAdminApi";
import type { ApiErrorShape } from "../api/baseApi";
import { istDateTime } from "../api/subscriptionTypes";
import { PasswordInput } from "../components/PasswordInput";

const MODES: Array<{ value: AiMode; title: string; text: string }> = [
  { value: "OFF", title: "Off", text: "Setups are not sent to the AI. Users can still ask it to explain a setup." },
  { value: "SHOW", title: "Show only", text: "Users see the AI's opinion next to each setup. Ready, Watch and Avoid stay as the rules set them." },
  { value: "DECIDE", title: "Can hold back", text: "The AI can also move a Ready setup to Watch or Avoid, with its reason. It can never make a setup Ready." },
];
const VERDICT: Record<string, { text: string; cls: string }> = {
  READY: { text: "No objection", cls: "text-profit" },
  WATCH: { text: "Wait", cls: "text-amber-700 dark:text-amber-300" },
  AVOID: { text: "Avoid", cls: "text-loss" },
};
const words = (value: string) => value.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

export function keyStatus(ai: AiAdminDto): string {
  if (ai.keyUnreadable) return "The saved key can't be read any more. Enter it again.";
  if (ai.source === "ADMIN") return `Key saved, ending in ${ai.keyHint}.`;
  if (ai.source === "ENV") return `Using the key in the server's .env file, ending in ${ai.keyHint}. Save one here to replace it.`;
  return "No key yet. AI features are off until you add one.";
}

function Form({ ai }: { ai: AiAdminDto }) {
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(ai.model);
  const [mode, setMode] = useState<AiMode>(ai.mode);
  const [refreshMinutes, setRefresh] = useState(String(ai.refreshMinutes));
  const [maxReviewsPerHour, setMax] = useState(String(ai.maxReviewsPerHour));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [save, saving] = useSaveAiAdminMutation();
  const [remove, removing] = useRemoveAiKeyMutation();
  const [test, testing] = useTestAiMutation();
  const busy = saving.isLoading || removing.isLoading;
  const error = (saving.error ?? removing.error) as ApiErrorShape | undefined;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    testing.reset();
    const input: AiSettingsInput = { model: model.trim(), mode, refreshMinutes: Number(refreshMinutes), maxReviewsPerHour: Number(maxReviewsPerHour), ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}) };
    await save(input).unwrap().then(() => setApiKey("")).catch(() => undefined);
  };
  const input = "w-full rounded-lg border border-solid border-border bg-surface px-3 py-2 text-sm text-ink";
  const field = "flex flex-col gap-1 text-xs font-bold text-ink";
  const hint = "text-xs font-normal text-ink-muted";

  return (
    <form onSubmit={(e) => void submit(e)} className="card flex flex-col gap-5 p-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className={field}>
          OpenAI API key
          <PasswordInput className={`${input} pr-10`} toggleLabel="API key" autoComplete="off" placeholder={ai.source === "ADMIN" ? "Leave empty to keep the saved key" : "sk-…"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          <span className={hint}><KeyRound size={12} className="mr-1 inline" aria-hidden />{keyStatus(ai)}</span>
        </label>
        <label className={field}>
          Model
          <input className={input} value={model} onChange={(e) => setModel(e.target.value)} required maxLength={80} />
          <span className={hint}>The model name from your OpenAI account, for example gpt-4o-mini, which costs much less than gpt-4o.</span>
        </label>
      </div>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 p-0 text-xs font-bold text-ink">What the AI may do to Ready, Watch and Avoid</legend>
        <div className="grid gap-2 md:grid-cols-3">
          {MODES.map((m) => (
            <label key={m.value} className={`flex cursor-pointer items-start gap-2 rounded-xl border border-solid p-3 ${mode === m.value ? "border-primary" : "border-border"}`}>
              <input type="radio" name="ai-mode" className="mt-0.5" checked={mode === m.value} onChange={() => setMode(m.value)} />
              <span><strong className="block text-sm text-ink">{m.title}</strong><span className={hint}>{m.text}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {mode !== "OFF" && (
        <div className="grid gap-4 md:grid-cols-2">
          <label className={field}>
            Check a setup again after (minutes)
            <input className={input} type="number" min={5} max={120} value={refreshMinutes} onChange={(e) => setRefresh(e.target.value)} required />
            <span className={hint}>A new headline about the stock triggers a check sooner.</span>
          </label>
          <label className={field}>
            Most checks per hour
            <input className={input} type="number" min={1} max={1000} value={maxReviewsPerHour} onChange={(e) => setMax(e.target.value)} required />
            <span className={hint}>Limits what OpenAI charges you. At the limit, setups keep the status the rules gave them.</span>
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn-primary" disabled={busy}>{saving.isLoading ? "Saving…" : "Save"}</button>
        <button type="button" className="btn-secondary" disabled={busy || testing.isLoading || !ai.configured} onClick={() => void test()}>
          {testing.isLoading ? <><Loader2 size={13} className="animate-spin" aria-hidden /> Testing…</> : "Test saved key"}
        </button>
        {ai.source === "ADMIN" || ai.keyUnreadable ? (
          confirmRemove ? (
            <>
              <button type="button" className="btn-secondary text-loss" disabled={busy} onClick={() => void remove().unwrap().then(() => { setMode("OFF"); setConfirmRemove(false); }).catch(() => undefined)}>Remove key and turn off</button>
              <button type="button" className="btn-secondary" onClick={() => setConfirmRemove(false)}>Cancel</button>
            </>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => setConfirmRemove(true)}>Remove key</button>
          )
        ) : null}
        <span role="status" className="text-xs font-bold">
          {error ? <span className="text-loss">{error.message}</span>
            : testing.isError ? <span className="text-loss">{(testing.error as ApiErrorShape).message}</span>
            : testing.data ? <span className="text-profit">The AI answered in {(testing.data.ms / 1000).toFixed(1)} s</span>
            : saving.isSuccess ? <span className="text-profit">Saved</span> : null}
        </span>
      </div>
    </form>
  );
}

/** Admin > AI settings: the key, the model, what the AI may do to a signal, and its latest verdicts. */
export function AdminAiPage() {
  const { data: ai, isError, refetch } = useGetAiAdminQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  return (
    <div className="page flex flex-col gap-5">
      <header>
        <h1 className="m-0 flex items-center gap-2 text-xl font-extrabold text-ink"><Sparkles size={20} aria-hidden /> AI settings</h1>
        <p className="m-0 mt-1 text-sm text-ink-muted">The rules find each setup. The AI then reads the same facts and the latest headlines, and says if there is a reason to wait or avoid.</p>
      </header>
      {isError && <p className="m-0 text-sm font-bold text-loss" role="alert">Couldn't load the AI settings. <button type="button" className="btn-secondary" onClick={() => void refetch()}>Retry</button></p>}
      {!ai && !isError && <p className="m-0 text-sm text-ink-muted">Loading…</p>}
      {ai && <Form ai={ai} />}
      {ai && (
        <section className="card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="m-0 text-sm font-bold text-ink">Latest AI checks</h2>
            <span className="text-xs text-ink-muted">{ai.reviewsLastHour} of {ai.maxReviewsPerHour} used in the last hour</span>
          </div>
          {ai.lastError && <p className="m-0 mt-2 text-xs font-bold text-loss" role="alert">{ai.lastError.message}{ai.pausedUntil ? ` - trying again after ${istDateTime(ai.pausedUntil)}` : ""}</p>}
          {ai.recent.length === 0 ? (
            <p className="m-0 mt-2 text-sm text-ink-muted">{ai.mode === "OFF" ? "Checks are off." : "None yet. Setups are checked while the market is open."}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs text-ink">
                <thead><tr className="text-ink-muted"><th className="py-2 pr-3">Time</th><th className="py-2 pr-3">Setup</th><th className="py-2 pr-3">Rules</th><th className="py-2 pr-3">AI</th><th className="py-2">Reason</th></tr></thead>
                <tbody>
                  {ai.recent.map((r) => (
                    <tr key={r.id} className="border-0 border-t border-solid border-border align-top">
                      <td className="whitespace-nowrap py-2 pr-3">{istDateTime(r.createdAt)}</td>
                      <td className="py-2 pr-3"><strong>{r.underlying}</strong> {words(r.strategy)}<span className="block text-ink-muted">{words(r.market)}{r.side === "BUY" || r.side === "SELL" ? ` · ${r.side}` : ""}</span></td>
                      <td className="py-2 pr-3">{words(r.ruleStatus)}</td>
                      <td className={`whitespace-nowrap py-2 pr-3 font-bold ${VERDICT[r.verdict]?.cls ?? ""}`}>{VERDICT[r.verdict]?.text ?? r.verdict}{!r.applied && <span className="block font-normal text-ink-muted">shown only</span>}</td>
                      <td className="min-w-[220px] py-2">{r.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

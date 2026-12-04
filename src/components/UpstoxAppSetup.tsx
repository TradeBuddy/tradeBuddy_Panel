import { Check, Copy, ExternalLink, KeyRound } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import type { ApiErrorShape } from "../api/baseApi";
import { useGetUpstoxAppQuery, useRemoveUpstoxAppMutation, useSaveUpstoxAppMutation } from "../api/connectionApi";

const UPSTOX_APPS_URL = "https://account.upstox.com/developer/apps";

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked - the value is still selectable */
    }
  };
  return (
    <div className="grid gap-1">
      <span className="text-2xs font-semibold text-ink-muted">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">
        <code className="min-w-0 flex-1 select-all break-all rounded border border-border bg-surface px-2 py-1 text-2xs text-ink">{value}</code>
        <button type="button" className="btn-secondary inline-flex shrink-0 items-center gap-1 text-2xs" onClick={() => void copy()} aria-label={`Copy ${label}`}>
          {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

/**
 * The user's own Upstox API app. Upstox's standard ("Indie") apps only let the
 * account that created them sign in, so each user creates one (free, about five
 * minutes) and saves its API key and secret here - their Upstox logins then go
 * through it. The secret is stored encrypted and never sent back.
 */
export function UpstoxAppSetup() {
  const { data } = useGetUpstoxAppQuery();
  const [save, saveState] = useSaveUpstoxAppMutation();
  const [remove, removeState] = useRemoveUpstoxAppMutation();
  const [editing, setEditing] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");

  if (!data) return null;
  const showForm = !data.configured || editing;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await save({ apiKey: apiKey.trim(), apiSecret: apiSecret.trim() }).unwrap();
      setApiSecret("");
      setEditing(false);
    } catch {
      /* shown below */
    }
  };

  const saveError = (saveState.error as ApiErrorShape | undefined)?.message;

  return (
    <section className="mt-4 rounded-xl border border-border bg-surface p-4 text-left shadow-sm" aria-label="Your Upstox API app">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary" aria-hidden>
          <KeyRound size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-sm font-bold text-ink">Your Upstox API app</h2>
          <p className="m-0 mt-0.5 text-2xs text-ink-muted">
            {data.configured
              ? "Your Upstox logins go through your own API app."
              : "Upstox only lets each account sign in through its own API app. Create yours once (free, about 5 minutes), then connect."}
          </p>
        </div>
      </div>

      {!showForm && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-2xs">
          <Check size={15} className="text-profit" aria-hidden />
          <span className="text-ink">
            API key <code className="rounded bg-surface-alt px-1">{data.apiKey}</code> saved.
          </span>
          <span className="ml-auto flex gap-2">
            <button type="button" className="card-action card-action-link text-2xs" onClick={() => setEditing(true)}>
              Change
            </button>
            <button type="button" className="card-action card-action-link text-2xs" disabled={removeState.isLoading} onClick={() => void remove()}>
              Remove
            </button>
          </span>
        </div>
      )}

      {showForm && (
        <>
          <ol className="mb-0 mt-3 grid gap-2 pl-4 text-2xs text-ink-muted">
            <li>
              Open{" "}
              <a href={UPSTOX_APPS_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-primary">
                Upstox → Developer apps <ExternalLink size={11} aria-hidden />
              </a>{" "}
              (sign in with your Upstox account) and create a new app. Any name works, e.g. "TradeBuddy".
            </li>
            <li>
              Paste these into the app, exactly as shown:
              <div className="mt-1.5 grid gap-2">
                <CopyField label="Redirect URL" value={data.redirectUri} />
                {data.webhookUrl && <CopyField label="Notifier webhook URL (optional)" value={data.webhookUrl} />}
              </div>
            </li>
            <li>Create the app, then copy its API Key and API Secret below.</li>
          </ol>

          <form
            className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
            onSubmit={submit}
          >
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor="upstox-api-key" className="!mb-0 text-2xs font-semibold text-ink-muted">
                API Key
              </label>
              <input
                id="upstox-api-key"
                required
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                className="h-10 w-full min-w-0 rounded-xl border border-border bg-surface-alt !px-3 !py-2 text-xs text-ink"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor="upstox-api-secret" className="!mb-0 text-2xs font-semibold text-ink-muted">
                API Secret
              </label>
              <input
                id="upstox-api-secret"
                required
                type="password"
                autoComplete="off"
                value={apiSecret}
                onChange={(event) => setApiSecret(event.target.value)}
                className="h-10 w-full min-w-0 rounded-xl border border-border bg-surface-alt !px-3 !py-2 text-xs text-ink"
              />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="submit"
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-0 !bg-[#2962ff] !px-4 !py-0 text-xs font-extrabold text-white shadow-sm transition-colors hover:!bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={saveState.isLoading}
              >
                {saveState.isLoading ? "Saving…" : "Save"}
              </button>
              {editing && (
                <button
                  type="button"
                  className="btn-secondary h-10 whitespace-nowrap rounded-xl px-3 text-xs"
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </button>
              )}
            </div>
            {saveError && <p className="m-0 text-2xs text-loss md:col-span-3" role="alert">{saveError}</p>}
            <p className="m-0 text-2xs text-ink-faint md:col-span-3">The secret is stored encrypted and only used to sign you in to Upstox.</p>
          </form>
        </>
      )}
    </section>
  );
}

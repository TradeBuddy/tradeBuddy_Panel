import { useState } from "react";
import { Loader2, MessageCircle, RotateCw, Unlink } from "lucide-react";
import { useGetWhatsAppStatusQuery, useRelinkWhatsAppMutation, useRestartWhatsAppMutation, type WhatsAppStatusDto } from "../../api/whatsappAdminApi";

/** States where something is about to change - checked every few seconds (a QR code also refreshes about every 20s). */
const BUSY = new Set(["STARTING", "QR", "AUTHENTICATING"]);

/** "+919812345678" -> "+91 98123 45678" */
const prettyNumber = (number: string | null) =>
  number && /^\+91\d{10}$/.test(number) ? `+91 ${number.slice(3, 8)} ${number.slice(8)}` : number ?? "";

export function headlineFor(status: WhatsAppStatusDto | undefined): string {
  if (!status) return "Checking…";
  switch (status.state) {
    case "DISABLED":
      return "Off - sign-up codes are not sent on WhatsApp";
    case "STARTING":
      return "Starting WhatsApp…";
    case "QR":
      return "Scan the QR code to link the WhatsApp account";
    case "AUTHENTICATING":
      return "Linking…";
    case "READY":
      return `Connected - codes are sent from ${prettyNumber(status.account?.number ?? null) || "the linked account"}`;
    default:
      return "Not connected - reconnecting automatically";
  }
}

/**
 * Admin dashboard: the WhatsApp account that sends sign-up verification codes (whatsapp-web.js on the server). Shows
 * whether it is connected, the QR code to link it, and buttons to reconnect or switch to another number.
 */
export function WhatsAppLinkCard({ dark, surfaceClass }: { dark: boolean; surfaceClass: string }) {
  const [fast, setFast] = useState(true);
  const { data, isError, refetch } = useGetWhatsAppStatusQuery(undefined, { pollingInterval: fast ? 3_000 : 30_000, skipPollingIfUnfocused: true });
  const [restart, restartState] = useRestartWhatsAppMutation();
  const [relink, relinkState] = useRelinkWhatsAppMutation();
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const busy = !data || BUSY.has(data.state);
  if (busy !== fast) setFast(busy);

  const ready = data?.state === "READY";
  const off = data?.state === "DISABLED";
  const tone = !data ? "neutral" : ready ? "emerald" : off ? "neutral" : data.state === "QR" || data.state === "STARTING" || data.state === "AUTHENTICATING" ? "amber" : "rose";
  const accent = { emerald: "border-l-emerald-500", amber: "border-l-amber-500", rose: "border-l-rose-500", neutral: "border-l-slate-400" }[tone];
  const iconTone = {
    emerald: dark ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" : "border-emerald-200 bg-emerald-50 text-emerald-700",
    amber: dark ? "border-amber-500/35 bg-amber-500/15 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-800",
    rose: dark ? "border-rose-500/35 bg-rose-500/15 text-rose-300" : "border-rose-200 bg-rose-50 text-rose-700",
    neutral: dark ? "border-slate-600 bg-slate-700/30 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600",
  }[tone];
  const muted = dark ? "text-slate-300" : "text-slate-600";
  const button = `inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-solid px-3 py-1.5 text-xs font-bold transition disabled:cursor-wait disabled:opacity-60 ${
    dark ? "border-[#363d4d] bg-[#171b24] text-slate-200 hover:border-blue-500/50" : "border-slate-300 bg-white text-slate-800 hover:border-blue-400"
  }`;

  const act = async (run: () => Promise<unknown>) => {
    await run();
    setFast(true);
    void refetch();
  };

  return (
    <section aria-label="WhatsApp verification" className={`flex flex-col gap-4 rounded-[20px] border border-l-[4px] p-5 ${accent} ${surfaceClass}`}>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-solid ${iconTone}`}>
            <MessageCircle size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <span className={`text-xs font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>WhatsApp verification</span>
            <h2 className={`m-0 mt-0.5 text-base font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{headlineFor(data)}</h2>
            <p className={`m-0 mt-1 text-sm ${muted}`}>
              New users get their sign-up code as a WhatsApp message from this account.
              {ready && data?.account?.name ? ` It shows as "${data.account.name}".` : ""}
            </p>
            {off && (
              <p className={`m-0 mt-1.5 text-xs ${muted}`}>
                Set <code>WHATSAPP_WEB_ENABLED=true</code> in the backend's .env and restart it. Until then, development servers write codes to the
                backend log and production can't send them.
              </p>
            )}
            {data?.error && !ready && !off && (
              <p className="m-0 mt-1.5 text-xs font-bold text-rose-500" role="alert">{data.error}</p>
            )}
            {isError && (
              <p className="m-0 mt-1.5 text-xs font-bold text-rose-500" role="alert">
                Couldn't load the WhatsApp status.{" "}
                <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-xs font-bold underline" onClick={() => void refetch()}>
                  Retry
                </button>
              </p>
            )}
          </div>
        </div>
        {data && !off && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={button} disabled={restartState.isLoading} onClick={() => void act(() => restart().unwrap())}>
              {restartState.isLoading ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <RotateCw size={13} aria-hidden />} Reconnect
            </button>
            {ready &&
              (confirmUnlink ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <span className={muted}>Unlink this number?</span>
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg border-0 bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                    disabled={relinkState.isLoading}
                    onClick={() => void act(async () => { await relink().unwrap(); setConfirmUnlink(false); })}
                  >
                    {relinkState.isLoading ? "Unlinking…" : "Unlink"}
                  </button>
                  <button type="button" className={button} onClick={() => setConfirmUnlink(false)}>Cancel</button>
                </span>
              ) : (
                <button type="button" className={button} onClick={() => setConfirmUnlink(true)}>
                  <Unlink size={13} aria-hidden /> Use another number
                </button>
              ))}
            {!ready && (
              <button
                type="button"
                className={button}
                disabled={relinkState.isLoading}
                title="Clears the saved WhatsApp login and opens WhatsApp Web fresh - use it when the QR code doesn't show up"
                onClick={() => void act(() => relink().unwrap())}
              >
                {relinkState.isLoading ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Unlink size={13} aria-hidden />} Start over (new QR)
              </button>
            )}
          </div>
        )}
      </div>

      {data?.state === "QR" && data.qrDataUrl && (
        <div className={`flex flex-col items-start gap-4 rounded-2xl border border-solid p-4 sm:flex-row ${dark ? "border-[#272c38] bg-[#10131a]" : "border-slate-200 bg-slate-50"}`}>
          <img src={data.qrDataUrl} alt="WhatsApp link QR code" width={200} height={200} className="rounded-xl bg-white p-2" />
          <ol className={`m-0 flex flex-col gap-1.5 pl-5 text-sm ${muted}`}>
            <li>On the phone with the number that should send codes, open <strong>WhatsApp</strong>.</li>
            <li>Go to <strong>Settings → Linked devices → Link a device</strong>.</li>
            <li>Point the phone at this QR code. It refreshes about every 20 seconds - this page keeps up.</li>
            <li className="mt-1 list-none text-xs">
              Use a dedicated number, not a personal one: this works through WhatsApp Web (whatsapp-web.js), which WhatsApp doesn't officially
              support, and it may block a number that sends a lot of messages.
            </li>
          </ol>
        </div>
      )}
      {data && BUSY.has(data.state) && data.state !== "QR" && (
        <p className={`m-0 flex items-center gap-2 text-xs ${muted}`}>
          <Loader2 size={13} className="animate-spin" aria-hidden /> {data.state === "STARTING"
            ? "Opening WhatsApp Web - this takes a few seconds. No QR code after a minute? Press Start over (new QR)."
            : "Finishing the link…"}
        </p>
      )}
    </section>
  );
}

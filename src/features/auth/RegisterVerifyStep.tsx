import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Clock3, Loader2, MessageCircle, RotateCw } from "lucide-react";
import {
  useResendRegistrationCodeMutation,
  useVerifyRegistrationMutation,
  type RegistrationChallenge,
} from "../../api/authApi";
import type { ApiErrorShape } from "../../api/baseApi";
import type { AuthResponse } from "../../api/types";
import { OtpInput } from "../../components/OtpInput";

/** "4:05" */
export const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

type Problem = { message: string; code: string; attemptsLeft?: number };

/** Codes after which the current code can't be used any more - only a new one helps. */
const CODE_DEAD = new Set(["OTP_EXPIRED", "OTP_ATTEMPTS_EXCEEDED"]);

/**
 * Sign-up step 2: the code sent to the user's WhatsApp. Shows how long the code lasts, lets them ask for a new one
 * once the wait is over, and explains each refusal (wrong code with attempts left, expired code, too many tries, the
 * sign-up itself lapsed).
 */
export function RegisterVerifyStep({
  challenge: initial,
  phoneDisplay,
  onVerified,
  onChangeNumber,
}: {
  challenge: RegistrationChallenge;
  /** The number as the user typed it, formatted - they know it, so it isn't masked here. */
  phoneDisplay: string;
  onVerified: (session: AuthResponse) => void;
  /** Back to the form, details kept (also the way out when the sign-up has lapsed). */
  onChangeNumber: () => void;
}) {
  const [challenge, setChallenge] = useState(initial);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [problem, setProblem] = useState<Problem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lapsed, setLapsed] = useState(false);
  const [verify, verifyState] = useVerifyRegistrationMutation();
  const [resend, resendState] = useResendRegistrationCodeMutation();
  const submitted = useRef<string | null>(null);
  /** Bumped to remount the boxes (and focus the first) after a wrong code or a new code. */
  const [round, setRound] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const expiresIn = new Date(challenge.codeExpiresAt).getTime() - now;
  const expired = expiresIn <= 0;
  const resendAt = challenge.resendAvailableAt ? new Date(challenge.resendAvailableAt).getTime() : null;
  const resendIn = resendAt === null ? null : resendAt - now;
  const codeDead = expired || (problem !== null && (CODE_DEAD.has(problem.code) || problem.attemptsLeft === 0));
  const complete = code.length === challenge.codeLength;

  const submit = async (value: string) => {
    if (value.length !== challenge.codeLength || codeDead || lapsed || verifyState.isLoading) return;
    submitted.current = value;
    setNotice(null);
    try {
      const session = await verify({ verificationId: challenge.verificationId, code: value }).unwrap();
      onVerified(session);
    } catch (raw) {
      const error = raw as ApiErrorShape;
      if (error.status === 410) setLapsed(true);
      setProblem({ message: error.message, code: error.code, attemptsLeft: error.details?.attemptsLeft as number | undefined });
      if (error.code === "OTP_INVALID") {
        setCode("");
        setRound((r) => r + 1);
      }
    }
  };

  // Submits by itself once every box is filled (not again for a code that was just refused).
  useEffect(() => {
    if (complete && submitted.current !== code) void submit(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, complete]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(code);
  };

  const askAgain = async () => {
    setNotice(null);
    try {
      const next = await resend({ verificationId: challenge.verificationId }).unwrap();
      setNow(Date.now()); // count the new code's times from now, not from the last tick
      setChallenge(next);
      setCode("");
      setProblem(null);
      submitted.current = null;
      setRound((r) => r + 1);
      setNotice(`We've sent a new code to WhatsApp. Only the newest code works.`);
    } catch (raw) {
      const error = raw as ApiErrorShape;
      if (error.status === 410) setLapsed(true);
      const retry = error.details?.retryAfterSeconds;
      if (typeof retry === "number") {
        const at = Date.now();
        setNow(at);
        setChallenge((c) => ({ ...c, resendAvailableAt: new Date(at + retry * 1000).toISOString() }));
      }
      if (error.code === "OTP_RESEND_LIMIT") setChallenge((c) => ({ ...c, resendAvailableAt: null, resendsLeft: 0 }));
      setProblem({ message: error.message, code: error.code });
    }
  };

  const expiryTone = expired
    ? "text-rose-600 dark:text-rose-300"
    : expiresIn <= 60_000
      ? "text-amber-600 dark:text-amber-300"
      : "text-slate-500 dark:text-slate-400";

  return (
    <form onSubmit={onSubmit} className="mx-auto my-auto flex w-full max-w-[400px] flex-col" aria-labelledby="verify-title">
      <button
        type="button"
        onClick={onChangeNumber}
        className="mb-5 inline-flex w-fit cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-bold text-slate-500 hover:text-[#2962ff] dark:text-slate-400 dark:hover:text-blue-400"
      >
        <ArrowLeft size={14} aria-hidden /> Back to your details
      </button>

      <div className="text-center">
        <span
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-solid border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400"
          aria-hidden
        >
          <MessageCircle size={22} />
        </span>
        <p className="m-0 mt-4 text-xs font-extrabold uppercase tracking-[0.14em] text-[#2962ff] dark:text-blue-400">Verify your number</p>
        <h1 id="verify-title" className="m-0 mt-2 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
          Check your WhatsApp
        </h1>
        <p className="m-0 mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Enter the {challenge.codeLength}-digit code we sent on WhatsApp to{" "}
          <strong className="whitespace-nowrap font-bold text-slate-800 dark:text-slate-200">{phoneDisplay}</strong>.{" "}
          <button
            type="button"
            onClick={onChangeNumber}
            className="cursor-pointer border-0 bg-transparent p-0 text-xs font-bold text-[#2962ff] hover:underline dark:text-blue-400"
          >
            Change number
          </button>
        </p>
      </div>

      <div className="mt-6">
        <OtpInput
          key={round}
          value={code}
          onChange={(next) => {
            setCode(next);
            if (problem?.code === "OTP_INVALID" && (problem.attemptsLeft ?? 1) > 0) setProblem(null);
          }}
          length={challenge.codeLength}
          disabled={codeDead || lapsed || verifyState.isLoading}
          invalid={problem?.code === "OTP_INVALID"}
          autoFocus
          label="WhatsApp verification code"
          describedBy="otp-expiry"
        />
        <p id="otp-expiry" aria-live="polite" className={`m-0 mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold ${expiryTone}`}>
          <Clock3 size={13} aria-hidden />
          {lapsed ? "This sign-up has expired" : expired ? "This code has expired" : <span>Code expires in <span className="tabular-nums">{clock(expiresIn)}</span></span>}
        </p>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        {challenge.delivery === "server-log" && (
          <div role="note" className="rounded-xl border border-solid border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-200">
            WhatsApp isn't switched on for this server (WHATSAPP_WEB_ENABLED), so no message was sent. In development the
            code is written to the backend console instead (look for "WhatsApp code not sent").
          </div>
        )}
        {problem && (
          <div role="alert" className="rounded-xl border border-solid border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
            {problem.message}
          </div>
        )}
        {!problem && expired && !lapsed && (
          <div role="alert" className="rounded-xl border border-solid border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-200">
            This code has expired. {challenge.resendAvailableAt ? "Ask for a new one below." : "Go back and start again."}
          </div>
        )}
        {notice && !problem && (
          <div role="status" className="rounded-xl border border-solid border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200">
            {notice}
          </div>
        )}

        {lapsed ? (
          <button
            type="button"
            onClick={onChangeNumber}
            className="mt-1 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-[#2962ff] px-5 text-sm font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(41,98,255,0.58)] transition hover:bg-[#1e53e5]"
          >
            Start again
          </button>
        ) : (
          <button
            type="submit"
            disabled={!complete || codeDead || verifyState.isLoading}
            className="mt-1 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-[#2962ff] px-5 text-sm font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(41,98,255,0.58)] transition hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {verifyState.isLoading && <Loader2 size={15} className="animate-spin" aria-hidden />}
            {verifyState.isLoading ? "Verifying…" : "Verify & create account"}
          </button>
        )}

        {!lapsed && (
          <div className="flex flex-col items-center gap-1 text-center">
            {resendIn === null ? (
              <p className="m-0 text-xs font-semibold text-slate-500 dark:text-slate-400">
                No more codes can be sent for this sign-up.{" "}
                <button type="button" onClick={onChangeNumber} className="cursor-pointer border-0 bg-transparent p-0 text-xs font-bold text-[#2962ff] hover:underline dark:text-blue-400">
                  Start again
                </button>
              </p>
            ) : resendIn > 0 ? (
              <p className="m-0 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Didn't get it? You can resend the code in <span className="tabular-nums">{clock(resendIn)}</span>
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void askAgain()}
                disabled={resendState.isLoading}
                className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-extrabold text-[#2962ff] hover:underline disabled:cursor-wait disabled:opacity-60 dark:text-blue-400"
              >
                {resendState.isLoading ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <RotateCw size={13} aria-hidden />}
                {resendState.isLoading ? "Sending…" : "Resend code on WhatsApp"}
              </button>
            )}
            {resendIn !== null && (
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {challenge.resendsLeft} {challenge.resendsLeft === 1 ? "resend" : "resends"} left
              </span>
            )}
          </div>
        )}

        <p className="m-0 mt-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-center text-[11px] leading-relaxed text-slate-500 dark:bg-[#10131a] dark:text-slate-400">
          The message comes from TradeBuddy's WhatsApp number. Make sure WhatsApp is set up on this number - we
          don't send codes by SMS.
        </p>
      </div>
    </form>
  );
}

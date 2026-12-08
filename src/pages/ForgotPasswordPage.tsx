import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { KeyRound, Loader2, MailCheck } from "lucide-react";
import { useForgotPasswordMutation } from "../api/authApi";
import type { ApiErrorShape } from "../api/baseApi";
import { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AUTH_PRIMARY_BUTTON_CLASS, AUTH_SECONDARY_BUTTON_CLASS, AuthCard, AuthNotice } from "../components/AuthCard";

/** Seconds before "Resend" is offered - the server sends at most one email a minute per account. */
export const RESEND_AFTER_SECONDS = 60;

/**
 * Step 1 of password recovery: the user gives their email and gets a reset link. The answer is the same whether or not
 * the email has an account, so the screen never says which.
 */
export function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(() => (location.state as { email?: string } | null)?.email ?? "");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [request, state] = useForgotPasswordMutation();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const send = async (address: string) => {
    setError(null);
    try {
      await request({ email: address }).unwrap();
      setSentTo(address);
      setWait(RESEND_AFTER_SECONDS);
    } catch (e) {
      const err = e as ApiErrorShape;
      setError(err.status === 429 ? "Too many attempts. Please wait a few minutes and try again." : (err.message ?? "Couldn't send the link. Please try again."));
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!address) return setError("Enter your email address.");
    void send(address);
  };

  if (sentTo) {
    return (
      <AuthCard
        icon={<MailCheck size={22} />}
        tone="green"
        title="Check your email"
        subtitle={
          <>
            If an account exists for <strong className="font-bold text-slate-800 dark:text-slate-200">{sentTo}</strong>, we've sent a link to reset
            the password. It works once and expires in 30 minutes.
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <AuthNotice tone="info">Can't find it? Check your spam or promotions folder, and make sure the address above is the one you signed up with.</AuthNotice>
          {error && <AuthNotice tone="error">{error}</AuthNotice>}
          <Link to="/login" className={AUTH_PRIMARY_BUTTON_CLASS}>
            Back to sign in
          </Link>
          <button type="button" className={AUTH_SECONDARY_BUTTON_CLASS} disabled={wait > 0 || state.isLoading} onClick={() => void send(sentTo)}>
            {state.isLoading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null}
            {wait > 0 ? `Resend link in ${wait}s` : "Resend link"}
          </button>
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-1 text-xs font-bold text-[#2962ff] hover:underline dark:text-blue-400"
            onClick={() => {
              setSentTo(null);
              setError(null);
            }}
          >
            Use a different email
          </button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard icon={<KeyRound size={22} />} title="Forgot your password?" subtitle="Enter the email you use for TradeBuddy and we'll send you a link to choose a new password.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <label htmlFor="forgot-email" className={AUTH_LABEL_CLASS}>
            Email address
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={AUTH_INPUT_CLASS}
            autoFocus
          />
        </div>
        {error && <AuthNotice tone="error">{error}</AuthNotice>}
        <button type="submit" className={AUTH_PRIMARY_BUTTON_CLASS} disabled={state.isLoading}>
          {state.isLoading && <Loader2 size={15} className="animate-spin" aria-hidden />}
          {state.isLoading ? "Sending…" : "Send reset link"}
        </button>
      </form>
    </AuthCard>
  );
}

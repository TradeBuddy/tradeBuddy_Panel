import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, KeyRound, Link2Off, Loader2 } from "lucide-react";
import { useCheckResetLinkMutation, useResetPasswordMutation } from "../api/authApi";
import { getToken, type ApiErrorShape } from "../api/baseApi";
import { useAppDispatch } from "../app/hooks";
import { loggedOut } from "../features/auth/authSlice";
import { PasswordInput } from "../components/PasswordInput";
import { PasswordStrength } from "../components/PasswordStrength";
import { MIN_PASSWORD_LENGTH } from "../features/auth/passwordStrength";
import { AUTH_INPUT_CLASS, AUTH_LABEL_CLASS, AUTH_PRIMARY_BUTTON_CLASS, AuthCard, AuthNotice } from "../components/AuthCard";

/** The reset link carries the token in the fragment (#token=...), which never reaches a server or a Referer header. */
export const tokenFromHash = (hash: string) => new URLSearchParams(hash.replace(/^#/, "")).get("token");

const PASSWORD_INPUT_CLASS = AUTH_INPUT_CLASS.replace("px-3.5", "pl-3.5 pr-10");

type Phase = { kind: "checking" } | { kind: "invalid" } | { kind: "form"; email: string } | { kind: "done" };

/** Step 2 of password recovery: opened from the emailed link, sets a new password. */
export function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  // Read once, then dropped from the address bar so it isn't left in history or on screen.
  const [token] = useState(() => tokenFromHash(location.hash));
  const [phase, setPhase] = useState<Phase>(token ? { kind: "checking" } : { kind: "invalid" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [check] = useCheckResetLinkMutation();
  const [reset, resetState] = useResetPasswordMutation();

  useEffect(() => {
    if (location.hash) navigate({ pathname: location.pathname }, { replace: true });
    if (!token) return;
    let live = true;
    check({ token })
      .unwrap()
      .then((result) => live && setPhase(result.valid ? { kind: "form", email: result.email } : { kind: "invalid" }))
      .catch(() => live && setPhase({ kind: "invalid" }));
    return () => {
      live = false;
    };
    // Runs once for the link that was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Your new password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== confirm) return setError("The two passwords don't match.");
    try {
      await reset({ token: token!, password }).unwrap();
      // Every session was signed out by the reset - including one in this browser.
      if (getToken()) dispatch(loggedOut());
      setPhase({ kind: "done" });
    } catch (e) {
      const err = e as ApiErrorShape;
      if (/expired|already been used/i.test(err.message ?? "")) setPhase({ kind: "invalid" });
      else setError(err.status === 429 ? "Too many attempts. Please wait a few minutes and try again." : (err.message ?? "Couldn't reset the password. Please try again."));
    }
  };

  if (phase.kind === "checking") {
    return (
      <AuthCard icon={<Loader2 size={22} className="animate-spin" />} title="Checking your link…" backToSignIn={false}>
        <div aria-busy="true" />
      </AuthCard>
    );
  }

  if (phase.kind === "invalid") {
    return (
      <AuthCard
        icon={<Link2Off size={22} />}
        tone="amber"
        title="This link can't be used"
        subtitle="Reset links work once and expire after 30 minutes, and only the newest link you asked for works. Ask for a new one below."
      >
        <Link to="/forgot-password" className={AUTH_PRIMARY_BUTTON_CLASS}>
          Send a new link
        </Link>
      </AuthCard>
    );
  }

  if (phase.kind === "done") {
    return (
      <AuthCard
        icon={<CheckCircle2 size={22} />}
        tone="green"
        title="Password updated"
        subtitle="For your security, every device that was signed in to your account has been signed out. Sign in with your new password."
        backToSignIn={false}
      >
        <Link to="/login" state={{ notice: "Your password has been reset. Sign in with your new password." }} className={AUTH_PRIMARY_BUTTON_CLASS}>
          Sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      icon={<KeyRound size={22} />}
      title="Choose a new password"
      subtitle={
        <>
          For <strong className="font-bold text-slate-800 dark:text-slate-200">{phase.email}</strong>. You'll be signed out everywhere else.
        </>
      }
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
        <div>
          <label htmlFor="reset-password" className={AUTH_LABEL_CLASS}>
            New password
          </label>
          <PasswordInput
            id="reset-password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter a new password"
            className={PASSWORD_INPUT_CLASS}
            toggleLabel="new password"
            aria-describedby="reset-password-strength"
            autoFocus
          />
          <PasswordStrength id="reset-password-strength" password={password} />
        </div>
        <div>
          <label htmlFor="reset-confirm" className={AUTH_LABEL_CLASS}>
            Confirm new password
          </label>
          <PasswordInput
            id="reset-confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter the new password"
            className={PASSWORD_INPUT_CLASS}
            toggleLabel="confirm password"
          />
        </div>
        {error && <AuthNotice tone="error">{error}</AuthNotice>}
        <button type="submit" className={AUTH_PRIMARY_BUTTON_CLASS} disabled={resetState.isLoading}>
          {resetState.isLoading && <Loader2 size={15} className="animate-spin" aria-hidden />}
          {resetState.isLoading ? "Saving…" : "Set new password"}
        </button>
      </form>
    </AuthCard>
  );
}

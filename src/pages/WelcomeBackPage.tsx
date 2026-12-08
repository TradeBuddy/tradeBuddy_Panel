import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Eye, EyeOff, Loader2, LockKeyhole, Sparkles, TrendingUp } from "lucide-react";
import { useGetPinStatusQuery, useSetPinMutation } from "../api/authApi";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { SegmentedPinInput } from "../components/SegmentedPinInput";

/** First sign-in PIN setup, then a short dashboard preparation welcome. */
export function WelcomeBackPage() {
  const { dark } = useAppTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const nextPath = (location.state as { nextPath?: string } | null)?.nextPath;
  const { data: pinStatus, isLoading, isError } = useGetPinStatusQuery();
  const [setPin, pinState] = useSetPinMutation();
  const [pin, setPinValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ready, setReady] = useState(false);
  const [pinSaved, setPinSaved] = useState(false);
  const [showDigits, setShowDigits] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!pinStatus?.pinSet && !pinSaved) return;
    const timer = window.setTimeout(() => setReady(true), 1800);
    return () => window.clearTimeout(timer);
  }, [pinStatus?.pinSet, pinSaved]);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => navigate("/", { replace: true }), 2200);
    return () => window.clearTimeout(timer);
  }, [ready, navigate]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    if (pin !== confirm) { setErrorMessage("Those PINs don’t match. Try again."); return; }
    try {
      await setPin({ pin }).unwrap();
      if (nextPath === "/onboarding/welcome") {
        navigate(nextPath, { replace: true });
        return;
      }
      setPinSaved(true);
    } catch (error) {
      const message = (error as { message?: string })?.message;
      setErrorMessage(message ?? "We couldn’t save your PIN. Please try again.");
    }
  };

  const surface = dark ? "border-[#272c38] bg-[#171b24] text-white" : "border-slate-200 bg-white text-slate-950";
  if (isLoading) return <main className="grid min-h-[75vh] place-items-center"><Loader2 className="animate-spin text-blue-500" /></main>;
  if (isError) return <main className="grid min-h-[75vh] place-items-center p-5"><p role="alert">We couldn’t check your account security. Refresh to try again.</p></main>;

  return (
    <main className={`grid min-h-[calc(100dvh-48px)] place-items-center p-5 ${dark ? "bg-[#0f1115]" : "bg-[#eaeff7]"}`}>
      <section className={`w-full max-w-md overflow-hidden rounded-3xl border shadow-xl ${surface}`}>
        <div className="h-1 bg-gradient-to-r from-blue-600 via-sky-400 to-emerald-400" />
        <div className="p-7 text-center sm:p-9">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-500"><span>{pinStatus?.pinSet ? ready ? <Check size={26} /> : <TrendingUp size={26} /> : <LockKeyhole size={25} />}</span></span>
          {pinStatus?.pinSet || pinSaved ? <>
            <p className="m-0 text-[11px] font-extrabold uppercase tracking-[.16em] text-blue-500">Welcome to TradeBuddy</p>
            <h1 className="m-0 mt-2 text-2xl font-extrabold">{ready ? "Your dashboard is ready" : "Getting your dashboard ready"}</h1>
            <p className={`mt-2 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>Loading your watchlists, market signals and saved preferences…</p>
            <div className="mx-auto mt-6 flex items-center justify-center gap-2 text-xs font-semibold text-blue-500"><Loader2 size={15} className="animate-spin" /> Preparing your workspace</div>
          </> : <>
            <p className="m-0 text-[11px] font-extrabold uppercase tracking-[.16em] text-blue-500">One quick security step</p>
            <h1 className="m-0 mt-2 text-2xl font-extrabold">Set your sign-in PIN</h1>
            <p className={`mt-2 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>You’ll use this 4-digit PIN each time you sign in after your password.</p>
            <form onSubmit={submit} className="mt-6 space-y-4 text-left">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowDigits((prev) => !prev)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                    dark ? "border-[#2c3446] bg-[#12151c] text-blue-400" : "border-slate-200 bg-slate-50 text-blue-700"
                  }`}
                >
                  {showDigits ? <EyeOff size={12} aria-hidden /> : <Eye size={12} aria-hidden />}
                  {showDigits ? "Hide digits" : "Show digits"}
                </button>
              </div>
              <SegmentedPinInput
                id="wb-pin"
                label="Create PIN"
                value={pin}
                onChange={(val) => {
                  setPinValue(val);
                  setErrorMessage("");
                }}
                dark={dark}
                showDigits={showDigits}
                autoFocus
                autoComplete="new-password"
              />
              <SegmentedPinInput
                id="wb-pin-confirm"
                label="Confirm PIN"
                value={confirm}
                onChange={(val) => {
                  setConfirm(val);
                  setErrorMessage("");
                }}
                dark={dark}
                showDigits={showDigits}
                invalid={pin.length === 4 && confirm.length === 4 && pin !== confirm}
                autoComplete="new-password"
              />
              {errorMessage && <p role="alert" className="m-0 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-500">{errorMessage}</p>}
              <p className={`m-0 flex items-center gap-1.5 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}><Sparkles size={12} /> Avoid repeated or sequential digits such as 1111 or 1234.</p>
              <button disabled={pinState.isLoading || pin.length !== 4 || confirm.length !== 4} className="mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-[#2962ff] text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{pinState.isLoading ? <><Loader2 size={15} className="animate-spin" /> Saving PIN…</> : "Save PIN & continue"}</button>
            </form>
          </>}
        </div>
      </section>
    </main>
  );
}

import { useEffect, type ReactNode } from "react";
import { Lock, Moon, Sun } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { PRIVACY_PATH, TERMS_PATH } from "../../features/legal/legal";
import { OnboardingStepper } from "./OnboardingStepper";
import { onboardingStepIndex, onboardingSteps } from "./steps";
import { useGetOnboardingStateQuery } from "../../api/onboardingApi";
import { useAppTheme } from "../../features/theme/ThemeProvider";

export function OnboardingShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { pathname } = useLocation();
  const { dark, toggleTheme } = useAppTheme();
  const { data } = useGetOnboardingStateQuery();
  const steps = onboardingSteps(Boolean(data?.subscriptionRequired) || pathname === "/onboarding/subscription");

  useEffect(() => {
    const scroller = document.querySelector(".app-content-scroll");
    if (scroller) scroller.scrollTop = 0;
    window.scrollTo?.(0, 0);
  }, [pathname]);

  return (
    <main
      data-dashboard-themed="true"
      data-onboarding-shell="true"
      className={`flex min-h-[100dvh] flex-col justify-between transition-colors duration-200 ${
        dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"
      }`}
    >
      <div className={`mx-auto w-full px-4 py-4 sm:px-6 sm:py-5 ${wide ? "max-w-[1180px]" : "max-w-[860px]"}`}>
        <OnboardingStepper currentIndex={onboardingStepIndex(pathname, steps)} steps={steps} />
        {children}
      </div>

      <footer
        className={`border-t px-4 py-2.5 text-xs ${
          dark
            ? "border-[#272c38]/80 bg-[#141820]/70 text-slate-400"
            : "border-slate-300/80 bg-white/80 text-slate-600"
        }`}
      >
        <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Lock size={12} className={dark ? "text-blue-400" : "text-blue-700"} aria-hidden />
            Your data is protected and never sold.
          </span>
          <nav aria-label="Legal" className="ml-auto flex items-center gap-3 font-semibold">
            {[
              { to: TERMS_PATH, label: "Terms of Use" },
              { to: PRIVACY_PATH, label: "Privacy Policy" },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                target="_blank"
                rel="noreferrer"
                className={`no-underline ${dark ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-950"}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to Light mode" : "Switch to Dark mode"}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
              dark
                ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-blue-500/50 hover:text-blue-400"
                : "border-slate-300 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-white hover:text-blue-700"
            }`}
          >
            {dark ? <Sun size={12} className="text-amber-400" aria-hidden /> : <Moon size={12} className="text-blue-600" aria-hidden />}
            {dark ? "Light" : "Dark"}
          </button>
        </div>
      </footer>
    </main>
  );
}

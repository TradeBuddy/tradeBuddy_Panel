import { Check } from "lucide-react";
import { useAppTheme } from "../../features/theme/ThemeProvider";
import { ONBOARDING_STEPS, type OnboardingStepMeta } from "./steps";

export function OnboardingStepper({ currentIndex, steps = ONBOARDING_STEPS }: { currentIndex: number; steps?: OnboardingStepMeta[] }) {
  const { dark } = useAppTheme();
  const safeIndex = Math.max(0, Math.min(steps.length - 1, currentIndex));

  return (
    <div
      className={`mb-4 rounded-2xl border px-3.5 py-2 shadow-sm ${
        dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-300/90 bg-white"
      }`}
    >
      {/* Desktop / tablet: full horizontal stepper */}
      <ol className="hidden items-center justify-center gap-2 sm:flex list-none m-0 p-0">
        {steps.map((step, index) => {
          const isComplete = index < safeIndex;
          const isCurrent = index === safeIndex;
          return (
            <li key={step.key} className="flex items-center gap-2">
              <div
                className={`flex items-center gap-2 rounded-full border px-3 py-1 transition-colors ${
                  isComplete
                    ? dark
                      ? "border-emerald-500/35 bg-emerald-500/15"
                      : "border-emerald-300 bg-emerald-50"
                    : isCurrent
                      ? dark
                        ? "border-blue-500/50 bg-blue-500/15"
                        : "border-blue-300 bg-blue-50"
                      : dark
                        ? "border-[#272c38] bg-[#12151c]"
                        : "border-slate-200 bg-[#f4f7fc]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold transition-colors ${
                    isComplete
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                        ? "bg-[#2962ff] text-white"
                        : dark
                          ? "bg-slate-800 text-slate-400"
                          : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {isComplete ? <Check size={12} strokeWidth={3} aria-hidden /> : index + 1}
                </span>
                <span
                  className={`text-xs ${
                    isComplete
                      ? dark
                        ? "font-bold text-emerald-300"
                        : "font-bold text-emerald-800"
                      : isCurrent
                        ? dark
                          ? "font-extrabold text-white"
                          : "font-extrabold text-slate-950"
                        : dark
                          ? "font-semibold text-slate-400"
                          : "font-semibold text-slate-600"
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <span
                  className={`h-[2px] w-6 rounded-full ${
                    isComplete ? "bg-emerald-500" : dark ? "bg-[#272c38]" : "bg-slate-300"
                  }`}
                  aria-hidden
                />
              )}
            </li>
          );
        })}
      </ol>

      {/* Mobile: compact progress */}
      <div className="sm:hidden">
        <div className="mb-2 flex items-center justify-between">
          <span className={`text-xs font-semibold ${dark ? "text-slate-400" : "text-slate-600"}`}>
            Step {safeIndex + 1} of {steps.length}
          </span>
          <span className={`text-xs font-extrabold ${dark ? "text-blue-400" : "text-blue-700"}`}>
            {steps[safeIndex]?.label}
          </span>
        </div>
        <div className={`h-2 w-full overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
          <div
            className="h-full rounded-full bg-[#2962ff] transition-all"
            style={{ width: `${((safeIndex + 1) / Math.max(1, steps.length)) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}

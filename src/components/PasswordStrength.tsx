import { useMemo } from "react";
import { AlertTriangle, Check, Circle } from "lucide-react";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { evaluatePassword, type StrengthLevel } from "../features/auth/passwordStrength";

export interface PasswordStrengthProps {
  password: string;
  /** Put this id in the password field's aria-describedby so screen readers read the checklist with it. */
  id: string;
  /** The user's name, email and similar; a password containing them is marked weak. */
  userInputs?: ReadonlyArray<string | null | undefined>;
  /** For a password change: the current password, which the new one must differ from (adds a required rule). */
  differentFrom?: string;
  /** Overrides the app theme (the change-password dialog passes its own). */
  dark?: boolean;
}

const SEGMENT_FILL: Record<StrengthLevel, string> = {
  0: "bg-rose-500",
  1: "bg-rose-500",
  2: "bg-amber-500",
  3: "bg-lime-500",
  4: "bg-emerald-500",
};

const LABEL_TONE: Record<"light" | "dark", Record<StrengthLevel, string>> = {
  light: { 0: "text-rose-600", 1: "text-rose-600", 2: "text-amber-600", 3: "text-lime-700", 4: "text-emerald-600" },
  dark: { 0: "text-rose-400", 1: "text-rose-400", 2: "text-amber-400", 3: "text-lime-400", 4: "text-emerald-400" },
};

/**
 * A strength meter and requirements checklist for a new password. Only the server's rule (8+ characters, and for a
 * change, differing from the current password) is marked required; the rest are suggestions that raise the score.
 */
export function PasswordStrength({ password, id, userInputs, differentFrom, dark: darkProp }: PasswordStrengthProps) {
  const theme = useAppTheme();
  const dark = darkProp ?? theme.dark;
  const result = useMemo(
    () => evaluatePassword(password, { userInputs, differentFrom }),
    // userInputs is usually a fresh array literal; its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [password, differentFrom, (userInputs ?? []).join("\u0000")],
  );
  const typed = password.length > 0;
  // A short password still lights the first segment red, so typing visibly moves the meter.
  const filled = !typed ? 0 : Math.max(1, result.level);
  const tone = dark ? "dark" : "light";

  return (
    <div
      id={id}
      className={`mt-2 rounded-xl border border-solid px-3 py-2.5 ${
        dark ? "border-[#272c38] bg-[#10131a]" : "border-slate-200 bg-slate-50/80"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-bold ${dark ? "text-slate-300" : "text-slate-700"}`}>Password strength</span>
        <span
          aria-live="polite"
          className={`text-[11px] font-extrabold ${typed ? LABEL_TONE[tone][result.level] : dark ? "text-slate-500" : "text-slate-400"}`}
        >
          {typed ? result.label : "Not entered"}
        </span>
      </div>

      <div
        role="meter"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={typed ? result.level : 0}
        aria-valuetext={typed ? result.label : "Not entered"}
        className="mt-1.5 grid grid-cols-4 gap-1"
      >
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            aria-hidden
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              segment <= filled ? SEGMENT_FILL[result.level] : dark ? "bg-[#262c3a]" : "bg-slate-200"
            }`}
          />
        ))}
      </div>

      <ul aria-label="Password requirements" className="m-0 mt-2.5 grid list-none grid-cols-1 gap-x-3 gap-y-1 p-0 sm:grid-cols-2">
        {result.rules.map((rule) => {
          const missingRequired = rule.required && !rule.met && typed;
          const textTone = rule.met
            ? dark
              ? "text-slate-200"
              : "text-slate-800"
            : missingRequired
              ? dark
                ? "text-rose-300"
                : "text-rose-700"
              : dark
                ? "text-slate-400"
                : "text-slate-500";
          return (
            <li key={rule.id} className={`flex items-start gap-1.5 text-[11px] leading-snug ${textTone}`}>
              {rule.met ? (
                <Check size={12} strokeWidth={3} className="mt-[1px] shrink-0 text-emerald-500" aria-hidden />
              ) : (
                <Circle
                  size={12}
                  className={`mt-[1px] shrink-0 ${missingRequired ? "text-rose-500" : dark ? "text-slate-600" : "text-slate-300"}`}
                  aria-hidden
                />
              )}
              <span>
                {rule.label}
                {rule.required && (
                  <span className={`ml-1 text-[10px] font-bold ${dark ? "text-slate-500" : "text-slate-400"}`}>
                    (required)
                  </span>
                )}
                <span className="sr-only">{rule.met ? " – done" : " – not yet"}</span>
              </span>
            </li>
          );
        })}
      </ul>

      {typed && result.warning && (
        <p
          className={`m-0 mt-2 flex items-start gap-1.5 text-[11px] font-semibold leading-snug ${
            dark ? "text-amber-300" : "text-amber-700"
          }`}
        >
          <AlertTriangle size={12} className="mt-[1px] shrink-0" aria-hidden />
          {result.warning}
        </p>
      )}
    </div>
  );
}

import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  /** What the field holds, for the toggle's screen-reader label ("Show <label>"). Defaults to "password". */
  toggleLabel?: string;
  /** Classes for the eye button; it is positioned inside the field on the right, so give the input right padding (pr-10). */
  toggleClassName?: string;
  /** Classes for the wrapper (it is `relative`). */
  wrapperClassName?: string;
}

const DEFAULT_TOGGLE_CLASS =
  "absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-[#1e2432] dark:hover:text-slate-200";

/**
 * A password field with an eye button that shows or hides what was typed. It starts hidden every time it mounts, so a
 * dialog or form that unmounts its fields never reopens with a password on show.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { toggleLabel = "password", toggleClassName = DEFAULT_TOGGLE_CLASS, wrapperClassName = "", disabled, ...input },
  ref,
) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={`relative ${wrapperClassName}`.trim()}>
      <input ref={ref} {...input} disabled={disabled} type={visible ? "text" : "password"} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={`${visible ? "Hide" : "Show"} ${toggleLabel}`}
        aria-pressed={visible}
        aria-controls={input.id}
        title={`${visible ? "Hide" : "Show"} ${toggleLabel}`}
        disabled={disabled}
        className={toggleClassName}
      >
        {visible ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
      </button>
    </div>
  );
});

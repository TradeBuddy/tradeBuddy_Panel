import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

interface SegmentedPinInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  length?: number;
  dark?: boolean;
  showDigits?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  autoComplete?: string;
}

/**
 * Bank-grade segmented numeric PIN entry (4 discrete digit boxes with paste & keyboard nav).
 */
export function SegmentedPinInput({
  id,
  label,
  value,
  onChange,
  length = 4,
  dark = true,
  showDigits = false,
  autoFocus = false,
  disabled = false,
  invalid = false,
  autoComplete = "one-time-code",
}: SegmentedPinInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, index) => value[index] ?? "");

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    refs.current[clamped]?.focus();
    refs.current[clamped]?.select?.();
  };

  const commitChars = (chars: string[]) => {
    onChange(chars.join("").replace(/\D/g, "").slice(0, length));
  };

  const handleChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[index] = "";
      commitChars(next);
      return;
    }

    if (clean.length > 1) {
      const incoming = clean.slice(0, length).split("");
      const next = Array.from({ length }, (_, i) => incoming[i] ?? digits[i] ?? "");
      commitChars(next);
      focusBox(Math.min(incoming.length, length - 1));
      return;
    }

    const next = [...digits];
    next[index] = clean;
    commitChars(next);
    if (index + 1 < length) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      const next = [...digits];
      next[index - 1] = "";
      commitChars(next);
      focusBox(index - 1);
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusBox(index - 1);
      return;
    }
    if (event.key === "ArrowRight" && index + 1 < length) {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    event.preventDefault();
    const start = pasted.length >= length ? 0 : index;
    const next = [...digits];
    for (let offset = 0; offset < pasted.length && start + offset < length; offset += 1) {
      next[start + offset] = pasted[offset] ?? "";
    }
    commitChars(next);
    focusBox(Math.min(start + pasted.length, length - 1));
  };

  return (
    <div>
      <label
        htmlFor={`${id}-0`}
        className={`mb-2 block text-xs font-bold ${dark ? "text-slate-200" : "text-slate-700"}`}
      >
        {label}
      </label>
      <div className="grid grid-cols-4 gap-2.5">
        {digits.map((digit, index) => {
          const filled = digit.length > 0;
          return (
            <input
              key={index}
              ref={(el) => {
                refs.current[index] = el;
              }}
              id={`${id}-${index}`}
              type={showDigits ? "text" : "password"}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={1}
              autoFocus={autoFocus && index === 0}
              autoComplete={index === 0 ? autoComplete : "off"}
              disabled={disabled}
              value={digit}
              aria-label={index === 0 ? label : `${label} digit ${index + 1}`}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={(e) => handlePaste(index, e)}
              onFocus={(e) => e.currentTarget.select()}
              className={`h-12 w-full rounded-xl border-2 text-center text-lg font-extrabold tabular-nums outline-none transition-all disabled:cursor-not-allowed disabled:opacity-55 ${
                invalid
                  ? dark
                    ? "border-rose-500/70 bg-rose-500/10 text-rose-200 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/15"
                    : "border-rose-400 bg-rose-50/70 text-rose-900 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/15"
                  : filled
                    ? dark
                      ? "border-blue-500/65 bg-blue-500/10 text-white focus:border-blue-400 focus:ring-4 focus:ring-blue-500/20"
                      : "border-blue-600/80 bg-blue-50/70 text-slate-950 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15"
                    : dark
                      ? "border-[#2a3142] bg-[#10141d] text-white hover:border-[#3b455d] focus:border-blue-400 focus:bg-[#0d1119] focus:ring-4 focus:ring-blue-500/20"
                      : "border-slate-300 bg-slate-50/80 text-slate-950 hover:border-slate-400 focus:border-[#2962ff] focus:bg-white focus:ring-4 focus:ring-[#2962ff]/15"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";

/**
 * A one-time-code field drawn as separate boxes. Typing moves forward, Backspace moves back, arrows move, and pasting
 * (or the phone's autofill, via autocomplete="one-time-code" on the first box) fills every box at once.
 */
export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  invalid = false,
  autoFocus = false,
  label = "Verification code",
  describedBy,
}: {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  label?: string;
  describedBy?: string;
}) {
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (autoFocus) boxes.current[0]?.focus();
  }, [autoFocus]);

  const focus = (index: number) => {
    const box = boxes.current[Math.max(0, Math.min(length - 1, index))];
    box?.focus();
    box?.select();
  };

  /** Puts `incoming` digits in from box `index` onward (boxes fill left to right, so never past the first empty one). */
  const fill = (index: number, incoming: string) => {
    const clean = incoming.replace(/\D/g, "");
    if (!clean) return;
    const from = clean.length >= length ? 0 : Math.min(index, value.length);
    const next = (value.slice(0, from) + clean + value.slice(from + clean.length)).slice(0, length);
    onChange(next);
    focus(from + clean.length);
  };

  const onKeyDown = (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      if (digits[index]) onChange(value.slice(0, index) + value.slice(index + 1));
      else if (index > 0) {
        onChange(value.slice(0, index - 1) + value.slice(index));
        focus(index - 1);
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focus(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focus(index + 1);
    }
  };

  const onPaste = (index: number) => (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    fill(index, event.clipboardData.getData("text"));
  };

  const tone = invalid
    ? "border-rose-400 bg-rose-50/60 text-rose-700 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/60 dark:bg-rose-500/10 dark:text-rose-200"
    : "border-slate-300/90 bg-slate-50/70 text-slate-950 focus:border-[#2962ff] focus:ring-[#2962ff]/10 dark:border-[#2c3446] dark:bg-[#0e1118] dark:text-white dark:focus:border-[#5b8dff]";

  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className="flex justify-center gap-2 sm:gap-2.5">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            boxes.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          pattern="[0-9]*"
          maxLength={length}
          aria-label={`Digit ${index + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          value={digit}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            const typed = event.target.value.replace(/\D/g, "");
            if (!typed) return;
            // Typing over a filled box gives two characters: keep the new one. Anything longer is a code being
            // autofilled or typed fast - spread it across the boxes.
            if (typed.length === 2 && digit) fill(index, typed[0] === digit ? typed[1] : typed[0]);
            else fill(index, typed);
          }}
          onKeyDown={onKeyDown(index)}
          onPaste={onPaste(index)}
          className={`h-12 w-10 rounded-xl border border-solid text-center text-lg font-extrabold tabular-nums outline-none transition focus:bg-white focus:ring-4 disabled:opacity-60 dark:focus:bg-[#0b0e14] sm:h-14 sm:w-12 ${tone}`}
        />
      ))}
    </div>
  );
}

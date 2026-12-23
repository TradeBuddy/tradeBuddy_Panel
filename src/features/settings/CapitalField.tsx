import { Wallet } from "lucide-react";

/** The least worth sizing a trade from; the server's upper limit is ₹10,000 crore. */
export const MIN_CAPITAL = 1_000;
export const MAX_CAPITAL = 1e11;

const QUICK = [
  { label: "₹50,000", value: 50_000 },
  { label: "₹1 lakh", value: 100_000 },
  { label: "₹5 lakh", value: 500_000 },
  { label: "₹10 lakh", value: 1_000_000 },
  { label: "₹25 lakh", value: 2_500_000 },
];

export const validCapital = (v: number | null): v is number => v !== null && v >= MIN_CAPITAL && v <= MAX_CAPITAL;

/** 500000 -> "₹5 lakh" - so a missing or extra zero is easy to notice. */
export function capitalInWords(v: number): string {
  const f = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return v >= 1e7 ? `₹${f(v / 1e7)} crore` : v >= 1e5 ? `₹${f(v / 1e5)} lakh` : `₹${f(v)}`;
}

/** "How much money do you trade with?" - one amount box and quick picks. Null = not entered. */
export function CapitalField({ value, onChange, dark }: { value: number | null; onChange: (value: number | null) => void; dark: boolean }) {
  const muted = dark ? "text-slate-400" : "text-slate-500";
  return (
    <div>
      <label className={`flex items-center gap-2 rounded-xl border px-4 py-3 focus-within:border-[#2962ff] ${dark ? "border-[#363d4d] bg-[#12151c]" : "border-slate-300 bg-white"}`}>
        <Wallet size={18} className={muted} aria-hidden />
        <span className={`text-lg font-bold ${muted}`}>₹</span>
        <input
          aria-label="Trading capital"
          inputMode="numeric"
          autoComplete="off"
          placeholder="5,00,000"
          value={value === null ? "" : value.toLocaleString("en-IN")}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
            onChange(digits ? Number(digits) : null);
          }}
          className={`w-full min-w-0 border-0 bg-transparent text-lg font-extrabold tabular-nums outline-none ${dark ? "text-white placeholder:text-slate-600" : "text-slate-900 placeholder:text-slate-300"}`}
        />
      </label>
      <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Quick amounts">
        {QUICK.map((q) => (
          <button
            key={q.value}
            type="button"
            aria-pressed={value === q.value}
            onClick={() => onChange(q.value)}
            className={`cursor-pointer rounded-full border border-solid px-3.5 py-1.5 text-xs font-bold transition-colors ${
              value === q.value ? "border-[#2962ff] bg-[#2962ff] text-white" : dark ? "border-[#2b3140] bg-[#12151c] text-slate-300 hover:border-[#3a4357]" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
            }`}
          >
            {q.label}
          </button>
        ))}
      </div>
      {value !== null && !validCapital(value) ? (
        <p role="alert" className={`m-0 mt-2.5 text-xs font-semibold ${dark ? "text-rose-300" : "text-rose-700"}`}>
          {value < MIN_CAPITAL ? "Enter at least ₹1,000." : "That amount is too large."}
        </p>
      ) : (
        <p className={`m-0 mt-2.5 text-xs ${muted}`}>
          {value !== null && <strong className={dark ? "text-white" : "text-slate-900"}>{capitalInWords(value)}. </strong>}
          Enter only the money you actually trade with. We use it to suggest a safe trade size - no money is taken.
        </p>
      )}
    </div>
  );
}

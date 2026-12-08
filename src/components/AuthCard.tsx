import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, TrendingUp } from "lucide-react";

/** Classes shared by the stand-alone account screens (forgot / reset password), matching the sign-in page. */
export const AUTH_INPUT_CLASS =
  "h-11 w-full rounded-xl border border-slate-300/90 bg-slate-50/70 px-3.5 text-xs font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[#2962ff] focus:bg-white focus:ring-4 focus:ring-[#2962ff]/10 dark:border-[#2c3446] dark:bg-[#0e1118] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#5b8dff] dark:focus:bg-[#0b0e14]";
export const AUTH_PRIMARY_BUTTON_CLASS =
  "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-[#2962ff] px-5 text-sm font-extrabold text-white no-underline shadow-[0_10px_24px_-6px_rgba(41,98,255,0.58)] transition hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-55";
export const AUTH_SECONDARY_BUTTON_CLASS =
  "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-solid border-slate-300 bg-white px-5 text-sm font-extrabold text-slate-800 no-underline transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-55 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:bg-[#1b2230]";
export const AUTH_LABEL_CLASS = "mb-1.5 block text-xs font-bold text-slate-800 dark:text-slate-200";

/** A centred card for the account screens outside the app: brand, icon, title, the content and a way back to sign in. */
export function AuthCard({
  icon,
  tone = "blue",
  title,
  subtitle,
  children,
  backToSignIn = true,
}: {
  icon: ReactNode;
  tone?: "blue" | "green" | "amber";
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  backToSignIn?: boolean;
}) {
  const toneClass = {
    blue: "border-blue-200 bg-blue-50 text-[#2962ff] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400",
    green: "border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400",
    amber: "border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400",
  }[tone];
  return (
    <div
      data-dashboard-themed="true"
      className="flex min-h-[100dvh] w-full items-center justify-center bg-[#eaeff7] p-4 text-slate-900 transition-colors dark:bg-[#0b0e14] dark:text-slate-100"
    >
      <main className="w-full max-w-[440px]">
        <div className="mb-5 flex items-center justify-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2962ff] text-white shadow-sm">
            <TrendingUp size={16} aria-hidden />
          </span>
          <span className="text-sm font-extrabold tracking-tight text-slate-950 dark:text-white">TradeBuddy</span>
        </div>
        <section className="rounded-[24px] border border-solid border-slate-200/90 bg-white px-6 py-8 shadow-[0_24px_70px_-18px_rgba(15,23,42,0.18)] dark:border-[#272c38] dark:bg-[#151922] sm:px-9">
          <div className="text-center">
            <span className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-solid ${toneClass}`} aria-hidden>
              {icon}
            </span>
            <h1 className="m-0 mt-4 text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">{title}</h1>
            {subtitle && <p className="m-0 mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <div className="mt-6">{children}</div>
        </section>
        {backToSignIn && (
          <p className="m-0 mt-5 text-center">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 no-underline hover:text-[#2962ff] dark:text-slate-400 dark:hover:text-blue-400">
              <ArrowLeft size={13} aria-hidden /> Back to sign in
            </Link>
          </p>
        )}
      </main>
    </div>
  );
}

/** An inline message on the account screens. */
export function AuthNotice({ tone, children, role }: { tone: "error" | "info" | "success"; children: ReactNode; role?: "alert" | "status" }) {
  const cls = {
    error: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200",
    info: "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200",
    success: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200",
  }[tone];
  return (
    <div role={role ?? (tone === "error" ? "alert" : "status")} className={`rounded-xl border border-solid px-3.5 py-2.5 text-xs font-semibold leading-relaxed ${cls}`}>
      {children}
    </div>
  );
}

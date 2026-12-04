import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Briefcase, Star, Trophy, Zap } from "lucide-react";
import type { AdminUserCard } from "../../api/adminApi";
import { useAppTheme } from "../../features/theme/ThemeProvider";

const inr = (v: number | null | undefined): string => {
  if (v === null || v === undefined) return "—";
  return `${v < 0 ? "−" : ""}₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`;
};

const rel = (iso: string | null): string => {
  if (!iso) return "";
  const s = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

const humanLabel = (s: string | null | undefined): string => {
  if (!s) return "No type";
  return s
    .split("_")
    .map((w) => (w ? w[0] + w.slice(1).toLowerCase() : ""))
    .join(" ");
};

export function UserCard({ user }: { user: AdminUserCard }): JSX.Element {
  const navigate = useNavigate();
  const { dark } = useAppTheme();
  const totalPnl = user.realizedPnl + (user.unrealizedPnl ?? 0);
  const positive = totalPnl > 0;
  const negative = totalPnl < 0;
  const winRate = user.wins + user.losses > 0 ? Math.round((user.wins / (user.wins + user.losses)) * 100) : null;
  const hasTrades = (user.winningTrades ?? 0) + (user.losingTrades ?? 0) > 0;

  const seen = user.active
    ? "Active now"
    : user.lastSeenAt
      ? `Active ${rel(user.lastSeenAt)}`
      : `Joined ${new Date(user.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;

  const topBar = positive ? "bg-emerald-500" : negative ? "bg-rose-500" : dark ? "bg-slate-600" : "bg-slate-300";

  const pnlTextCls = (v: number | null | undefined) => {
    if (v === null || v === undefined || v === 0) return dark ? "text-slate-300" : "text-slate-700";
    return v > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400";
  };

  const tileCls = dark
    ? "rounded-xl border border-[#272c38]/90 bg-[#12151c] px-3 py-2"
    : "rounded-xl border border-slate-200/90 bg-[#f4f7fc] px-3 py-2";

  return (
    <button
      type="button"
      onClick={() => navigate(`/admin/users/${user.id}`)}
      className={`admin-user-card group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-[18px] border p-0 text-left transition-all hover:-translate-y-px ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.85)] hover:border-blue-500/50"
          : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] hover:border-blue-400 hover:shadow-md"
      }`}
    >
      <div className={`h-[3px] w-full shrink-0 ${topBar}`} aria-hidden />

      <div className="flex flex-1 flex-col gap-3 p-4">
        {/* Identity Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative shrink-0">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl border text-xs font-extrabold uppercase ${
                  dark
                    ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
                    : "border-blue-200 bg-blue-50 text-blue-700"
                }`}
              >
                {(user.name || user.email || "U").charAt(0)}
              </span>
              <span
                title={seen}
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 ${
                  dark ? "border-[#171b24]" : "border-white"
                } ${user.active ? "bg-emerald-500" : dark ? "bg-slate-600" : "bg-slate-400"}`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <strong
                  className={`truncate text-sm font-extrabold tracking-tight ${
                    dark ? "text-white group-hover:text-blue-400" : "text-slate-950 group-hover:text-blue-700"
                  }`}
                >
                  {user.name || user.email}
                </strong>
                {user.role === "ADMIN" && (
                  <span
                    className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${
                      dark
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                        : "border-amber-300 bg-amber-50 text-amber-800"
                    }`}
                  >
                    ADMIN
                  </span>
                )}
              </div>
              <span className={`block truncate text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>{user.email}</span>
            </div>
          </div>

          <ArrowUpRight
            size={15}
            className={`mt-1 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
              dark ? "text-slate-500 group-hover:text-blue-400" : "text-slate-400 group-hover:text-blue-700"
            }`}
            aria-hidden
          />
        </div>

        {/* Highlighted Net P&L Box */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 ${
            positive
              ? dark
                ? "border-emerald-500/35 bg-emerald-500/10"
                : "border-emerald-200 bg-emerald-50/75"
              : negative
                ? dark
                  ? "border-rose-500/35 bg-rose-500/10"
                  : "border-rose-200 bg-rose-50/75"
                : dark
                  ? "border-[#272c38] bg-[#12151c]"
                  : "border-slate-200 bg-[#f4f7fc]"
          }`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className={`text-xs font-bold ${dark ? "text-slate-300" : "text-slate-600"}`}>Total P&amp;L</span>
            <strong className={`text-xl font-extrabold tracking-tight tabular-nums ${pnlTextCls(totalPnl)}`}>
              {inr(totalPnl)}
            </strong>
          </div>
          {hasTrades && (
            <div className={`mt-1 flex items-center justify-between text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
              <span>
                Won <b className="font-bold text-emerald-600 dark:text-emerald-400">+{inr(user.grossProfit ?? 0)}</b> ({user.winningTrades ?? 0})
              </span>
              <span>
                Lost <b className={`font-bold ${(user.grossLoss ?? 0) < 0 ? "text-rose-600 dark:text-rose-400" : ""}`}>{inr(user.grossLoss ?? 0)}</b> ({user.losingTrades ?? 0})
              </span>
            </div>
          )}
        </div>

        {/* 2x2 Bento Metric Tiles */}
        <div className="grid grid-cols-2 gap-2">
          <div className={tileCls}>
            <span className={`block text-[10.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
              Realized
            </span>
            <strong className={`mt-0.5 block text-sm font-extrabold tabular-nums ${pnlTextCls(user.realizedPnl)}`}>
              {inr(user.realizedPnl)}
            </strong>
          </div>
          <div className={tileCls}>
            <span className={`block text-[10.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
              Unrealized
            </span>
            <strong className={`mt-0.5 block text-sm font-extrabold tabular-nums ${pnlTextCls(user.unrealizedPnl)}`}>
              {inr(user.unrealizedPnl)}
            </strong>
          </div>
          <div className={tileCls}>
            <span className={`block text-[10.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
              Invested
            </span>
            <strong className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
              {inr(user.invested)}
            </strong>
          </div>
          <div className={tileCls}>
            <span className={`block text-[10.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
              Win rate
            </span>
            <strong className={`mt-0.5 block text-sm font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
              {winRate === null ? "—" : `${winRate}%`}
              <small className={`ml-1.5 text-[11px] font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}>
                {user.wins}W/{user.losses}L
              </small>
            </strong>
          </div>
        </div>

        {/* Winning Trades Highlight */}
        {user.topWinners && user.topWinners.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Trophy size={12} className="shrink-0 text-amber-500" aria-hidden />
            {user.topWinners.map((w, i) => (
              <span
                key={i}
                title={`${w.strategy}${w.open ? " · still open, not all booked" : " · booked"}`}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  dark
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                {w.symbol} +{inr(w.pnl)}
              </span>
            ))}
          </div>
        )}

        {/* Tags & Open Symbols */}
        <div className="mt-auto flex flex-col gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <TagChip dark={dark}>{humanLabel(user.traderType)}</TagChip>
            <TagChip dark={dark}>{humanLabel(user.riskLevel)}</TagChip>
            <TagChip dark={dark} tone={user.autoPilot.enabled ? "good" : "neutral"}>
              <Zap size={10} aria-hidden />
              {user.autoPilot.enabled ? `Auto ${user.autoPilot.managed}/${user.autoPilot.maxPositions ?? "∞"}` : "Auto off"}
            </TagChip>
            <TagChip dark={dark}>
              <Briefcase size={10} aria-hidden /> {user.openPositions} open
            </TagChip>
            <TagChip dark={dark}>
              <Star size={10} aria-hidden /> {user.watchlistCount}
            </TagChip>
          </div>

          {user.topPositions.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {user.topPositions.map((p, i) => (
                <span
                  key={i}
                  title={`${p.strategy} · ${p.monitorStatus}`}
                  className={`rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold ${
                    dark
                      ? "border-blue-500/30 bg-blue-500/15 text-blue-300"
                      : "border-blue-200 bg-blue-50 text-blue-700"
                  }`}
                >
                  {p.symbol}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer Timestamp */}
      <div
        className={`flex items-center justify-between border-0 border-t border-solid px-4 py-2 text-[11px] font-medium ${
          dark
            ? "border-[#272c38]/80 bg-[#141820] text-slate-400"
            : "border-slate-200/80 bg-slate-50 text-slate-500"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${user.active ? "bg-emerald-500" : dark ? "bg-slate-600" : "bg-slate-400"}`} aria-hidden />
          {seen}
        </span>
        <span className={`font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>View details</span>
      </div>
    </button>
  );
}

function TagChip({
  children,
  tone = "neutral",
  dark,
}: {
  children: React.ReactNode;
  tone?: "good" | "neutral";
  dark: boolean;
}): JSX.Element {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
        tone === "good"
          ? dark
            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
            : "border-emerald-200 bg-emerald-50 text-emerald-700"
          : dark
            ? "border-[#272c38] bg-[#12151c] text-slate-300"
            : "border-slate-200 bg-slate-50 text-slate-700"
      }`}
    >
      {children}
    </span>
  );
}

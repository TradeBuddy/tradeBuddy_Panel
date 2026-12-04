import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Briefcase,
  LayoutGrid,
  RotateCcw,
  Search,
  Table2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useGetLiveUsersQuery } from "../api/adminApi";
import { useAdminUsersSocket } from "../features/admin/useAdminUsersSocket";
import { UserCard } from "../features/admin/UserCard";
import { useAppTheme } from "../features/theme/ThemeProvider";

const inr = (v: number): string => `${v < 0 ? "−" : ""}₹${Math.abs(Math.round(v)).toLocaleString("en-IN")}`;
const humanLabel = (s: string | null | undefined): string =>
  s
    ? s
        .split("_")
        .map((w) => (w ? w[0] + w.slice(1).toLowerCase() : ""))
        .join(" ")
    : "No type";

type Sort = "pnl-desc" | "pnl-asc" | "active" | "invested" | "name";
type Period = "all" | "today" | "custom";
type ViewMode = "cards" | "table";

/** Start of today in IST, as an ISO time. */
function istDayStart(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 330 * 60_000).toISOString();
}

function MiniStat({
  label,
  value,
  sub,
  icon: Icon,
  tone = "blue",
  dark,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  icon: LucideIcon;
  tone?: "blue" | "emerald" | "amber";
  dark: boolean;
}) {
  const iconCls = dark
    ? tone === "emerald"
      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
      : tone === "amber"
        ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
        : "border-blue-500/35 bg-blue-500/15 text-blue-400"
    : tone === "emerald"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : tone === "amber"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-blue-200 bg-blue-50 text-blue-700";

  return (
    <div
      className={`flex flex-col justify-between gap-2 rounded-[16px] border px-4 py-3.5 ${
        dark
          ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.8)]"
          : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${iconCls}`}>
          <Icon size={14} aria-hidden />
        </span>
        <span className={`text-xs font-bold ${dark ? "text-slate-300" : "text-slate-600"}`}>{label}</span>
      </div>
      <div>
        <strong className={`block text-xl font-extrabold tracking-tight tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
          {value}
        </strong>
        {sub && <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{sub}</span>}
      </div>
    </div>
  );
}

export function AdminUsersPage(): JSX.Element {
  const navigate = useNavigate();
  const { dark } = useAppTheme();
  const [period, setPeriod] = useState<Period>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const since = period === "today" ? istDayStart() : period === "custom" && customFrom ? new Date(customFrom).toISOString() : null;
  const { data: initial } = useGetLiveUsersQuery(since, { refetchOnMountOrArgChange: true });
  const { overview: live, connected } = useAdminUsersSocket(since);
  const overview = (live && (live.since ?? null) === since ? live : null) ?? initial ?? null;
  const periodLabel = overview?.since
    ? `since ${new Date(overview.since).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`
    : "all time";

  const [search, setSearch] = useState("");
  const [trader, setTrader] = useState("all");
  const [risk, setRisk] = useState("all");
  const [pilot, setPilot] = useState("all");
  const [status, setStatus] = useState("all");
  const [money, setMoney] = useState("all");
  const [sort, setSort] = useState<Sort>("pnl-desc");

  const traderTypes = useMemo(
    () => Array.from(new Set((overview?.users ?? []).map((u) => u.traderType).filter(Boolean))) as string[],
    [overview],
  );

  const users = useMemo(() => {
    let list = overview?.users ?? [];
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (u) =>
          (u.name || "").toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.traderType || "").toLowerCase().includes(q),
      );
    }
    if (trader !== "all") list = list.filter((u) => u.traderType === trader);
    if (risk !== "all") list = list.filter((u) => u.riskLevel === risk);
    if (pilot !== "all") list = list.filter((u) => u.autoPilot.enabled === (pilot === "on"));
    if (status !== "all") list = list.filter((u) => u.active === (status === "active"));
    const total = (u: (typeof list)[number]) => u.realizedPnl + (u.unrealizedPnl ?? 0);
    if (money !== "all") list = list.filter((u) => (money === "profit" ? total(u) > 0 : total(u) < 0));
    return [...list].sort((a, b) => {
      if (sort === "pnl-desc") return total(b) - total(a);
      if (sort === "pnl-asc") return total(a) - total(b);
      if (sort === "invested") return b.invested - a.invested;
      if (sort === "name") return (a.name || a.email).localeCompare(b.name || b.email);
      return Number(b.active) - Number(a.active) || total(b) - total(a);
    });
  }, [overview, search, trader, risk, pilot, status, money, sort]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    period !== "all" ||
    trader !== "all" ||
    risk !== "all" ||
    pilot !== "all" ||
    status !== "all" ||
    money !== "all" ||
    sort !== "pnl-desc";

  const resetFilters = () => {
    setSearch("");
    setPeriod("all");
    setCustomFrom("");
    setTrader("all");
    setRisk("all");
    setPilot("all");
    setStatus("all");
    setMoney("all");
    setSort("pnl-desc");
  };

  const s = overview?.summary;
  const netPnl = s ? s.totalRealizedPnl + s.totalUnrealizedPnl : 0;

  const cardSurface = dark
    ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)]"
    : "border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]";

  const controlCls = `h-9 cursor-pointer rounded-xl border !px-3 !py-0 text-xs font-semibold outline-none transition-colors ${
    dark
      ? "border-[#272c38] bg-[#12151c] text-slate-200 hover:border-[#363d4d] focus:border-blue-500/60 [color-scheme:dark]"
      : "border-slate-300 bg-[#f4f7fc] text-slate-800 hover:border-slate-400 focus:border-blue-500 focus:bg-white [color-scheme:light]"
  }`;

  const pnlColorCls = (v: number) =>
    v > 0 ? "text-emerald-600 dark:text-emerald-400" : v < 0 ? "text-rose-600 dark:text-rose-400" : dark ? "text-slate-300" : "text-slate-700";

  return (
    <div
      data-dashboard-themed="true"
      className={`admin-users-page min-h-full pb-10 transition-colors ${dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"}`}
    >
      {/* ── LIVE TELEMETRY RIBBON ─────────────────────────────────────── */}
      <div
        className={`border-0 border-b border-solid px-4 py-2 text-xs sm:px-6 ${
          dark
            ? "border-[#272c38]/90 bg-[#12151c] text-slate-400"
            : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`}
                aria-hidden
              />
              {connected ? "LIVE USER STREAM CONNECTED" : "CONNECTING LIVE STREAM…"}
            </span>
            {s && (
              <>
                <span className="opacity-35">|</span>
                <span className="font-semibold tabular-nums">
                  {s.activeNow} online · {s.totalOpenPositions} open positions
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-300 bg-slate-50 text-slate-700"
              }`}
            >
              Period: {periodLabel}
            </span>
            {overview && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-300 bg-slate-50 text-slate-700"
                }`}
              >
                Updated {new Date(overview.asOf).toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="page admin-users-content flex flex-col gap-5 pt-5">
        {/* ── HEADER + VIEW SWITCHER ──────────────────────────────────── */}
        <header className="admin-users-command flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                dark ? "border-blue-500/35 bg-blue-500/15 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              <Users size={11} aria-hidden /> Platform Traders
            </span>
            <h1 className={`m-0 mt-1.5 text-2xl font-extrabold tracking-tight sm:text-[1.75rem] ${dark ? "text-white" : "text-slate-950"}`}>
              Live User Management
            </h1>
            <p className={`m-0 mt-0.5 text-sm ${dark ? "text-slate-300" : "text-slate-600"}`}>
              Real-time P&amp;L, active positions, auto-pilot automation, and win performance across all user accounts.
            </p>
          </div>

          <div
            role="group"
            aria-label="Users layout view"
            className={`inline-flex w-fit items-center rounded-xl border p-0.5 ${
              dark ? "border-[#363d4d] bg-[#171b24]" : "border-slate-300 bg-white"
            }`}
          >
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              aria-pressed={viewMode === "cards"}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-3 py-1.5 text-xs font-bold transition-colors ${
                viewMode === "cards"
                  ? "bg-[#2962ff] text-white shadow-sm"
                  : dark
                    ? "bg-transparent text-slate-400 hover:text-slate-200"
                    : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid size={13} aria-hidden /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-pressed={viewMode === "table"}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-3 py-1.5 text-xs font-bold transition-colors ${
                viewMode === "table"
                  ? "bg-[#2962ff] text-white shadow-sm"
                  : dark
                    ? "bg-transparent text-slate-400 hover:text-slate-200"
                    : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Table2 size={13} aria-hidden /> Table
            </button>
          </div>
        </header>

        {/* ── SUMMARY BENTO ROW 1 (FINANCIAL SPOTLIGHT) + ROW 2 (KPI STRIP) ── */}
        {s && (
          <div className="flex flex-col gap-3.5">
          <div className="admin-users-overview grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              {/* Net P&L Spotlight */}
              <article
                className={`flex flex-col justify-between overflow-hidden rounded-[20px] border border-l-[4px] p-5 ${cardSurface} ${
                  netPnl >= 0 ? "border-l-emerald-500" : "border-l-rose-500"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className={`text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}>
                      Net P&amp;L (all users, {periodLabel})
                    </span>
                    <strong className={`mt-1 block text-3xl font-extrabold tracking-tight tabular-nums ${pnlColorCls(netPnl)}`}>
                      {inr(netPnl)}
                    </strong>
                  </div>
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                      netPnl >= 0
                        ? dark
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : dark
                          ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {netPnl >= 0 ? <TrendingUp size={18} aria-hidden /> : <TrendingDown size={18} aria-hidden />}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                      dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-[#f4f7fc] text-slate-700"
                    }`}
                  >
                    Realized <b className={`tabular-nums ${pnlColorCls(s.totalRealizedPnl)}`}>{inr(s.totalRealizedPnl)}</b>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                      dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-[#f4f7fc] text-slate-700"
                    }`}
                  >
                    Unrealized <b className={`tabular-nums ${pnlColorCls(s.totalUnrealizedPnl)}`}>{inr(s.totalUnrealizedPnl)}</b>
                  </span>
                </div>

                {overview?.excluded && overview.excluded.trades > 0 && (
                  <p className={`m-0 mt-2.5 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    Not in this period view: {overview.excluded.trades} earlier trade{overview.excluded.trades === 1 ? "" : "s"} · realized{" "}
                    {inr(overview.excluded.realizedPnl)} · unrealized {inr(overview.excluded.unrealizedPnl)}
                  </p>
                )}
              </article>

              {/* Winning Trades Spotlight */}
              <article className={`flex flex-col justify-between overflow-hidden rounded-[20px] border border-l-[4px] border-l-[#2962ff] p-5 ${cardSurface}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className={`text-xs font-bold ${dark ? "text-slate-400" : "text-slate-600"}`}>
                      Profits from winning trades ({periodLabel})
                    </span>
                    <strong className="mt-1 block text-3xl font-extrabold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                      +{inr(s.grossProfit ?? 0)}
                    </strong>
                  </div>
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                      dark
                        ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                        : "border-blue-200 bg-blue-50 text-blue-700"
                    }`}
                  >
                    <Trophy size={18} aria-hidden />
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                      dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-[#f4f7fc] text-slate-700"
                    }`}
                  >
                    <b className="text-emerald-600 dark:text-emerald-400">{s.winningTrades ?? 0}</b> winning trade
                    {s.winningTrades === 1 ? "" : "s"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                      dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-[#f4f7fc] text-slate-700"
                    }`}
                  >
                    <b className="text-emerald-600 dark:text-emerald-400">{s.profitableUsers ?? 0}</b> of {s.totalUsers} users in profit
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                      dark ? "border-[#272c38] bg-[#12151c] text-slate-300" : "border-slate-200 bg-[#f4f7fc] text-slate-700"
                    }`}
                  >
                    Losing trades <b className="text-rose-600 dark:text-rose-400">{inr(s.grossLoss ?? 0)}</b> ({s.losingTrades ?? 0})
                  </span>
                </div>
              </article>
            </div>

            <div className="admin-users-kpis grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <MiniStat label="Users" value={s.totalUsers} icon={Users} tone="blue" dark={dark} />
              <MiniStat label="Active now" value={s.activeNow} sub="Live right now" icon={Activity} tone="emerald" dark={dark} />
              <MiniStat label="Auto-pilot on" value={s.autoPilotOn} icon={Zap} tone="blue" dark={dark} />
              <MiniStat label="Open positions" value={s.totalOpenPositions} icon={Briefcase} tone="amber" dark={dark} />
              <MiniStat label="Invested" value={inr(s.totalInvested)} icon={Wallet} tone="blue" dark={dark} />
            </div>
          </div>
        )}

        {/* ── TOP WINNING TRADES BOARD ────────────────────────────────── */}
        {s?.topWinners && s.topWinners.length > 0 && (
          <section className={`admin-winning-trades overflow-hidden rounded-[18px] border ${cardSurface}`}>
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-0 border-b border-solid px-4 py-2.5 ${
                dark ? "border-[#272c38] bg-[#141820]" : "border-slate-200 bg-[#f4f7fc]"
              }`}
            >
              <strong className={`flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider ${dark ? "text-slate-200" : "text-slate-800"}`}>
                <Trophy size={13} className="text-amber-500" aria-hidden />
                Top winning trades
              </strong>
              <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                Click any badge to inspect the trader
              </span>
            </div>

            <div className="flex flex-wrap gap-2 p-3.5">
              {s.topWinners.map((w, i) => (
                <button
                  key={`${w.userId}-${w.symbol}-${i}`}
                  type="button"
                  onClick={() => navigate(`/admin/users/${w.userId}`)}
                  title={`${w.strategy}${w.open ? " · still open, not all booked" : " · booked"}`}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition-colors ${
                    dark
                      ? "border-[#272c38] bg-[#12151c] text-slate-200 hover:border-emerald-500/50 hover:bg-emerald-500/10"
                      : "border-slate-200 bg-[#f4f7fc] text-slate-800 hover:border-emerald-400 hover:bg-emerald-50"
                  }`}
                >
                  <strong className={`font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>{w.symbol}</strong>
                  <span className="font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">+{inr(w.pnl)}</span>
                  <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    {w.userName}
                    {w.open ? " · open" : ""}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ── FILTER & SEARCH BAR ─────────────────────────────────────── */}
        <section className={`admin-users-filters rounded-[18px] border p-3.5 ${cardSurface}`} aria-label="User filters">
          <div className="admin-users-filter-controls flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search
                size={14}
                className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${dark ? "text-slate-400" : "text-slate-500"}`}
                aria-hidden
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or trader type…"
                aria-label="Search users"
                className={`h-9 w-full rounded-xl border !pl-9 !pr-3 text-xs font-medium outline-none transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60"
                    : "border-slate-300 bg-[#f4f7fc] text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:bg-white"
                }`}
              />
            </div>

            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as Period)}
              aria-label="Period"
              className={controlCls}
              title="Count only trades entered in this period"
            >
              <option value="all">Period: all time</option>
              <option value="today">Trades entered today</option>
              <option value="custom">Trades entered since…</option>
            </select>

            {period === "custom" && (
              <input
                type="datetime-local"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Custom period start"
                className={controlCls}
              />
            )}

            <select value={trader} onChange={(e) => setTrader(e.target.value)} aria-label="Trader type" className={controlCls}>
              <option value="all">All trader types</option>
              {traderTypes.map((t) => (
                <option key={t} value={t}>
                  {humanLabel(t)}
                </option>
              ))}
            </select>

            <select value={risk} onChange={(e) => setRisk(e.target.value)} aria-label="Risk level" className={controlCls}>
              <option value="all">All risk</option>
              <option value="CONSERVATIVE">Conservative</option>
              <option value="MODERATE">Moderate</option>
              <option value="AGGRESSIVE">Aggressive</option>
            </select>

            <select value={pilot} onChange={(e) => setPilot(e.target.value)} aria-label="Auto-pilot filter" className={controlCls}>
              <option value="all">Auto-pilot: any</option>
              <option value="on">Auto-pilot on</option>
              <option value="off">Auto-pilot off</option>
            </select>

            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Online status filter" className={controlCls}>
              <option value="all">Any status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <select value={money} onChange={(e) => setMoney(e.target.value)} aria-label="P&L filter" className={controlCls}>
              <option value="all">P&amp;L: any</option>
              <option value="profit">In profit</option>
              <option value="loss">In loss</option>
            </select>

            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort users" className={controlCls}>
              <option value="pnl-desc">Sort: P&amp;L high→low</option>
              <option value="pnl-asc">Sort: P&amp;L low→high</option>
              <option value="active">Active first</option>
              <option value="invested">Most invested</option>
              <option value="name">Name</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  dark
                    ? "border-[#363d4d] bg-[#12151c] text-slate-300 hover:border-blue-500/50 hover:text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700"
                }`}
              >
                <RotateCcw size={12} aria-hidden /> Reset
              </button>
            )}
          </div>

          {overview && (
            <div className={`admin-users-filter-summary mt-2.5 flex items-center justify-between border-0 border-t border-solid pt-2.5 text-xs ${dark ? "border-[#272c38]/80 text-slate-400" : "border-slate-200/80 text-slate-600"}`}>
              <span>
                Showing <strong className={dark ? "text-white" : "text-slate-950"}>{users.length}</strong> of {overview.users.length} users
              </span>
              <span className="text-[11px]">Click any user to inspect trades, settings &amp; auto-pilot state</span>
            </div>
          )}
        </section>

        {/* ── USERS GRID OR TABLE ─────────────────────────────────────── */}
        {overview ? (
          users.length > 0 ? (
            viewMode === "cards" ? (
              <div className="admin-users-card-grid grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {users.map((u) => (
                  <UserCard key={u.id} user={u} />
                ))}
              </div>
            ) : (
              <section className={`overflow-hidden rounded-[20px] border ${cardSurface}`}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                    <thead>
                      <tr
                        className={`border-0 border-b border-solid text-[10.5px] font-extrabold uppercase tracking-wider ${
                          dark ? "border-[#272c38] bg-[#141820] text-slate-400" : "border-slate-200 bg-[#f4f7fc] text-slate-500"
                        }`}
                      >
                        <th className="px-4 py-3">User</th>
                        <th className="px-3 py-3">Profile &amp; Risk</th>
                        <th className="px-3 py-3">Auto-Pilot</th>
                        <th className="px-3 py-3 text-right">Open / Invested</th>
                        <th className="px-3 py-3 text-right">Win Rate</th>
                        <th className="px-3 py-3 text-right">Realized / Unrealized</th>
                        <th className="px-4 py-3 text-right">Total P&amp;L</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => {
                        const total = u.realizedPnl + (u.unrealizedPnl ?? 0);
                        const wr = u.wins + u.losses > 0 ? Math.round((u.wins / (u.wins + u.losses)) * 100) : null;
                        return (
                          <tr
                            key={u.id}
                            onClick={() => navigate(`/admin/users/${u.id}`)}
                            className={`cursor-pointer border-0 border-b border-solid transition-colors last:border-b-0 ${
                              dark ? "border-[#272c38]/75 hover:bg-[#1d222e]" : "border-slate-200/80 hover:bg-slate-50"
                            }`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${
                                    u.active ? "bg-emerald-500" : dark ? "bg-slate-600" : "bg-slate-400"
                                  }`}
                                />
                                <div className="min-w-0">
                                  <strong className={`block truncate font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                                    {u.name || u.email}
                                  </strong>
                                  <span className={`block truncate text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                                    {u.email}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className={`font-semibold ${dark ? "text-slate-200" : "text-slate-800"}`}>{humanLabel(u.traderType)}</div>
                              <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{humanLabel(u.riskLevel)}</span>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                  u.autoPilot.enabled
                                    ? dark
                                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : dark
                                      ? "border-[#272c38] bg-[#12151c] text-slate-400"
                                      : "border-slate-200 bg-slate-100 text-slate-600"
                                }`}
                              >
                                {u.autoPilot.enabled ? `On · ${u.autoPilot.managed}/${u.autoPilot.maxPositions ?? "∞"}` : "Off"}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              <strong className={`block font-bold ${dark ? "text-white" : "text-slate-950"}`}>{inr(u.invested)}</strong>
                              <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>{u.openPositions} open</span>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              <strong className={`block font-bold ${dark ? "text-white" : "text-slate-950"}`}>
                                {wr === null ? "—" : `${wr}%`}
                              </strong>
                              <span className={`text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                                {u.wins}W / {u.losses}L
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              <span className={`block font-bold ${pnlColorCls(u.realizedPnl)}`}>{inr(u.realizedPnl)}</span>
                              <span className={`text-[11px] ${pnlColorCls(u.unrealizedPnl ?? 0)}`}>
                                {u.unrealizedPnl === null ? "—" : inr(u.unrealizedPnl)} open
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              <strong className={`text-sm font-extrabold ${pnlColorCls(total)}`}>{inr(total)}</strong>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )
          ) : (
            <div
              className={`rounded-[20px] border border-dashed px-6 py-12 text-center text-sm ${
                dark ? "border-[#272c38] bg-[#171b24] text-slate-400" : "border-slate-300 bg-white text-slate-600"
              }`}
            >
              No users match these filters.
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <div
                key={`sk${i}`}
                className={`h-60 animate-pulse rounded-[18px] border ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

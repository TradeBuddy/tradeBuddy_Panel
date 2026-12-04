import { useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  Compass,
  Filter,
  Flame,
  Layers,
  Link2,
  Radar,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { SocketStatus } from "../components/SocketStatus";
import { IndexCard } from "../components/IndexCard";
import { HeldPositionNotice } from "../components/HeldPositionNotice";
import { MarketWatchRow } from "../components/MarketWatchRow";
import { useAppSelector } from "../app/hooks";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { useSearchInstrumentsQuery } from "../api/instrumentApi";
import { useGetAllMarketDataQuery } from "../api/marketApi";
import { useGetConnectionStatusQuery, useLazyGetLoginUrlQuery } from "../api/connectionApi";
import { useGetOpportunityQuery, useGetPreferencesQuery } from "../api/opportunityApi";
import type { ApiErrorShape } from "../api/baseApi";
import { MARKET_INDICATORS, TRADABLE_INDICES } from "../constants/watchlist";
import { computeChange } from "../utils/priceChange";
import type { MarketSnapshotDto } from "../api/types";

const label = (value: string) =>
  value
    .split("_")
    .map((word) => (word ? word[0] + word.slice(1).toLowerCase() : ""))
    .join(" ");

const money = (value: number | null) =>
  value === null
    ? "Unlimited"
    : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

const compactShares = (value: number) =>
  new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 2 }).format(value);

type WatchTab = "stocks" | "movers" | "gainers" | "losers";
type SortBy = "default" | "changeDesc" | "changeAsc" | "volumeDesc";

function parseDiagnostics(reason: string): { tag: string; detail: string }[] {
  return reason
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colonIdx = part.indexOf(":");
      if (colonIdx > 0 && colonIdx < 34) {
        return {
          tag: part.slice(0, colonIdx).trim(),
          detail: part.slice(colonIdx + 1).trim(),
        };
      }
      return { tag: "Market Check", detail: part };
    });
}

export function MarketWatchPage() {
  const navigate = useNavigate();
  const { dark } = useAppTheme();
  const wsConnected = useAppSelector((state) => state.market.connected);
  const liveTicks = useAppSelector((state) => state.market.ticksByInstrumentKey);

  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [tableFilter, setTableFilter] = useState("");
  const [opportunitySymbol, setOpportunitySymbol] = useState("NIFTY");
  const [watchTab, setWatchTab] = useState<WatchTab>("stocks");
  const [sortBy, setSortBy] = useState<SortBy>("default");

  const { data: preferences } = useGetPreferencesQuery();
  const { data: opportunityData, isFetching: isOpportunityLoading, error: opportunityError } =
    useGetOpportunityQuery(opportunitySymbol);
  const { data: marketData, isLoading: isMarketLoading } = useGetAllMarketDataQuery();

  const { data: connectionStatus, error: connectionError } = useGetConnectionStatusQuery();
  const [fetchLoginUrl, loginUrlState] = useLazyGetLoginUrlQuery();

  const notConnected = (connectionError as ApiErrorShape | undefined)?.status === 404;
  const tokenExpired = Boolean(
    connectionStatus?.tokenExpiresAt && new Date(connectionStatus.tokenExpiresAt) <= new Date()
  );
  const needsReconnect =
    notConnected || tokenExpired || (connectionStatus && connectionStatus.status !== "CONNECTED");

  const handleConnect = async () => {
    const result = await fetchLoginUrl();
    if (result.data?.loginUrl) {
      window.location.href = result.data.loginUrl;
    }
  };

  const { data: searchResults, isFetching: isSearching } = useSearchInstrumentsQuery(
    { symbol: searchTerm },
    { skip: searchTerm.length < 2 }
  );

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearchTerm(searchInput.trim());
  };

  const clearSearch = () => {
    setSearchInput("");
    setSearchTerm("");
  };

  const { indicatorSnapshots, stockSnapshots } = useMemo(() => {
    const bySymbol = new Map((marketData ?? []).map((item) => [item.symbol, item]));
    return {
      indicatorSnapshots: MARKET_INDICATORS.map((symbol) => bySymbol.get(symbol)),
      stockSnapshots: (marketData ?? []).filter((item) => !MARKET_INDICATORS.includes(item.symbol)),
    };
  }, [marketData]);

  // Layer live WS ticks onto base REST snapshots so breadth, leaders, and rows share identical pricing.
  const mergedStocks = useMemo(
    () =>
      stockSnapshots.map((snapshot): MarketSnapshotDto => {
        const tick = liveTicks[snapshot.instrumentKey];
        return tick ? { ...snapshot, ...tick, symbol: snapshot.symbol, timestamp: tick.capturedAt } : snapshot;
      }),
    [stockSnapshots, liveTicks]
  );

  const breadth = useMemo(() => {
    let advancing = 0;
    let declining = 0;
    let unchanged = 0;
    let volume = 0;
    let topGainer: { snapshot: MarketSnapshotDto; pct: number } | null = null;
    let topLoser: { snapshot: MarketSnapshotDto; pct: number } | null = null;
    let volLeader: MarketSnapshotDto | null = null;

    for (const snapshot of mergedStocks) {
      const change = computeChange(snapshot.ltp, snapshot.prevClose);
      if (change) {
        if (change.change > 0) advancing++;
        else if (change.change < 0) declining++;
        else unchanged++;

        if (!topGainer || change.changePct > topGainer.pct) {
          topGainer = { snapshot, pct: change.changePct };
        }
        if (!topLoser || change.changePct < topLoser.pct) {
          topLoser = { snapshot, pct: change.changePct };
        }
      }
      volume += snapshot.volume ?? 0;
      if (!volLeader || (snapshot.volume ?? 0) > (volLeader.volume ?? 0)) {
        volLeader = snapshot;
      }
    }

    const totalDecided = advancing + declining;
    const advPct = totalDecided > 0 ? Math.round((advancing / totalDecided) * 100) : 50;
    const ratio = declining > 0 ? (advancing / declining).toFixed(2) : advancing > 0 ? "∞" : "—";
    const momentum = advancing > declining ? "bullish" : declining > advancing ? "bearish" : "balanced";
    return { advancing, declining, unchanged, advPct, ratio, momentum, volume, topGainer, topLoser, volLeader };
  }, [mergedStocks]);

  const displayedStocks = useMemo(() => {
    const query = tableFilter.trim().toLowerCase();
    let list = mergedStocks.filter((s) => !query || s.symbol.toLowerCase().includes(query));

    if (watchTab === "gainers") {
      list = list
        .filter((s) => (computeChange(s.ltp, s.prevClose)?.change ?? 0) > 0)
        .sort(
          (a, b) =>
            (computeChange(b.ltp, b.prevClose)?.changePct ?? 0) -
            (computeChange(a.ltp, a.prevClose)?.changePct ?? 0)
        );
    } else if (watchTab === "losers") {
      list = list
        .filter((s) => (computeChange(s.ltp, s.prevClose)?.change ?? 0) < 0)
        .sort(
          (a, b) =>
            (computeChange(a.ltp, a.prevClose)?.changePct ?? 0) -
            (computeChange(b.ltp, b.prevClose)?.changePct ?? 0)
        );
    } else if (watchTab === "movers") {
      list = [...list].sort(
        (a, b) =>
          Math.abs(computeChange(b.ltp, b.prevClose)?.changePct ?? 0) -
          Math.abs(computeChange(a.ltp, a.prevClose)?.changePct ?? 0)
      );
    }

    if (sortBy === "changeDesc") {
      return [...list].sort(
        (a, b) =>
          (computeChange(b.ltp, b.prevClose)?.changePct ?? -999) -
          (computeChange(a.ltp, a.prevClose)?.changePct ?? -999)
      );
    }
    if (sortBy === "changeAsc") {
      return [...list].sort(
        (a, b) =>
          (computeChange(a.ltp, a.prevClose)?.changePct ?? 999) -
          (computeChange(b.ltp, b.prevClose)?.changePct ?? 999)
      );
    }
    if (sortBy === "volumeDesc") {
      return [...list].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    }

    return list;
  }, [mergedStocks, tableFilter, watchTab, sortBy]);

  const cardSurface = dark
    ? "border-[#272c38]/90 bg-[#171b24] shadow-[0_12px_30px_-16px_rgba(0,0,0,0.85)]"
    : "border-slate-300/80 bg-white shadow-[0_1px_2px_rgba(9,14,26,0.04),0_12px_28px_-14px_rgba(15,23,42,0.08)]";

  const diagnostics = opportunityData?.noOpportunityReason
    ? parseDiagnostics(opportunityData.noOpportunityReason)
    : [];

  return (
    <div className={`min-h-full pb-8 ${dark ? "bg-[#0f1115] text-slate-100" : "bg-[#eaeff7] text-slate-900"}`}>
      {/* ── TOP STATUS RIBBON (Matches Dashboard Zone 0) ───────────────────────── */}
      <div
        className={`border-b px-4 py-2 text-[0.68rem] sm:px-6 ${
          dark ? "border-[#272c38]/90 bg-[#12151c] text-slate-400" : "border-slate-300/90 bg-white text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
        }`}
      >
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-[0.12em]">
              <span className={`h-1.5 w-1.5 rounded-full ${wsConnected ? (dark ? "bg-emerald-400 animate-pulse" : "bg-emerald-600 animate-pulse") : dark ? "bg-blue-400" : "bg-blue-600"}`} />
              LIVE MARKET WATCH · NSE F&amp;O TAPE
            </span>
            <span className="opacity-35">|</span>
            <span className="font-semibold tabular-nums">{stockSnapshots.length} Equities Tracked</span>
            <span className="hidden opacity-35 sm:inline">|</span>
            <span className="hidden items-center gap-1.5 font-semibold sm:inline-flex">
              <span className={dark ? "text-emerald-400" : "text-emerald-700"}>{breadth.advancing} Adv</span>
              <span className="opacity-40">/</span>
              <span className={dark ? "text-rose-400" : "text-rose-700"}>{breadth.declining} Dec</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wider ${
                wsConnected
                  ? dark
                    ? "border-emerald-400/35 bg-emerald-400/15 text-emerald-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : dark
                    ? "border-rose-400/35 bg-rose-400/15 text-rose-300"
                    : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {wsConnected ? <Wifi size={10} aria-hidden /> : <WifiOff size={10} aria-hidden />}
              {wsConnected ? "Live feed" : "Reconnecting…"}
            </span>
          </div>
        </div>
      </div>

      <div className="page relative flex flex-col gap-4 pt-4">
        {/* Ambient radial terminal glow */}
        <div
          className={`pointer-events-none absolute -inset-x-6 -top-4 h-[340px] ${
            dark
              ? "bg-transparent"
              : "bg-transparent"
          }`}
          aria-hidden
        />

        {/* ── ZONE 1: COMMAND HEADER + GLOBAL INSTRUMENT SEARCH ────────────────── */}
        <header className="relative z-10 flex flex-col gap-3.5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                    dark
                      ? "border-blue-500/35 bg-blue-500/10 text-blue-400"
                      : "border-blue-200 bg-blue-50 text-blue-700"
                  }`}
                >
                  <BarChart3 size={11} aria-hidden /> Markets Terminal
                </span>
              </div>
              <h1 className={`m-0 text-xl font-extrabold tracking-tight sm:text-[1.55rem] ${dark ? "text-white" : "text-slate-950"}`}>
                Market Watch
              </h1>
              <p className={`m-0 text-xs sm:text-[0.82rem] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Real-time NSE benchmark indices, F&amp;O breadth screener, intraday tape, and instant symbol lookup.
              </p>
            </div>

            {/* Integrated Instrument Search & Quick Terminal Jump */}
            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleSearch} className="relative flex items-center gap-2">
                <div className="relative">
                  <Search
                    size={14}
                    className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${dark ? "text-slate-500" : "text-slate-400"}`}
                    aria-hidden
                  />
                  <input
                    type="text"
                    placeholder="Search NSE symbol (e.g. RELIANCE)…"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    aria-label="Search NSE instruments"
                    className={`h-9 w-64 rounded-xl border pl-8 pr-7 text-xs font-medium outline-none transition-all sm:w-72 ${
                      dark
                        ? "border-[#272c38] bg-[#171b24] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60"
                        : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-400"
                    }`}
                  />
                  {(searchInput || searchTerm) && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      aria-label="Clear search"
                      className={`absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded border-0 bg-transparent p-0.5 ${
                        dark ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-700"
                      }`}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className={`h-9 cursor-pointer rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                    dark
                      ? "border-blue-500/40 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25"
                      : "border-blue-300 bg-blue-600 text-white hover:bg-blue-700"
                  }`}
                >
                  Search
                </button>
              </form>

              <Link
                to="/option-chain"
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold no-underline transition-colors ${
                  dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-200 hover:border-[#363d4d] hover:text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                }`}
              >
                <Layers size={13} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                Option Chain
              </Link>
            </div>
          </div>

          {/* Search Results Drawer (Right below header when searching) */}
          {(isSearching || searchResults) && searchTerm.length >= 2 && (
            <section
              className={`rounded-[16px] border p-3.5 transition-all ${cardSurface}`}
              aria-label="Instrument search results"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Search size={13} className={dark ? "text-blue-400" : "text-blue-600"} />
                  <span className={dark ? "text-white" : "text-slate-900"}>
                    Search results for &ldquo;{searchTerm}&rdquo;
                  </span>
                  {searchResults && (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${dark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}`}>
                      {searchResults.length} found
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={clearSearch}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                    dark
                      ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:text-white"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <X size={12} /> Close
                </button>
              </div>

              {isSearching && (
                <p className={`m-0 py-3 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>Searching NSE instruments…</p>
              )}

              {!isSearching && searchResults && searchResults.length === 0 && (
                <p className={`m-0 py-3 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  No instruments found matching &ldquo;{searchTerm}&rdquo;.
                </p>
              )}

              {!isSearching && searchResults && searchResults.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {searchResults.slice(0, 12).map((instrument) => (
                    <button
                      key={instrument.id}
                      type="button"
                      onClick={() => navigate(`/instrument/${encodeURIComponent(instrument.symbol)}`)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                        dark
                          ? "border-[#272c38] bg-[#12151c] text-slate-100 hover:border-blue-500/45 hover:bg-[#1b202b]"
                          : "border-slate-200 bg-slate-50 text-slate-900 hover:border-blue-300 hover:bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <strong className="truncate text-xs font-extrabold">{instrument.symbol}</strong>
                          <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${dark ? "bg-slate-800 text-slate-400" : "bg-slate-200 text-slate-600"}`}>
                            {instrument.exchange}
                          </span>
                        </div>
                        <div className={`truncate text-[10.5px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                          {instrument.name}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-bold ${dark ? "bg-blue-500/10 text-blue-400" : "bg-blue-50 text-blue-700"}`}>
                          {instrument.instrumentType}
                        </span>
                        <ArrowRight size={13} className="opacity-60" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Broker Connection Warning Banner */}
          {needsReconnect && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                dark
                  ? "border-amber-500/35 bg-amber-500/10 text-amber-200"
                  : "border-amber-300 bg-amber-50 text-amber-900"
              }`}
            >
              <div className="flex items-center gap-2.5 text-xs font-semibold">
                <Link2 size={15} className={`shrink-0 ${dark ? "text-amber-400" : "text-amber-700"}`} aria-hidden />
                <span>
                  {notConnected
                    ? "No broker connected — connect Upstox to stream live market prices."
                    : "Your Upstox session has expired — showing cached close prices from the last live session."}
                </span>
              </div>
              <button
                type="button"
                onClick={handleConnect}
                disabled={loginUrlState.isFetching}
                className="cursor-pointer rounded-xl border-0 bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
              >
                {loginUrlState.isFetching ? "Preparing…" : "Connect Upstox"}
              </button>
            </div>
          )}

          {/* ── INDEX BENCHMARK STRIP (Terminal IndexCards) ──────────────────────── */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {MARKET_INDICATORS.map((symbol, index) => (
              <IndexCard
                key={symbol}
                symbol={symbol}
                snapshot={indicatorSnapshots[index]}
                isLoading={isMarketLoading}
                variant="terminal"
                theme={dark ? "dark" : "light"}
              />
            ))}
          </div>

          {/* ── 4-CARD BREADTH & LEADERS KPI STRIP (Matches Dashboard KPI Row) ───── */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {/* Market Breadth Gauge Card */}
            <div className={`rounded-[16px] border p-4 ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Market Breadth
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    breadth.momentum === "bullish"
                      ? dark
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-emerald-50 text-emerald-700"
                      : breadth.momentum === "bearish"
                        ? dark
                          ? "bg-rose-500/15 text-rose-300"
                          : "bg-rose-50 text-rose-700"
                        : dark
                          ? "bg-slate-800 text-slate-300"
                          : "bg-slate-100 text-slate-700"
                  }`}
                >
                  A/D {breadth.ratio}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <strong className={`text-lg font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                  {breadth.advancing} Adv
                </strong>
                <span className={`text-xs font-semibold tabular-nums ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  / {breadth.declining} Dec
                </span>
              </div>
              <div className={`mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full ${dark ? "bg-slate-800" : "bg-slate-200"}`}>
                <div className="bg-emerald-400 transition-all" style={{ width: `${breadth.advPct}%` }} />
                <div className="bg-rose-500 transition-all" style={{ width: `${100 - breadth.advPct}%` }} />
              </div>
            </div>

            {/* Top Gainer Card */}
            <button
              type="button"
              disabled={!breadth.topGainer}
              onClick={() => breadth.topGainer && navigate(`/instrument/${encodeURIComponent(breadth.topGainer.snapshot.symbol)}`)}
              className={`cursor-pointer rounded-[16px] border p-4 text-left transition-colors disabled:cursor-default ${cardSurface} ${
                dark ? "hover:border-emerald-500/40" : "hover:border-emerald-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[10.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  Session Leader
                </span>
                <TrendingUp size={14} className={dark ? "text-emerald-400" : "text-emerald-600"} />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <strong className={`truncate text-lg font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                  {breadth.topGainer?.snapshot.symbol ?? "—"}
                </strong>
                {breadth.topGainer && (
                  <span className={`inline-flex items-center gap-0.5 text-sm font-extrabold tabular-nums ${dark ? "text-emerald-400" : "text-emerald-700"}`}>
                    <ArrowUpRight size={14} />+{breadth.topGainer.pct.toFixed(2)}%
                  </span>
                )}
              </div>
              <div className={`mt-1 text-[11.5px] tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
                {breadth.topGainer ? `LTP ₹${breadth.topGainer.snapshot.ltp.toLocaleString("en-IN")}` : "Waiting for market feed"}
              </div>
            </button>

            {/* Top Loser Card */}
            <button
              type="button"
              disabled={!breadth.topLoser}
              onClick={() => breadth.topLoser && navigate(`/instrument/${encodeURIComponent(breadth.topLoser.snapshot.symbol)}`)}
              className={`cursor-pointer rounded-[16px] border p-4 text-left transition-colors disabled:cursor-default ${cardSurface} ${
                dark ? "hover:border-rose-500/40" : "hover:border-rose-400"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[10.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  Steepest Decliner
                </span>
                <TrendingDown size={14} className={dark ? "text-rose-400" : "text-rose-600"} />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <strong className={`truncate text-lg font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                  {breadth.topLoser?.snapshot.symbol ?? "—"}
                </strong>
                {breadth.topLoser && (
                  <span className={`inline-flex items-center gap-0.5 text-sm font-extrabold tabular-nums ${dark ? "text-rose-400" : "text-rose-700"}`}>
                    <ArrowDownRight size={14} />
                    {breadth.topLoser.pct.toFixed(2)}%
                  </span>
                )}
              </div>
              <div className={`mt-1 text-[11.5px] tabular-nums ${dark ? "text-slate-400" : "text-slate-600"}`}>
                {breadth.topLoser ? `LTP ₹${breadth.topLoser.snapshot.ltp.toLocaleString("en-IN")}` : "Waiting for market feed"}
              </div>
            </button>

            {/* Aggregate Volume Card */}
            <div className={`rounded-[16px] border p-4 ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10.5px] font-bold uppercase tracking-wider ${dark ? "text-slate-400" : "text-slate-600"}`}>
                  F&amp;O Volume Pulse
                </span>
                <Flame size={14} className={dark ? "text-blue-400" : "text-blue-600"} />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <strong className={`text-lg font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-950"}`}>
                  {compactShares(breadth.volume)}
                </strong>
                <span className={`text-[10.5px] font-bold ${dark ? "text-blue-400" : "text-blue-700"}`}>
                  Shares traded
                </span>
              </div>
              <div className={`mt-1 truncate text-[11.5px] ${dark ? "text-slate-400" : "text-slate-600"}`}>
                Most active: <strong className={dark ? "text-slate-200" : "text-slate-900"}>{breadth.volLeader?.symbol ?? "—"}</strong>
              </div>
            </div>
          </div>
        </header>

        {/* ── ZONE 2: SCREENER WORKSPACE (LEFT) + QUANT TERMINAL RAIL (RIGHT) ────── */}
        <section className="relative z-10 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          {/* LEFT: LIVE MARKET SCREENER TABLE */}
          <section className={`overflow-hidden rounded-[18px] border ${cardSurface}`}>
            {/* Card Header + Status */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-5 ${
                dark ? "border-[#272c38]/80 bg-[#141820]" : "border-slate-300/85 bg-[#f4f7fc]"
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                    dark
                      ? "border-blue-500/30 bg-blue-500/10 text-blue-400"
                      : "border-blue-200 bg-blue-50 text-blue-600"
                  }`}
                >
                  <Activity size={17} />
                </span>
                <div>
                  <h2 className={`m-0 text-sm font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>
                    Live Market Overview
                  </h2>
                  <p className={`m-0 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                    Click any symbol for chart &amp; technicals, or use the chain icon for Option Chain.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <SocketStatus />
                <span
                  className={`rounded-full border px-2.5 py-1 text-[10.5px] font-bold tabular-nums ${
                    dark
                      ? "border-[#272c38] bg-[#171b24] text-slate-300"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {displayedStocks.length} / {stockSnapshots.length} scrips
                </span>
              </div>
            </div>

            {/* Screener Filter Tabs & Quick Controls */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-2.5 sm:px-5 ${
                dark ? "border-[#272c38]/70 bg-[#151922]" : "border-slate-200/70 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "stocks", label: `All Watchlist (${mergedStocks.length})` },
                    { id: "movers", label: "Top Movers" },
                    { id: "gainers", label: `Gainers (${breadth.advancing})` },
                    { id: "losers", label: `Losers (${breadth.declining})` },
                  ] as const
                ).map((tab) => {
                  const active = watchTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWatchTab(tab.id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                        active
                          ? dark
                            ? "border-blue-500/45 bg-blue-500/15 text-blue-200"
                            : "border-blue-300 bg-blue-50 text-blue-700"
                          : dark
                            ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:border-[#363d4d] hover:text-slate-200"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Inline symbol filter */}
                <div className="relative">
                  <Filter
                    size={11}
                    className={`pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 ${dark ? "text-slate-500" : "text-slate-400"}`}
                  />
                  <input
                    type="text"
                    value={tableFilter}
                    onChange={(e) => setTableFilter(e.target.value)}
                    placeholder="Filter symbol…"
                    aria-label="Filter watchlist by symbol"
                    className={`h-8 w-36 rounded-lg border pl-7 pr-6 text-[11px] font-medium outline-none sm:w-44 ${
                      dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/50"
                        : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-blue-400"
                    }`}
                  />
                  {tableFilter && (
                    <button
                      type="button"
                      onClick={() => setTableFilter("")}
                      aria-label="Clear filter"
                      className={`absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-0.5 ${
                        dark ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-700"
                      }`}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>

                {/* Sort Pill */}
                <div className="relative inline-flex items-center">
                  <ArrowUpDown
                    size={11}
                    className={`pointer-events-none absolute left-2.5 ${dark ? "text-slate-400" : "text-slate-500"}`}
                  />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortBy)}
                    aria-label="Sort stocks"
                    className={`h-8 cursor-pointer rounded-lg border !py-0 !pl-7 !pr-2.5 text-[11px] font-bold leading-normal outline-none ${
                      dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-200 focus:border-blue-500/50 [color-scheme:dark]"
                        : "border-slate-200 bg-slate-50 text-slate-700 focus:border-blue-400 [color-scheme:light]"
                    }`}
                  >
                    <option value="default">Sort: Default</option>
                    <option value="changeDesc">Sort: % High → Low</option>
                    <option value="changeAsc">Sort: % Low → High</option>
                    <option value="volumeDesc">Sort: Highest Volume</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Screener Table */}
            <div className="max-h-[680px] overflow-auto">
              <table className="w-full border-collapse text-left">
                <thead
                  className={`sticky top-0 z-10 border-b text-[10px] font-bold uppercase tracking-wider ${
                    dark
                      ? "border-[#272c38] bg-[#141820] text-slate-400"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  <tr>
                    <th className="py-2.5 pl-4 pr-2">Symbol</th>
                    <th className="px-2 py-2.5 text-right">LTP / Chg</th>
                    <th className="hidden px-3 py-2.5 md:table-cell">Intraday Trend &amp; Range</th>
                    <th className="hidden px-2 py-2.5 text-right lg:table-cell">Bid / Ask</th>
                    <th className="px-2 py-2.5 text-right">Volume</th>
                    <th className="py-2.5 pl-2 pr-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedStocks.map((snapshot) => (
                    <MarketWatchRow key={snapshot.instrumentKey} snapshot={snapshot} dark={dark} />
                  ))}
                </tbody>
              </table>

              {isMarketLoading && !marketData && (
                <div className={`p-8 text-center text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Loading live market feed…
                </div>
              )}

              {marketData && displayedStocks.length === 0 && !isMarketLoading && (
                <div className={`p-8 text-center text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  {stockSnapshots.length === 0
                    ? "No live stock data available yet."
                    : `No stocks match "${tableFilter}" in this filter.`}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT: STICKY QUANT OPPORTUNITIES & REGIME DIAGNOSTICS RAIL */}
          <aside className="flex flex-col gap-3.5 xl:sticky xl:top-4">
            <section className={`overflow-hidden rounded-[18px] border ${cardSurface}`}>
              <div
                className={`border-b px-4 py-3.5 ${
                  dark ? "border-[#272c38]/80 bg-[#141820]" : "border-slate-300/85 bg-[#f4f7fc]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider ${
                      dark ? "text-blue-400" : "text-blue-600"
                    }`}
                  >
                    <Sparkles size={11} aria-hidden />
                    {preferences ? `${label(preferences.riskLevel)} Risk Profile` : "Live Setup"}
                  </span>
                  <Link
                    to="/radar"
                    className={`inline-flex items-center gap-1 text-[10.5px] font-bold no-underline hover:underline ${
                      dark ? "text-blue-400" : "text-blue-600"
                    }`}
                  >
                    Radar <ArrowRight size={11} />
                  </Link>
                </div>
                <h2 className={`m-0 mt-1 text-base font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-950"}`}>
                  Quant Opportunities
                </h2>
                <p className={`m-0 mt-0.5 text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                  Live options regime &amp; ranked strategy evaluation.
                </p>

                {/* Index Selector Pills */}
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {TRADABLE_INDICES.map((sym) => {
                    const active = opportunitySymbol === sym;
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => setOpportunitySymbol(sym)}
                        className={`cursor-pointer rounded-lg border px-1.5 py-1.5 text-[10px] font-extrabold tracking-tight transition-colors ${
                          active
                            ? dark
                              ? "border-blue-500/50 bg-blue-500/15 text-blue-200"
                              : "border-blue-400 bg-blue-50 text-blue-700"
                            : dark
                              ? "border-[#272c38] bg-[#12151c] text-slate-400 hover:border-[#363d4d] hover:text-slate-200"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        {sym}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-3 p-4">
                {/* Underlying Options Telemetry Bar */}
                {opportunityData?.regime && (
                  <div
                    className={`grid grid-cols-3 gap-2 rounded-xl border p-2.5 ${
                      dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div>
                      <div className={`text-[9.5px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>
                        Sentiment
                      </div>
                      <div
                        className={`mt-0.5 text-[11px] font-extrabold ${
                          opportunityData.regime.sentiment === "BULLISH"
                            ? dark
                              ? "text-emerald-400"
                              : "text-emerald-700"
                            : opportunityData.regime.sentiment === "BEARISH"
                              ? dark
                                ? "text-rose-400"
                                : "text-rose-700"
                              : dark
                                ? "text-amber-300"
                                : "text-amber-700"
                        }`}
                      >
                        {label(opportunityData.regime.sentiment)}
                      </div>
                    </div>
                    <div>
                      <div className={`text-[9.5px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>
                        PCR / Avg IV
                      </div>
                      <div className={`mt-0.5 text-[11px] font-extrabold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}>
                        {opportunityData.regime.indicators.putCallRatio?.toFixed(2) ?? "—"} /{" "}
                        {opportunityData.regime.indicators.averageIv != null
                          ? `${opportunityData.regime.indicators.averageIv.toFixed(1)}%`
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className={`text-[9.5px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>
                        Condition
                      </div>
                      <div className={`mt-0.5 truncate text-[11px] font-extrabold ${dark ? "text-blue-400" : "text-blue-600"}`}>
                        {label(opportunityData.regime.condition)}
                      </div>
                    </div>
                  </div>
                )}

                {isOpportunityLoading && (
                  <div className={`rounded-xl border p-4 text-center text-xs ${dark ? "border-[#272c38] bg-[#12151c] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                    Evaluating live {opportunitySymbol} option setups…
                  </div>
                )}

                {opportunityError && (
                  <div className={`rounded-xl border p-3.5 text-xs ${dark ? "border-rose-500/30 bg-rose-500/10 text-rose-200" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
                    {(opportunityError as ApiErrorShape).message}
                  </div>
                )}

                {/* When no setups pass — Structured Gate Breakdown instead of raw text wall */}
                {!isOpportunityLoading && opportunityData?.opportunities.length === 0 && (
                  <div className="flex flex-col gap-2.5">
                    <div
                      className={`rounded-xl border p-3 ${
                        dark ? "border-[#272c38] bg-[#12151c]" : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className={`text-[10px] font-extrabold uppercase tracking-wider ${dark ? "text-amber-300" : "text-amber-700"}`}>
                          No Strategy Passed Filters
                        </span>
                        <span className={`text-[10px] font-semibold ${dark ? "text-slate-500" : "text-slate-400"}`}>
                          {diagnostics.length} checks
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        {diagnostics.length > 0 ? (
                          diagnostics.map((item, idx) => (
                            <div
                              key={idx}
                              className={`rounded-lg border px-2.5 py-2 ${
                                dark ? "border-[#272c38]/90 bg-[#171b24]" : "border-slate-200 bg-white"
                              }`}
                            >
                              <div className={`text-[10px] font-extrabold uppercase tracking-wide ${dark ? "text-blue-400" : "text-blue-600"}`}>
                                {item.tag}
                              </div>
                              <p className={`m-0 mt-0.5 text-[11px] leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
                                {item.detail}
                              </p>
                            </div>
                          ))
                        ) : (
                          <p className={`m-0 text-xs leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
                            {opportunityData.noOpportunityReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <HeldPositionNotice symbol={opportunitySymbol} />
                  </div>
                )}

                {/* Ranked Setups */}
                {opportunityData && opportunityData.opportunities.length > 0 && (
                  <div className="flex flex-col gap-2.5">
                    {opportunityData.opportunities.slice(0, 4).map((opportunity, index) => (
                      <article
                        key={opportunity.strategy}
                        className={`rounded-2xl border p-3.5 transition-colors ${
                          index === 0
                            ? dark
                              ? "border-blue-500/45 bg-blue-500/5"
                              : "border-blue-300 bg-blue-50/40"
                            : dark
                              ? "border-[#272c38] bg-[#12151c]"
                              : "border-slate-200 bg-slate-50/70"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <strong className={`text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                              {label(opportunity.strategy)}
                            </strong>
                            <div className={`mt-0.5 text-[10px] font-semibold ${dark ? "text-slate-400" : "text-slate-500"}`}>
                              {label(opportunityData.regime.condition)} · {label(opportunityData.regime.sentiment)}
                            </div>
                          </div>
                          <span
                            className={`rounded-lg border px-2 py-1 text-xs font-extrabold tabular-nums ${
                              dark
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {opportunity.score}/100
                          </span>
                        </div>

                        <p className={`m-0 mt-2 text-[11px] leading-relaxed ${dark ? "text-slate-300" : "text-slate-600"}`}>
                          {opportunity.reason}
                        </p>

                        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                          <div className={`rounded-lg border px-2 py-1.5 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
                            <div className={`text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>Max Loss</div>
                            <strong className="text-[11px] font-extrabold tabular-nums text-rose-400">
                              {money(opportunity.payoff.netMaxLoss ?? opportunity.payoff.maxLoss)}
                            </strong>
                          </div>
                          <div className={`rounded-lg border px-2 py-1.5 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
                            <div className={`text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>Max Profit</div>
                            <strong className="text-[11px] font-extrabold tabular-nums text-emerald-400">
                              {money(opportunity.payoff.netMaxProfit ?? opportunity.payoff.maxProfit)}
                            </strong>
                          </div>
                          <div className={`rounded-lg border px-2 py-1.5 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
                            <div className={`text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>Breakeven</div>
                            <strong className={`text-[11px] font-extrabold tabular-nums ${dark ? "text-slate-200" : "text-slate-800"}`}>
                              {opportunity.payoff.breakevens.map((v) => v.toLocaleString("en-IN")).join(" / ")}
                            </strong>
                          </div>
                          <div className={`rounded-lg border px-2 py-1.5 ${dark ? "border-[#272c38] bg-[#171b24]" : "border-slate-200 bg-white"}`}>
                            <div className={`text-[9px] font-bold uppercase ${dark ? "text-slate-500" : "text-slate-400"}`}>R : R</div>
                            <strong className={`text-[11px] font-extrabold tabular-nums ${dark ? "text-blue-400" : "text-blue-600"}`}>
                              {opportunity.payoff.riskRewardRatio ? `1 : ${opportunity.payoff.riskRewardRatio.toFixed(2)}` : "Unlimited"}
                            </strong>
                          </div>
                        </div>

                        <Link
                          to={`/opportunity/${opportunitySymbol}/${opportunity.strategy}`}
                          className={`mt-2.5 flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold no-underline transition-colors ${
                            dark
                              ? "border-blue-500/40 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25"
                              : "border-blue-300 bg-blue-600 text-white hover:bg-blue-700"
                          }`}
                        >
                          View Payoff <ArrowRight size={13} />
                        </Link>
                      </article>
                    ))}
                  </div>
                )}

                {/* Rail Footer Actions */}
                <div className={`grid grid-cols-2 gap-2 border-t pt-3 ${dark ? "border-[#272c38]/80" : "border-slate-200"}`}>
                  <Link
                    to="/radar"
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-bold no-underline transition-colors ${
                      dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-200 hover:border-blue-500/40 hover:text-blue-400"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300"
                    }`}
                  >
                    <Radar size={12} /> Full Radar
                  </Link>
                  <Link
                    to="/preferences"
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-bold no-underline transition-colors ${
                      dark
                        ? "border-[#272c38] bg-[#12151c] text-slate-200 hover:border-blue-500/40 hover:text-blue-400"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300"
                    }`}
                  >
                    <Compass size={12} /> Risk Profile
                  </Link>
                </div>
              </div>
            </section>
          </aside>
        </section>
      </div>
    </div>
  );
}

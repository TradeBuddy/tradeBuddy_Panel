import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  HelpCircle,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Radio,
  Search,
  ShieldCheck,
  Sun,
  WifiOff,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useGetPinStatusQuery } from "../api/authApi";
import { useGetTradeAlertsQuery } from "../api/tradeAlertsApi";
import { useGetPreferencesQuery } from "../api/opportunityApi";
import { useGetRadarTopOpportunitiesQuery } from "../api/radarApi";
import { useIsAdmin } from "../features/auth/adminSession";
import { loggedOut } from "../features/auth/authSlice";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { PinSettingsDialog } from "./PinSettingsDialog";
import { UNREAD_ALERTS_ARGS } from "./NotificationCenter";

function isNseSessionOpenIST(): boolean {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
    if (weekday === "Sat" || weekday === "Sun") return false;
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    const mins = hour * 60 + minute;
    return mins >= 9 * 60 + 15 && mins < 15 * 60 + 30;
  } catch {
    return false;
  }
}

const ROUTE_TITLES: Array<{ match: (p: string) => boolean; title: string; section: string }> = [
  { match: (p) => p === "/", title: "Dashboard", section: "Trading" },
  { match: (p) => p === "/radar", title: "Radar", section: "Discover" },
  { match: (p) => p.startsWith("/opportunity/"), title: "Setup Detail", section: "Discover" },
  { match: (p) => p === "/trades", title: "Watchlist", section: "My trading" },
  { match: (p) => p.startsWith("/trades/"), title: "Position Monitor", section: "My trading" },
  { match: (p) => p === "/holdings", title: "Holdings", section: "My trading" },
  { match: (p) => p === "/pnl", title: "P&L", section: "Review" },
  { match: (p) => p === "/eod-report", title: "Day Report", section: "Review" },
  { match: (p) => p === "/insights", title: "Insights", section: "Review" },
  { match: (p) => p === "/preferences", title: "Preferences", section: "Settings" },
  { match: (p) => p === "/alerts", title: "Alerts", section: "My trading" },
  { match: (p) => p === "/market", title: "Market Watch", section: "Discover" },
  { match: (p) => p === "/option-chain", title: "Option Chain", section: "Discover" },
  { match: (p) => p === "/calendar", title: "Calendar", section: "Discover" },
  { match: (p) => p.startsWith("/instrument/"), title: "Instrument Detail", section: "Discover" },
  { match: (p) => p === "/subscription" || p === "/choose-plan", title: "Subscription", section: "Settings" },
  { match: (p) => p === "/portfolio", title: "Holdings", section: "My trading" },
  { match: (p) => p === "/guide", title: "Guide", section: "Settings" },
  { match: (p) => p.startsWith("/futures"), title: "Futures Workspace", section: "Futures" },
  { match: (p) => p.startsWith("/admin"), title: "Admin Console", section: "Admin" },
];

const QUICK_ROUTES = [
  { label: "Dashboard", to: "/" },
  { label: "Radar", to: "/radar" },
  { label: "Watchlist", to: "/trades" },
  { label: "Holdings", to: "/holdings" },
  { label: "P&L", to: "/pnl" },
  { label: "Day Report", to: "/eod-report" },
  { label: "Insights", to: "/insights" },
  { label: "Preferences", to: "/preferences" },
  { label: "Alerts", to: "/alerts" },
  { label: "Market Watch", to: "/market" },
  { label: "Option Chain", to: "/option-chain" },
  { label: "Calendar", to: "/calendar" },
  { label: "Futures", to: "/futures/radar" },
];

/**
 * Sticky global workspace bar across all authenticated pages.
 */
export function TopHeaderBar({ onOpenMobileMenu }: { onOpenMobileMenu?: () => void } = {}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { dark, toggleTheme } = useAppTheme();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const wsConnected = useAppSelector((state) => state.market.connected);
  const liveRadarSummary = useAppSelector((state) => state.radar.summary);
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = useIsAdmin();
  const { data: preferences } = useGetPreferencesQuery(undefined, { skip: !isAuthenticated || isAdmin });
  const { data: pinStatus } = useGetPinStatusQuery(undefined, { skip: !isAuthenticated });
  const { data: unreadAlerts } = useGetTradeAlertsQuery(UNREAD_ALERTS_ARGS, { skip: !isAuthenticated || isAdmin });
  const { data: restRadarSummary } = useGetRadarTopOpportunitiesQuery(undefined, { skip: !isAuthenticated || isAdmin });

  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setProfileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  const handleLogout = () => {
    dispatch(loggedOut());
    navigate("/login");
  };

  const meta = useMemo(
    () => ROUTE_TITLES.find((r) => r.match(pathname)) ?? { title: "TradeBuddy", section: "Workspace" },
    [pathname]
  );

  const filteredRoutes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return QUICK_ROUTES.slice(0, 6);
    return QUICK_ROUTES.filter((r) => r.label.toLowerCase().includes(q));
  }, [search]);

  if (!isAuthenticated || pathname === "/login" || pathname.startsWith("/onboarding")) {
    return null;
  }

  const marketOpen = (liveRadarSummary ?? restRadarSummary)?.isMarketOpen ?? isNseSessionOpenIST();
  const unread = unreadAlerts
    ? unreadAlerts.items.filter((alert) => (alert.notify ?? alert.popup !== false) && !alert.resolvedAt).length
    : 0;
  const riskLabel = preferences?.riskLevel ? preferences.riskLevel.charAt(0) + preferences.riskLevel.slice(1).toLowerCase() : null;

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const raw = search.trim();
    if (!raw) return;
    if (filteredRoutes.length > 0 && raw.toLowerCase() === filteredRoutes[0].label.toLowerCase()) {
      navigate(filteredRoutes[0].to);
      setSearch("");
      setSearchFocused(false);
      return;
    }
    if (filteredRoutes.length === 1) {
      navigate(filteredRoutes[0].to);
      setSearch("");
      setSearchFocused(false);
      return;
    }
    navigate(`/instrument/${encodeURIComponent(raw.toUpperCase())}`);
    setSearch("");
    setSearchFocused(false);
  };

  return (
    <header
      // relative z-30: the light theme's backdrop-blur makes the header its own stacking context, so without a z-index
      // its dropdowns (account menu, notifications) paint under positioned page content such as the Pricing hero.
      className={`top-header-bar relative z-30 flex min-h-[60px] shrink-0 items-center border-b px-4 py-2 transition-colors sm:px-6 ${
        dark
          ? "border-[#272c38]/90 bg-[#141820] text-slate-100"
          : "border-slate-300/90 bg-white/95 text-slate-900 shadow-[0_1px_4px_rgba(15,23,42,0.04)] backdrop-blur-sm"
      }`}
    >
      <div className="mx-auto flex w-full max-w-[1640px] flex-wrap items-center justify-between gap-3">
        {/* Left: Mobile Drawer Button + Active Workspace Crumb (No duplicate sidebar links) */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors min-[861px]:hidden ${
              dark ? "border-[#272c38] bg-[#171b24] text-slate-200" : "border-slate-300 bg-slate-50 text-slate-700"
            }`}
          >
            <Menu size={18} aria-hidden />
          </button>

          <div className="flex items-center gap-2 text-sm">
            <span className={`hidden text-xs font-semibold sm:inline ${dark ? "text-slate-400" : "text-slate-600"}`}>{meta.section}</span>
            <ChevronRight size={13} className={`hidden sm:inline ${dark ? "text-slate-600" : "text-slate-400"}`} aria-hidden />
            <strong className={`top-header-workspace-title truncate text-sm font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-900"}`}>{meta.title}</strong>
          </div>
        </div>

        {/* Right: Quick Search + Status + Icon Utilities + Profile Pill */}
        <div className="top-header-actions flex items-center gap-2">
          {!isAdmin && (
            <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
              <Search size={13} className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${dark ? "text-slate-500" : "text-slate-500"}`} aria-hidden />
              <input
                type="search"
                value={search}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search page or stock symbol (e.g. NIFTY)…"
                aria-label="Search page or stock symbol"
                className={`h-9 w-56 rounded-xl border pl-8 pr-3 text-xs outline-none transition-all focus:w-64 ${
                  dark
                    ? "border-[#272c38] bg-[#12151c] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60"
                    : "border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:bg-white"
                }`}
              />
              {searchFocused && (
                <div
                  className={`absolute right-0 top-[calc(100%+6px)] z-50 w-64 overflow-hidden rounded-xl border p-1.5 shadow-xl ${
                    dark ? "border-[#363d4d] bg-[#171b24]" : "border-slate-200 bg-white"
                  }`}
                >
                  {filteredRoutes.map((route) => (
                    <button
                      key={route.to}
                      type="button"
                      onMouseDown={() => {
                        navigate(route.to);
                        setSearch("");
                        setSearchFocused(false);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-lg border-0 bg-transparent px-2.5 py-1.5 text-left text-xs font-semibold ${
                        dark ? "text-slate-200 hover:bg-[#12151c] hover:text-blue-400" : "text-slate-700 hover:bg-slate-50 hover:text-blue-700"
                      }`}
                    >
                      <span>{route.label}</span>
                      <ChevronRight size={11} className="opacity-50" aria-hidden />
                    </button>
                  ))}
                  {search.trim() && (
                    <button
                      type="submit"
                      className={`mt-1 flex w-full cursor-pointer items-center justify-between rounded-lg border-0 border-t bg-transparent px-2.5 py-1.5 text-left text-xs font-bold ${
                        dark ? "border-[#272c38] text-blue-400 hover:bg-[#12151c]" : "border-slate-100 text-blue-700 hover:bg-slate-50"
                      }`}
                    >
                      <span>Open chart: {search.trim().toUpperCase()}</span>
                      <ChevronRight size={11} aria-hidden />
                    </button>
                  )}
                </div>
              )}
            </form>
          )}

          {!isAdmin && (
            <span
              role="status"
              title="NSE options & equity session: Mon-Fri 09:15 - 15:30 IST"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                marketOpen
                  ? dark
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : dark
                    ? "border-slate-600/80 bg-slate-800/80 text-slate-300"
                    : "border-slate-300 bg-slate-100 text-slate-700"
              }`}
            >
              {marketOpen ? (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden />
              ) : (
                <Clock size={11} aria-hidden />
              )}
              <span>{marketOpen ? "Market Open" : "Market Closed"}</span>
            </span>
          )}

          {!isAdmin && (
            <Link
              to="/market"
              title={wsConnected ? "Live market socket connected" : "Socket reconnecting"}
              className={`hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold no-underline sm:inline-flex ${
                wsConnected
                  ? dark
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                    : "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : dark
                    ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
                    : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              {wsConnected ? <Radio size={11} className="animate-pulse" aria-hidden /> : <WifiOff size={11} aria-hidden />}
              <span>{wsConnected ? "Live" : "Offline"}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to Light mode" : "Switch to Dark mode"}
            title={dark ? "Switch to Light mode" : "Switch to Dark mode"}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
              dark
                ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-blue-500/50 hover:text-blue-400"
                : "border-slate-300 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-white hover:text-blue-700"
            }`}
          >
            {dark ? <Sun size={15} className="text-amber-400" aria-hidden /> : <Moon size={15} className="text-blue-600" aria-hidden />}
          </button>

          {!isAdmin && (
            <Link
              to="/alerts"
              aria-label={unread ? `Alerts (${unread} unread)` : "Alerts"}
              title="Alerts"
              className={`relative flex h-9 w-9 items-center justify-center rounded-xl border no-underline transition-colors ${
                pathname === "/alerts"
                  ? dark
                    ? "border-blue-500/50 bg-blue-500/15 text-blue-400"
                    : "border-blue-400 bg-blue-50 text-blue-700"
                  : dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-[#363d4d] hover:text-white"
                    : "border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-white"
              }`}
            >
              <Bell size={15} aria-hidden />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] font-extrabold text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          )}

          {!isAdmin && (
            <Link
              to="/guide"
              aria-label="Guide"
              title="Platform guide"
              className={`hidden h-9 w-9 items-center justify-center rounded-xl border no-underline transition-colors sm:flex ${
                dark
                  ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-[#363d4d] hover:text-white"
                  : "border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-white"
              }`}
            >
              <HelpCircle size={15} aria-hidden />
            </Link>
          )}

          {/* Profile Pill with Dropdown Menu (Change password & Log out) */}
          <div ref={profileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
              aria-label="Account menu"
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                profileMenuOpen
                  ? dark
                    ? "border-blue-500/60 bg-[#1b202b] text-slate-100"
                    : "border-blue-500 bg-white text-slate-900 shadow-sm"
                  : dark
                    ? "border-[#272c38] bg-[#171b24] text-slate-100 hover:border-[#363d4d]"
                    : "border-slate-300 bg-slate-50 text-slate-900 hover:border-slate-400 hover:bg-white"
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-blue-600 text-xs font-extrabold text-white shadow-sm">
                {(user?.name || user?.email || "T").charAt(0).toUpperCase()}
              </span>
              <div className="hidden min-w-0 leading-tight sm:block">
                <strong className={`block max-w-[120px] truncate text-xs font-bold ${dark ? "text-white" : "text-slate-900"}`}>
                  {user?.name || (isAdmin ? "Administrator" : "Trader")}
                </strong>
                <span className={`block text-[10px] font-semibold ${dark ? "text-amber-300" : "text-blue-700"}`}>
                  {isAdmin ? "Admin Console" : riskLabel ? `${riskLabel} profile` : "Configure profile"}
                </span>
              </div>
              <ChevronDown
                size={13}
                className={`hidden transition-transform duration-150 sm:block ${
                  profileMenuOpen ? "rotate-180" : ""
                } ${dark ? "text-slate-400" : "text-slate-500"}`}
                aria-hidden
              />
            </button>

            {profileMenuOpen && (
              <div
                role="menu"
                aria-label="Profile options"
                className={`absolute right-0 top-[calc(100%+8px)] z-[100] w-56 overflow-hidden rounded-2xl border shadow-2xl ${
                  dark ? "border-[#363d4d] bg-[#171b24] text-slate-100" : "border-slate-200 bg-white text-slate-900"
                }`}
              >
                <div
                  className={`border-0 border-b border-solid px-3.5 py-2.5 ${
                    dark ? "border-[#272c38] bg-[#141820]" : "border-slate-100 bg-slate-50/80"
                  }`}
                >
                  <strong className={`block truncate text-xs font-extrabold ${dark ? "text-white" : "text-slate-950"}`}>
                    {user?.name || (isAdmin ? "Administrator" : "Trader")}
                  </strong>
                  {user?.email && (
                    <span className={`block truncate text-[11px] ${dark ? "text-slate-400" : "text-slate-500"}`}>
                      {user.email}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-0.5 p-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setChangePasswordOpen(true);
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border-0 bg-transparent px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      dark
                        ? "text-slate-200 hover:bg-[#1f2533] hover:text-white"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                    }`}
                  >
                    <KeyRound size={14} className={dark ? "text-blue-400" : "text-blue-600"} aria-hidden />
                    <span>Change password</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setPinDialogOpen(true);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border-0 bg-transparent px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      dark
                        ? "text-slate-200 hover:bg-[#1f2533] hover:text-white"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <ShieldCheck size={14} className={dark ? "text-emerald-400" : "text-emerald-600"} aria-hidden />
                      <span>{pinStatus?.pinSet ? "Change sign-in PIN" : "Set sign-in PIN"}</span>
                    </span>
                    {pinStatus && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          pinStatus.pinSet
                            ? dark
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-emerald-100 text-emerald-700"
                            : dark
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {pinStatus.pinSet ? "On" : "Off"}
                      </span>
                    )}
                  </button>

                  <div className={`my-0.5 h-px ${dark ? "bg-[#272c38]" : "bg-slate-100"}`} role="separator" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setConfirmLogoutOpen(true);
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border-0 bg-transparent px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      dark
                        ? "text-rose-300 hover:bg-rose-500/15 hover:text-rose-200"
                        : "text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    }`}
                  >
                    <LogOut size={14} aria-hidden />
                    <span>Log out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ChangePasswordDialog
        open={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
        userName={user?.name || (isAdmin ? "Administrator" : "Trader")}
        userEmail={user?.email}
        dark={dark}
      />

      <PinSettingsDialog
        open={pinDialogOpen}
        onClose={() => setPinDialogOpen(false)}
        userName={user?.name || (isAdmin ? "Administrator" : "Trader")}
        userEmail={user?.email}
        dark={dark}
      />

      <LogoutConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={handleLogout}
        userName={user?.name || (isAdmin ? "Administrator" : "Trader")}
        userEmail={user?.email}
        dark={dark}
      />
    </header>
  );
}

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Bell,
  Briefcase,
  CalendarDays,
  ChartCandlestick,
  ChartNoAxesCombined,
  CreditCard,
  Crown,
  FileText,
  FlaskConical,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  ListTree,
  LogOut,
  Moon,
  Radar,
  Settings2,
  SlidersHorizontal,
  Star,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useGetConnectionStatusQuery } from "../api/connectionApi";
import { useGetMySubscriptionQuery } from "../api/subscriptionApi";
import type { ApiErrorShape } from "../api/baseApi";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { loggedOut } from "../features/auth/authSlice";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { SocketStatus } from "./SocketStatus";
import { useGetTradeAlertsQuery } from "../api/tradeAlertsApi";
import { UNREAD_ALERTS_ARGS } from "./NotificationCenter";
import { useIsAdmin } from "../features/auth/adminSession";
import { useUnseenSignals } from "../features/radar/SignalTimeline";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";

const DISCOVER_ITEMS = [
  { to: "/radar", label: "Radar", icon: Radar, end: false },
  { to: "/market", label: "Market Watch", icon: LayoutGrid, end: false },
  { to: "/option-chain", label: "Option Chain", icon: ListTree, end: false },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, end: false },
];

const MY_TRADING_ITEMS = [
  { to: "/trades", label: "Watchlist", icon: Star, end: false },
  { to: "/holdings", label: "Holdings", icon: Briefcase, end: false },
  { to: "/alerts", label: "Alerts", icon: Bell, end: false },
];

const REVIEW_ITEMS = [
  { to: "/pnl", label: "P&L", icon: Wallet, end: false },
  { to: "/eod-report", label: "Day Report", icon: FileText, end: false },
  { to: "/insights", label: "Insights", icon: ChartNoAxesCombined, end: false },
];

const SETTINGS_ITEMS = [
  { to: "/connection", label: "Connection", icon: Link2, end: false },
  { to: "/preferences", label: "Preferences", icon: SlidersHorizontal, end: false },
  { to: "/subscription", label: "Subscription", icon: Crown, end: false },
  { to: "/guide", label: "Guide", icon: HelpCircle, end: false },
];

type SidebarStatusTone = "good" | "plan" | "warn" | "bad" | "neutral";

function statusLinkStyles(tone: SidebarStatusTone, dark: boolean, isActive: boolean) {
  if (tone === "good") {
    return {
      link: dark
        ? `!border-emerald-500/45 !bg-emerald-500/15 !text-emerald-200 hover:!border-emerald-400/70 hover:!bg-emerald-500/20 ${
            isActive ? "shadow-sm" : ""
          }`
        : `!border-emerald-300 !bg-emerald-50 !text-emerald-800 hover:!border-emerald-400 ${
            isActive ? "shadow-sm" : ""
          }`,
      icon: "!text-emerald-400",
      badge: dark
        ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-300"
        : "border-emerald-300 bg-emerald-100 text-emerald-800",
      dot: "bg-emerald-400 animate-pulse",
    };
  }
  if (tone === "plan") {
    return {
      link: dark
        ? `!border-amber-400/40 !bg-amber-500/10 !text-amber-100 hover:!border-amber-400/70 hover:!bg-amber-500/15 ${
            isActive ? "shadow-sm" : ""
          }`
        : `!border-amber-300 !bg-amber-50 !text-amber-900 hover:!border-amber-400 ${
            isActive ? "shadow-sm" : ""
          }`,
      icon: "!text-amber-400",
      badge: dark
        ? "border-amber-400/40 bg-amber-500/20 text-amber-300"
        : "border-amber-300 bg-amber-100 text-amber-800",
      dot: "bg-amber-400",
    };
  }
  if (tone === "warn") {
    return {
      link: dark
        ? `!border-amber-500/45 !bg-amber-500/15 !text-amber-200 hover:!border-amber-400/70 hover:!bg-amber-500/20 ${
            isActive ? "shadow-sm" : ""
          }`
        : `!border-amber-300 !bg-amber-50 !text-amber-800 hover:!border-amber-400 ${
            isActive ? "shadow-sm" : ""
          }`,
      icon: "!text-amber-400",
      badge: dark
        ? "border-amber-400/40 bg-amber-500/20 text-amber-300"
        : "border-amber-300 bg-amber-100 text-amber-800",
      dot: "bg-amber-400 animate-pulse",
    };
  }
  if (tone === "bad") {
    return {
      link: dark
        ? `!border-rose-500/50 !bg-rose-500/15 !text-rose-200 hover:!border-rose-400/75 hover:!bg-rose-500/20 ${
            isActive ? "shadow-sm" : ""
          }`
        : `!border-rose-300 !bg-rose-50 !text-rose-800 hover:!border-rose-400 ${
            isActive ? "shadow-sm" : ""
          }`,
      icon: "!text-rose-400",
      badge: dark
        ? "border-rose-400/40 bg-rose-500/20 text-rose-300"
        : "border-rose-300 bg-rose-100 text-rose-800",
      dot: "bg-rose-400 animate-pulse",
    };
  }
  return {
    link: dark
      ? "!border-[#272c38] !bg-[#171b24] !text-slate-300"
      : "!border-slate-200 !bg-slate-50 !text-slate-700",
    icon: "",
    badge: dark
      ? "border-[#363d4d] bg-slate-800 text-slate-400"
      : "border-slate-200 bg-slate-100 text-slate-500",
    dot: "bg-slate-400",
  };
}

const ADMIN_NAV_ITEMS = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/users", label: "Live users", icon: Users, end: false },
  { to: "/admin/signals", label: "Signals", icon: Activity, end: false },
  { to: "/backtesting", label: "Performance", icon: FlaskConical, end: false },
  { to: "/admin/options-backtest", label: "Options backtest", icon: FlaskConical, end: false },
  { to: "/admin/config", label: "Admin config", icon: Settings2, end: false },
  { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard, end: false },
  { to: "/admin/futures", label: "Futures controls", icon: ChartCandlestick, end: false },
];

/**
 * The nav list scrolls, which would clip tooltips that stick out to the right - so they're fixed-positioned next to
 * the hovered link instead (they only show in the collapsed, icon-only sidebar).
 */
function placeTooltip(event: MouseEvent<HTMLElement>) {
  const link = (event.target as HTMLElement).closest("a");
  const tip = link?.querySelector<HTMLElement>(".sidebar-tooltip");
  if (!link || !tip) return;
  const rect = link.getBoundingClientRect();
  tip.style.left = `${rect.right + 10}px`;
  tip.style.top = `${rect.top + rect.height / 2}px`;
}

export function Navbar({ mobileOpen = false, onCloseMobile }: { mobileOpen?: boolean; onCloseMobile?: () => void } = {}) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { dark, toggleTheme } = useAppTheme();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const wsConnected = useAppSelector((state) => state.market.connected);
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = useIsAdmin();
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const closeMobileRef = useRef(onCloseMobile);
  closeMobileRef.current = onCloseMobile;

  useEffect(() => {
    closeMobileRef.current?.();
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseMobile?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const { data: unreadAlerts } = useGetTradeAlertsQuery(UNREAD_ALERTS_ARGS, { skip: !isAuthenticated || isAdmin });
  const newSignals = useUnseenSignals();
  const { data: connectionStatus, error: connectionError, isLoading: isConnLoading } = useGetConnectionStatusQuery(undefined, {
    skip: !isAuthenticated || isAdmin,
  });
  const tokenExpired = Boolean(
    connectionStatus?.tokenExpiresAt && new Date(connectionStatus.tokenExpiresAt) <= new Date(),
  );
  const connErrorStatus = (connectionError as ApiErrorShape | undefined)?.status;
  const brokerHealthy = Boolean(
    connectionStatus && connectionStatus.status === "CONNECTED" && !tokenExpired && !connectionError,
  );
  const brokerDown = !isConnLoading && (!brokerHealthy || connErrorStatus === 404);
  const { data: subData, isLoading: isSubLoading } = useGetMySubscriptionQuery(undefined, {
    skip: !isAuthenticated || isAdmin,
  });
  const subAccess = subData?.access;
  const subEndingSoon = Boolean(subAccess?.active && subAccess.daysLeft <= 7 && !subData?.upcoming.length);
  const subTone: SidebarStatusTone = isSubLoading
    ? "neutral"
    : subAccess?.active
      ? subEndingSoon
        ? "warn"
        : "plan"
      : "bad";
  const unread = unreadAlerts
    ? unreadAlerts.items.filter((alert) => (alert.notify ?? alert.popup !== false) && !alert.resolvedAt).length
    : 0;

  if (!isAuthenticated || pathname.startsWith("/onboarding")) {
    return null;
  }

  const handleLogout = () => {
    dispatch(loggedOut());
    navigate("/login");
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[940] bg-black/60 backdrop-blur-[1px] min-[861px]:hidden"
          onClick={onCloseMobile}
          aria-hidden
        />
      )}
      <aside className={`sidebar ${mobileOpen ? "is-mobile-open" : ""}`}>
        {/* Brand Header (aligned 60px top slot with TopHeaderBar) */}
        <div className="sidebar-brand justify-between" title="TradeBuddy">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="sidebar-brand-mark">
              <TrendingUp size={16} strokeWidth={2.5} />
            </span>
            <span className="sidebar-brand-copy">
              <strong>TradeBuddy</strong>
              <small>{isAdmin ? "Admin console" : "Decision Support"}</small>
            </span>
          </div>
          {mobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border min-[861px]:hidden ${
                dark ? "border-[#272c38] bg-[#171b24] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>

        {/* Featured Dashboard Pill */}
        {!isAdmin && (
          <div className="shrink-0 px-3.5 pb-2.5 pt-3.5">
            <NavLink
              to="/"
              end
              aria-label="Dashboard"
              className={({ isActive }) =>
                `flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-bold no-underline transition-all ${
                  isActive
                    ? dark
                      ? "border-blue-500/45 bg-[#1d222e] text-white shadow-sm"
                      : "border-blue-300 bg-blue-50 text-blue-800 shadow-sm"
                    : dark
                      ? "border-[#272c38]/90 bg-[#171b24] text-slate-300 hover:border-[#363d4d] hover:bg-[#1e2431] hover:text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                <LayoutDashboard size={16} className={pathname === "/" ? (dark ? "text-blue-400" : "text-blue-600") : "opacity-80"} />
                <span className="sidebar-label">Dashboard</span>
              </span>
            </NavLink>
          </div>
        )}

        {/* Navigation Links grouped cleanly: Discover, My trading, Review, Settings */}
        <nav className="sidebar-nav" aria-label="Main" onMouseOver={placeTooltip}>
          {isAdmin ? (
            <>
              <span className="sidebar-section">Admin Console</span>
              <div className="sidebar-group-rail">
                {ADMIN_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} aria-label={label}>
                    <Icon />
                    <span className="sidebar-label">{label}</span>
                    <span className="sidebar-tooltip">{label}</span>
                  </NavLink>
                ))}
              </div>
            </>
          ) : (
            <>
              <span className="sidebar-section">Discover</span>
              <div className="sidebar-group-rail">
                {DISCOVER_ITEMS.map(({ to, label, icon: Icon, end }) => {
                  const badge = to === "/radar" ? newSignals : 0;
                  return (
                    <NavLink
                      key={to}
                      to={to}
                      end={end}
                      className={({ isActive }) =>
                        isActive || (to === "/radar" && (pathname.startsWith("/opportunity/") || pathname.startsWith("/futures"))) ? "active" : ""
                      }
                      aria-label={badge ? `${label} (${badge} new setups)` : label}
                    >
                      <Icon />
                      <span className="sidebar-label">{label}</span>
                      {badge > 0 && (
                        <span
                          className={`sidebar-label ml-auto rounded-md border px-1.5 py-0.5 text-xs font-extrabold tabular-nums ${
                            dark
                              ? "border-blue-500/35 bg-blue-500/15 text-blue-400"
                              : "border-blue-200 bg-blue-50 text-blue-700"
                          }`}
                        >
                          {badge > 99 ? "99+" : badge}
                        </span>
                      )}
                      <span className="sidebar-tooltip">{label}</span>
                    </NavLink>
                  );
                })}
              </div>

              <div className="sidebar-divider" />
              <span className="sidebar-section">My trading</span>
              <div className="sidebar-group-rail">
                {MY_TRADING_ITEMS.map(({ to, label, icon: Icon, end }) => {
                  const badge = to === "/alerts" ? unread : 0;
                  return (
                    <NavLink
                      key={to}
                      to={to}
                      end={end}
                      aria-label={badge ? `${label} (${badge} unread)` : label}
                    >
                      <Icon />
                      <span className="sidebar-label">{label}</span>
                      {badge > 0 && (
                        <span
                          className={`sidebar-label ml-auto rounded-md border px-1.5 py-0.5 text-xs font-extrabold tabular-nums ${
                            dark
                              ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                              : "border-rose-200 bg-rose-50 text-rose-700"
                          }`}
                        >
                          {badge > 99 ? "99+" : badge}
                        </span>
                      )}
                      <span className="sidebar-tooltip">{label}</span>
                    </NavLink>
                  );
                })}
              </div>

              <div className="sidebar-divider" />
              <span className="sidebar-section">Review</span>
              <div className="sidebar-group-rail">
                {REVIEW_ITEMS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} aria-label={label}>
                    <Icon />
                    <span className="sidebar-label">{label}</span>
                    <span className="sidebar-tooltip">{label}</span>
                  </NavLink>
                ))}
              </div>

              <div className="sidebar-divider" />
              <span className="sidebar-section">Settings</span>
              <div className="sidebar-group-rail">
                {SETTINGS_ITEMS.map(({ to, label, icon: Icon, end }) => {
                  if (to === "/connection" || to === "/subscription") {
                    const statusTone: SidebarStatusTone =
                      to === "/connection"
                        ? brokerHealthy
                          ? "good"
                          : brokerDown
                            ? "bad"
                            : "neutral"
                        : subTone;
                    const connStatusText = brokerHealthy
                      ? "Active"
                      : brokerDown
                        ? tokenExpired
                          ? "Expired"
                          : "Offline"
                        : "Check";
                    const neutralSt = statusLinkStyles(statusTone, dark, false);

                    return (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        aria-label={to === "/connection" ? `${label} (${connStatusText})` : label}
                        className={({ isActive }) =>
                          `!h-[38px] !gap-2 !rounded-xl !border !px-2.5 before:!hidden transition-all ${statusLinkStyles(statusTone, dark, isActive).link}`
                        }
                      >
                        <Icon className={neutralSt.icon} />
                        <span className="sidebar-label whitespace-nowrap">{label}</span>
                        {to === "/connection" && (
                          <span
                            className={`sidebar-label ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10.5px] font-extrabold ${neutralSt.badge}`}
                          >
                            <i className={`h-1.5 w-1.5 rounded-full ${neutralSt.dot}`} aria-hidden />
                            {connStatusText}
                          </span>
                        )}
                        <span className="sidebar-tooltip">
                          {to === "/connection" ? `${label} · ${connStatusText}` : label}
                        </span>
                      </NavLink>
                    );
                  }

                  return (
                    <NavLink key={to} to={to} end={end} aria-label={label}>
                      <Icon />
                      <span className="sidebar-label">{label}</span>
                      <span className="sidebar-tooltip">{label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </>
          )}
        </nav>

      {/* Monitor Socket Status Widget */}
      {!isAdmin && (
        <div className="sidebar-label px-3.5 py-1.5">
          <SocketStatus placement="up" />
        </div>
      )}

      {/* Bottom Workspace Theme & Action Footer */}
      <div className="sidebar-footer">
        {!isAdmin && (
          <div
            className={`sidebar-risk-card rounded-xl border px-3 py-2 ${
              dark
                ? "border-[#272c38]/90 bg-[#171b24]"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold ${dark ? "text-slate-300" : "text-slate-600"}`}>
                Appearance
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? "Switch full app to Light mode" : "Switch full app to Dark mode"}
                aria-pressed={dark}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                  dark ? "border-[#363d4d] bg-[#12151c] text-slate-200" : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                {dark ? <Moon size={12} className="text-blue-400" aria-hidden /> : <Sun size={12} className="text-amber-500" aria-hidden />}
                {dark ? "Dark" : "Light"}
              </button>
            </div>
          </div>
        )}

        {/* Socket + Boxed Log Out Footer */}
        <div className="flex items-center gap-2 pt-0.5">
          {!isAdmin && (
            <span
              className={`ws-indicator ${wsConnected ? "ws-connected" : "ws-disconnected"}`}
              aria-label={wsConnected ? "Live market feed" : "Offline"}
              title={wsConnected ? "Live market feed" : "Offline"}
            >
              <span className="sidebar-tooltip">{wsConnected ? "Live market feed" : "Offline"}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setConfirmLogoutOpen(true)}
            className={`logout-btn flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
              dark
                ? "border-[#272c38] bg-[#171b24] text-slate-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            }`}
            aria-label="Logout"
          >
            <LogOut size={14} aria-hidden />
            <span className="sidebar-label">Log Out</span>
            <span className="sidebar-tooltip">Logout</span>
          </button>
        </div>

        <div className="sr-only">
          {user?.name || (isAdmin ? "Administrator" : "Trader")} · {user?.email || "Personal account"}
        </div>
      </div>

      <LogoutConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={handleLogout}
        userName={user?.name || (isAdmin ? "Administrator" : "Trader")}
        userEmail={user?.email}
        dark={dark}
      />
    </aside>
    </>
  );
}

import { Briefcase, LayoutDashboard, Radar, Star } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import { useIsAdmin } from "../features/auth/adminSession";
import { useAppTheme } from "../features/theme/ThemeProvider";

const MOBILE_TABS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/radar", label: "Radar", icon: Radar, end: false },
  { to: "/trades", label: "Watchlist", icon: Star, end: false },
  { to: "/holdings", label: "Holdings", icon: Briefcase, end: false },
] as const;

/** Sticky 4-destination bottom tab bar on mobile screens (`<= 860px`). */
export function MobileBottomNav() {
  const { pathname } = useLocation();
  const { dark } = useAppTheme();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const isAdmin = useIsAdmin();

  if (!isAuthenticated || isAdmin || pathname === "/login" || pathname.startsWith("/onboarding")) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile quick navigation"
      className={`mobile-bottom-nav fixed inset-x-0 bottom-0 z-[900] grid h-[62px] grid-cols-4 border-t px-1 backdrop-blur-md min-[861px]:hidden ${
        dark ? "border-[#272c38] bg-[#141820]/95 text-slate-300" : "border-slate-200 bg-white/95 text-slate-600"
      }`}
    >
      {MOBILE_TABS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => {
            const active =
              isActive ||
              (to === "/radar" && (pathname.startsWith("/opportunity/") || pathname.startsWith("/futures")));
            return `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-xs font-bold no-underline transition-colors ${
              active
                ? dark
                  ? "text-blue-400"
                  : "text-blue-600"
                : dark
                  ? "text-slate-400 hover:text-slate-200"
                  : "text-slate-500 hover:text-slate-900"
            }`;
          }}
        >
          <Icon size={18} aria-hidden />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

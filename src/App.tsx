import { useServerSettingsSync } from "./features/settings/useServerSettingsSync";
import { useCallback, useState, type ReactElement, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { TopHeaderBar } from "./components/TopHeaderBar";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LiveDataGate } from "./components/LiveDataGate";
import { useMarketSocket } from "./features/market/useMarketSocket";
import { useRadarSocket } from "./features/radar/useRadarSocket";
import { LoginPage } from "./pages/LoginPage";
import { WelcomeBackPage } from "./pages/WelcomeBackPage";
import { DashboardPage } from "./pages/DashboardPage";
import { MarketWatchPage } from "./pages/MarketWatchPage";
import { InstrumentDetailPage } from "./pages/InstrumentDetailPage";
import { OptionChainPage } from "./pages/OptionChainPage";
import { PortfolioPage } from "./pages/PortfolioPage";
import { PreferencesPage } from "./pages/PreferencesPage";
import { RadarPage } from "./pages/RadarPage";
import { OpportunityDetailPage } from "./pages/OpportunityDetailPage";
import { AlertsPage } from "./pages/AlertsPage";
import { CalendarPage } from "./pages/CalendarPage";
import { RiskDisclaimerGate } from "./components/RiskDisclaimerGate";
import { BacktestingPage } from "./pages/BacktestingPage";
import { LockedTradesPage } from "./pages/LockedTradesPage";
import { LockedTradeDetailPage } from "./pages/LockedTradeDetailPage";
import { HoldingsPage } from "./pages/HoldingsPage";
import { InsightsPage } from "./pages/InsightsPage";
import { PnlPage } from "./pages/PnlPage";
import { EodReportPage } from "./pages/EodReportPage";
import { GuidePage } from "./pages/GuidePage";
import { NotificationCenter } from "./components/NotificationCenter";
import { FuturesAlertWatcher } from "./features/futures/FuturesAlerts";
import { AttentionBar } from "./components/AttentionBar";
import { AdminAiPage } from "./pages/AdminAiPage";
import { AdminConfigPage } from "./pages/AdminConfigPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { AdminSignalsPage } from "./pages/AdminSignalsPage";
import { AdminUserDetailPage } from "./pages/AdminUserDetailPage";
import { OnboardingRouteGuard } from "./components/OnboardingRouteGuard";
import { WelcomeOnboardingPage } from "./pages/onboarding/WelcomeOnboardingPage";
import { PinOnboardingPage } from "./pages/onboarding/PinOnboardingPage";
import { SettingsOnboardingPage } from "./pages/onboarding/SettingsOnboardingPage";
import { OiChainProvider } from "./features/oiChain/OiChainProvider";
import { PricingPage } from "./pages/PricingPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { ChoosePlanPage, OnboardingPlanPage, RequirePlan } from "./pages/ChoosePlanPage";
import { MySubscriptionPage } from "./pages/MySubscriptionPage";
import { AdminSubscriptionsPage } from "./pages/AdminSubscriptionsPage";
import { SubscriptionPrompt } from "./components/SubscriptionPrompt";
import { PlanLapsedBanner } from "./components/PlanLapsedBanner";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AdminFuturesPage } from "./pages/AdminFuturesPage";
import { FuturesStockPage, FuturesStocksPage } from "./pages/FuturesStocksPage";
import { FuturesRadarPage } from "./pages/FuturesRadarPage";
import { FuturesRadarDetailPage } from "./pages/FuturesRadarDetailPage";
import { FuturesSignalsPage } from "./pages/FuturesSignalsPage";
import { FuturesPaperPage } from "./pages/FuturesPaperPage";
import { FuturesRolloverPage } from "./pages/FuturesRolloverPage";
import { FuturesBacktestPage } from "./pages/FuturesBacktestPage";
import { RadarSegmentLayout } from "./features/radar/RadarSegmentLayout";
import { AdminOptionsBacktestPage } from "./pages/AdminOptionsBacktestPage";
import { getToken } from "./api/baseApi";
import { isAdminPath, useIsAdmin } from "./features/auth/adminSession";
import { ThemeProvider } from "./features/theme/ThemeProvider";
import { CapitalPrompt } from "./components/CapitalPrompt";
import { SetupCompletionPrompt } from "./components/SetupCompletionPrompt";
import { LiveDataOfflinePrompt } from "./components/ContactAdminNotice";
import { PrivacyPage, TermsPage } from "./pages/legal/LegalPages";
import { isLegalPath, PRIVACY_PATH, TERMS_PATH } from "./features/legal/legal";

/** The trader app's live connections - one each for the app's lifetime. Admin accounts don't open them. */
function TraderRuntime(): null {
  useMarketSocket();
  useRadarSocket();
  // The account's saved Configurations, on every device - not only after a visit to the Configurations page.
  useServerSettingsSync();
  return null;
}

/**
 * Admin accounts get the admin console only: any trader page sends them to the admin dashboard. Trader accounts
 * are sent away from admin pages (the server refuses them there anyway).
 */
function RoleScope({ isAdmin, children }: { isAdmin: boolean; children: ReactElement }): ReactElement {
  const { pathname } = useLocation();
  const isAuthenticated = Boolean(getToken());
  // Terms of Use and Privacy Policy are public - readable by anyone, any role.
  if (isLegalPath(pathname) || isAccountRecoveryPath(pathname) || pathname === "/welcome-back") return children;
  if (isAdmin && !isAdminPath(pathname) && pathname !== "/login") return <Navigate to="/admin" replace />;
  if (isAuthenticated && !isAdmin && isAdminPath(pathname)) return <Navigate to="/" replace />;
  return children;
}

/** Forgot / reset password: open to anyone, signed in or not, any role (an admin can forget a password too). */
const isAccountRecoveryPath = (pathname: string) => pathname === "/forgot-password" || pathname === "/reset-password";

/** Authentication and onboarding screens must not inherit the desktop app chrome. */
function RouteChrome({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const bareRoute = pathname === "/login" || pathname === "/welcome-back" || isAccountRecoveryPath(pathname) || pathname.startsWith("/onboarding/") || isLegalPath(pathname);
  return <div className={bareRoute ? "route-chrome-bare" : undefined}>{children}</div>;
}

export default function App() {
  const isAdmin = useIsAdmin();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  return (
    <ThemeProvider>
      <BrowserRouter>
      <RouteChrome>
      {!isAdmin && <TraderRuntime />}
      <OiChainProvider>
        <div className="app-shell">
          {!isAdmin && <RiskDisclaimerGate />}
          <Navbar mobileOpen={mobileMenuOpen} onCloseMobile={closeMobileMenu} />
          {/* Locked-trade popups - one instance for the whole app, so they show on every page. */}
          {!isAdmin && <NotificationCenter />}
          {/* Futures Radar "alert me" pop-ups - new alerts show on every page. */}
          {!isAdmin && <FuturesAlertWatcher />}
          {/* Upgrade / renew prompt when a premium request answers 402 - once, app-wide. */}
          {!isAdmin && <SubscriptionPrompt />}
          <div className="app-main">
            <TopHeaderBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
            {/* Free trial / plan ran out: says so on every page, with the way to a plan. */}
            {!isAdmin && <PlanLapsedBanner />}
            {/* Locked trades that need the user - shown on every page. */}
            {!isAdmin && <AttentionBar />}
            {!isAdmin && <SetupCompletionPrompt />}
            {/* Accounts without a trading capital are asked to add their own. */}
            {!isAdmin && <CapitalPrompt />}
            {!isAdmin && <LiveDataOfflinePrompt />}
            <div className="app-content-scroll">
              <RoleScope isAdmin={isAdmin}>
              <Routes>
              <Route path="/login" element={getToken() ? <Navigate to="/onboarding/welcome" replace /> : <LoginPage />} />
              <Route path="/welcome-back" element={<ProtectedRoute><WelcomeBackPage /></ProtectedRoute>} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              {/* Pricing is open signed out too; billing stays reachable after a subscription ends. */}
              <Route path="/pricing" element={<PricingPage />} />
              <Route path={TERMS_PATH} element={<TermsPage />} />
              <Route path={PRIVACY_PATH} element={<PrivacyPage />} />
              <Route path="/subscription" element={<ProtectedRoute><MySubscriptionPage /></ProtectedRoute>} />
              {/* No trial or plan while subscriptions are enforced: the dashboard and premium pages send users here. */}
              <Route path="/choose-plan" element={<ProtectedRoute><ChoosePlanPage /></ProtectedRoute>} />
              <Route path="/admin/subscriptions" element={<ProtectedRoute><AdminSubscriptionsPage /></ProtectedRoute>} />
              <Route path="/admin/subscriptions/:tab" element={<ProtectedRoute><AdminSubscriptionsPage /></ProtectedRoute>} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <RequirePlan><LiveDataGate inline><DashboardPage /></LiveDataGate></RequirePlan>
                  </ProtectedRoute>
                }
              />
              {/* The Options | Futures switch sits outside the plan and Upstox gates, so Futures is always one click away. */}
              <Route path="/radar" element={<ProtectedRoute><RadarSegmentLayout segment="OPTIONS"><RequirePlan inline><LiveDataGate><RadarPage /></LiveDataGate></RequirePlan></RadarSegmentLayout></ProtectedRoute>} />
              <Route path="/market" element={<ProtectedRoute><RequirePlan><LiveDataGate><MarketWatchPage /></LiveDataGate></RequirePlan></ProtectedRoute>} />
              <Route path="/opportunity/:symbol/:strategy" element={<ProtectedRoute><RequirePlan><LiveDataGate><OpportunityDetailPage /></LiveDataGate></RequirePlan></ProtectedRoute>} />
              <Route path="/watchlist" element={<Navigate to="/trades" replace />} />
              <Route path="/strategies" element={<Navigate to="/preferences" replace />} />
              <Route path="/settings" element={<Navigate to="/preferences" replace />} />
              <Route path="/admin" element={<ProtectedRoute><AdminDashboardPage /></ProtectedRoute>} />
              <Route path="/backtesting" element={<ProtectedRoute><BacktestingPage /></ProtectedRoute>} />
              <Route path="/admin/ai" element={<ProtectedRoute><AdminAiPage /></ProtectedRoute>} />
              <Route path="/admin/config" element={<ProtectedRoute><AdminConfigPage /></ProtectedRoute>} />
              <Route path="/admin/users" element={<ProtectedRoute><AdminUsersPage /></ProtectedRoute>} />
              <Route path="/admin/signals" element={<ProtectedRoute><AdminSignalsPage /></ProtectedRoute>} />
              <Route path="/admin/users/:id" element={<ProtectedRoute><AdminUserDetailPage /></ProtectedRoute>} />
              <Route path="/admin/futures" element={<ProtectedRoute><AdminFuturesPage /></ProtectedRoute>} />
              <Route path="/admin/options-backtest" element={<ProtectedRoute><AdminOptionsBacktestPage /></ProtectedRoute>} />
              {/* Futures module: the page redirects home unless the module is switched on. */}
              <Route path="/futures" element={<ProtectedRoute><FuturesStocksPage /></ProtectedRoute>} />
              <Route path="/futures/stock/:underlying" element={<ProtectedRoute><FuturesStockPage /></ProtectedRoute>} />
              <Route path="/futures/radar" element={<ProtectedRoute><RadarSegmentLayout segment="FUTURES"><FuturesRadarPage /></RadarSegmentLayout></ProtectedRoute>} />
              <Route path="/futures/radar/:profile/:instrument" element={<ProtectedRoute><RadarSegmentLayout segment="FUTURES"><FuturesRadarDetailPage /></RadarSegmentLayout></ProtectedRoute>} />
              <Route path="/futures/signals" element={<ProtectedRoute><FuturesSignalsPage /></ProtectedRoute>} />
              <Route path="/futures/predictions" element={<Navigate to="/futures/signals" replace />} />
              <Route path="/futures/paper" element={<ProtectedRoute><RadarSegmentLayout segment="FUTURES"><FuturesPaperPage /></RadarSegmentLayout></ProtectedRoute>} />
              <Route path="/futures/rollover" element={<ProtectedRoute><RadarSegmentLayout segment="FUTURES"><FuturesRolloverPage /></RadarSegmentLayout></ProtectedRoute>} />
              <Route path="/futures/backtest" element={<ProtectedRoute><RadarSegmentLayout segment="FUTURES"><FuturesBacktestPage /></RadarSegmentLayout></ProtectedRoute>} />
              <Route path="/alerts" element={<ProtectedRoute><AlertsPage /></ProtectedRoute>} />
              <Route path="/trades" element={<ProtectedRoute><LockedTradesPage /></ProtectedRoute>} />
              <Route path="/trades/:id" element={<ProtectedRoute><LockedTradeDetailPage /></ProtectedRoute>} />
              <Route path="/holdings" element={<ProtectedRoute><HoldingsPage /></ProtectedRoute>} />
              <Route path="/pnl" element={<ProtectedRoute><PnlPage /></ProtectedRoute>} />
              <Route path="/eod-report" element={<ProtectedRoute><EodReportPage /></ProtectedRoute>} />
              <Route path="/insights" element={<ProtectedRoute><RequirePlan><InsightsPage /></RequirePlan></ProtectedRoute>} />
              <Route path="/guide" element={<ProtectedRoute><GuidePage /></ProtectedRoute>} />
              <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
              <Route
                path="/instrument/:symbol"  
                element={
                  <ProtectedRoute>
                    <RequirePlan><LiveDataGate>
                      <InstrumentDetailPage />
                    </LiveDataGate></RequirePlan>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/option-chain"
                element={
                  <ProtectedRoute>
                    <RequirePlan><LiveDataGate>
                      <OptionChainPage />
                    </LiveDataGate></RequirePlan>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/portfolio"
                element={
                  <ProtectedRoute>
                    <PortfolioPage />
                  </ProtectedRoute>
                }
              />
              {/* Users have no Upstox setup - live data comes from the central (admin) account. */}
              <Route path="/connection" element={<Navigate to="/" replace />} />
              <Route
                path="/preferences"
                element={
                  <ProtectedRoute>
                    <PreferencesPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/onboarding/welcome" element={<ProtectedRoute><OnboardingRouteGuard><WelcomeOnboardingPage /></OnboardingRouteGuard></ProtectedRoute>} />
              <Route path="/onboarding/security-pin" element={<ProtectedRoute><OnboardingRouteGuard><PinOnboardingPage /></OnboardingRouteGuard></ProtectedRoute>} />
              <Route path="/onboarding/subscription" element={<ProtectedRoute><OnboardingRouteGuard><OnboardingPlanPage /></OnboardingRouteGuard></ProtectedRoute>} />
              <Route path="/onboarding/upstox" element={<Navigate to="/onboarding/settings" replace />} />
              <Route path="/onboarding/settings" element={<ProtectedRoute><OnboardingRouteGuard><SettingsOnboardingPage /></OnboardingRouteGuard></ProtectedRoute>} />
              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              </RoleScope>
            </div>
          </div>
          {!isAdmin && <MobileBottomNav />}
        </div>
      </OiChainProvider>
      </RouteChrome>
    </BrowserRouter>
    </ThemeProvider>
  );
}

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { SubscriptionStatusDto } from "../../src/api/subscriptionTypes";

let mine: SubscriptionStatusDto | undefined;

vi.mock("../../src/api/subscriptionApi", () => ({
  useGetPlansQuery: () => ({ data: { plans: [], offers: [], tax: { bps: 1800, label: "GST" }, trialAvailable: false }, isLoading: false, isError: false }),
  useGetMySubscriptionQuery: () => ({ data: mine, isLoading: false, isError: false, refetch: vi.fn() }),
  useStartTrialMutation: () => [vi.fn(), { isLoading: false }],
  useGetQuoteMutation: () => [vi.fn(() => ({ unwrap: () => new Promise(() => undefined) })), { isLoading: false }],
  useGetCheckoutOffersQuery: () => ({ data: undefined, isLoading: false, isError: false }),
  useStartCheckoutMutation: () => [vi.fn()],
  useRetryCheckoutMutation: () => [vi.fn()],
  useVerifyCheckoutMutation: () => [vi.fn()],
  useReportPaymentFailureMutation: () => [vi.fn()],
  useCancelSubscriptionMutation: () => [vi.fn(), { isLoading: false }],
  useGetMyPaymentsQuery: () => ({ data: [] }),
  useGetSubscriptionNoticesQuery: () => ({ data: [] }),
  useMarkSubscriptionNoticesReadMutation: () => [vi.fn()],
  useLazyGetReceiptQuery: () => [vi.fn()],
}));
vi.mock("../../src/api/onboardingApi", () => ({ useGetOnboardingStateQuery: () => ({ refetch: vi.fn() }) }));
vi.mock("../../src/app/hooks", () => ({
  useAppSelector: (pick: (state: unknown) => unknown) => pick({ auth: { isAuthenticated: true, riskAcknowledged: true, user: { name: "Neha", email: "neha@example.com" } }, market: { connected: true } }),
  useAppDispatch: () => vi.fn(),
}));
// The sidebar's unrelated live widgets.
vi.mock("../../src/api/tradeAlertsApi", () => ({
  useGetTradeAlertsQuery: () => ({ data: undefined }),
  useGetTradeAlertPrefsQuery: () => ({ data: undefined, isFetching: false, isError: false, refetch: () => {} }),
  useUpdateTradeAlertPrefsMutation: () => [() => ({ unwrap: () => Promise.resolve({}) }), { isLoading: false, isError: false }],
}));
vi.mock("../../src/features/radar/SignalTimeline", () => ({ useUnseenSignals: () => 0 }));
vi.mock("../../src/components/SocketStatus", () => ({ SocketStatus: () => null }));
vi.mock("../../src/components/NotificationCenter", () => ({ UNREAD_ALERTS_ARGS: {} }));
vi.mock("../../src/features/auth/adminSession", () => ({ useIsAdmin: () => false, isAdminSession: () => false }));
vi.mock("../../src/features/theme/ThemeProvider", () => ({ useAppTheme: () => ({ dark: false, toggleTheme: vi.fn() }) }));

const { PlanLapsedBanner } = await import("../../src/components/PlanLapsedBanner");
const { RequirePlan, ChoosePlanPage } = await import("../../src/pages/ChoosePlanPage");
const { Navbar } = await import("../../src/components/Navbar");
const { SubscriptionPrompt } = await import("../../src/components/SubscriptionPrompt");
const { SubscriptionStatusCard } = await import("../../src/components/SubscriptionStatusCard");
const { SUBSCRIPTION_REQUIRED_EVENT } = await import("../../src/api/baseApi");
const { lapseOf, premiumPageFor, premiumLocked } = await import("../../src/features/subscription/expiry");

const status = (access: Partial<SubscriptionStatusDto["access"]>, over: Partial<SubscriptionStatusDto> = {}): SubscriptionStatusDto => ({
  enforced: true,
  access: { active: false, status: "EXPIRED", planName: null, planCode: null, features: [], endsAt: null, daysLeft: 0, cancelAtPeriodEnd: false, endedFrom: null, endedAt: null, ...access },
  current: null,
  upcoming: [],
  history: [],
  trialAvailable: false,
  trialDays: 7,
  ...over,
});
const trialEnded = () => status({ endedFrom: "TRIAL", endedAt: "2026-11-27T06:00:00.000Z" });
const planEnded = () => status({ endedFrom: "PLAN", endedAt: "2026-11-27T06:00:00.000Z" });
const active = () => status({ active: true, status: "ACTIVE", planName: "1 Month", features: ["RADAR"], endsAt: "2026-12-30T06:00:00.000Z", daysLeft: 22 });

function Where() {
  const location = useLocation();
  return <span data-testid="where">{`${location.pathname}|${JSON.stringify(location.state ?? null)}`}</span>;
}
const renderAt = (path: string, ui: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/choose-plan" element={<><ChoosePlanPage /><Where /></>} />
        <Route path="*" element={<>{ui}<Where /></>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  sessionStorage.clear();
  mine = trialEnded();
});

describe("after the free trial ends without a purchase", () => {
  it("shows a banner on every page saying the trial ended, that data is kept, with Choose a plan", async () => {
    renderAt("/holdings", <PlanLapsedBanner />);
    const banner = screen.getByRole("status", { name: "Trial expired" });
    expect(banner).toHaveTextContent("Your free trial ended on 27 Nov 2026.");
    expect(banner).toHaveTextContent("Premium features are locked. Your watchlist, positions, alerts and history are kept");
    expect(within(banner).getByRole("link", { name: /Choose a plan/ })).toHaveAttribute("href", "/pricing");
  });

  it("the banner can be hidden for the session, stays off billing pages, and never shows with a plan", async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt("/holdings", <PlanLapsedBanner />);
    await user.click(screen.getByRole("button", { name: "Hide for now" }));
    expect(screen.queryByRole("status", { name: "Trial expired" })).toBeNull();
    unmount();
    renderAt("/pnl", <PlanLapsedBanner />);
    expect(screen.queryByRole("status", { name: "Trial expired" })).toBeNull();

    sessionStorage.clear();
    const billing = renderAt("/subscription", <PlanLapsedBanner />);
    expect(screen.queryByRole("status", { name: "Trial expired" })).toBeNull();
    billing.unmount();
    mine = active();
    renderAt("/holdings", <PlanLapsedBanner />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("opening a premium page leads to the plan page, which names the page, says the trial ended and lists what's still free", () => {
    renderAt("/market", <RequirePlan><p>market watch</p></RequirePlan>);
    expect(screen.queryByText("market watch")).toBeNull();
    expect(screen.getByTestId("where").textContent).toBe('/choose-plan|{"from":"/market"}');
    expect(screen.getByRole("heading", { level: 1, name: "Your free trial has ended" })).toBeInTheDocument();
    expect(screen.getByText(/Your free trial ended on 27 Nov 2026\./)).toHaveTextContent("Market Watch is a premium feature.");
    const free = screen.getByRole("region", { name: "Still available without a plan" });
    expect(free).toHaveTextContent("Nothing on your account was deleted.");
    for (const [label, href] of [["Holdings", "/holdings"], ["Watchlist", "/trades"], ["Alerts", "/alerts"], ["P&L", "/pnl"], ["Day Report", "/eod-report"], ["Preferences", "/preferences"], ["Subscription", "/subscription"]]) {
      expect(within(free).getByRole("link", { name: new RegExp(`^${label.replace("&", "&")}`) })).toHaveAttribute("href", href);
    }
  });

  it("the Options Radar shows the same, in place", () => {
    renderAt("/radar", <RequirePlan inline><p>radar</p></RequirePlan>);
    expect(screen.getByTestId("where").textContent).toBe("/radar|null");
    expect(screen.getByRole("heading", { level: 1, name: "Your free trial has ended" })).toBeInTheDocument();
    expect(screen.getByText(/Radar/, { selector: "strong" })).toBeInTheDocument();
  });

  it("a lapsed paid plan is worded as a renewal, not a trial", () => {
    mine = planEnded();
    renderAt("/holdings", <PlanLapsedBanner />);
    const banner = screen.getByRole("status", { name: "Plan expired" });
    expect(banner).toHaveTextContent("Your premium access ended on 27 Nov 2026.");
    expect(within(banner).getByRole("link", { name: /Renew now/ })).toBeInTheDocument();
  });

  it("marks premium items in the sidebar with a lock, leaves free ones alone, and flags the Subscription item", () => {
    renderAt("/holdings", <Navbar />);
    for (const name of ["Dashboard", "Radar", "Market Watch", "Option Chain", "Insights"]) {
      expect(screen.getByRole("link", { name: `${name} (premium, trial expired)` })).toBeInTheDocument();
    }
    for (const name of ["Watchlist", "Holdings", "Alerts", "P&L", "Day Report", "Calendar", "Preferences", "Guide"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Subscription" })).toHaveTextContent("Expired");
  });

  it("no locks while a plan is active", () => {
    mine = active();
    renderAt("/", <Navbar />);
    expect(screen.getByRole("link", { name: "Radar" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /premium/ })).toBeNull();
  });

  it("a premium request refused with trialEnded opens 'Your free trial has ended' with Choose a plan", () => {
    renderAt("/holdings", <SubscriptionPrompt />);
    act(() => {
      window.dispatchEvent(new CustomEvent(SUBSCRIPTION_REQUIRED_EVENT, { detail: { message: "Your free trial has ended - choose a plan to keep using this feature", expired: true, trialEnded: true } }));
    });
    expect(screen.getByRole("dialog", { name: "Your free trial has ended" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/pricing");
  });

  it("the dashboard status card says the trial ended", () => {
    renderAt("/x", <SubscriptionStatusCard />);
    const card = screen.getByRole("region", { name: "Your subscription" });
    expect(card).toHaveTextContent("Your free trial ended on 27 Nov 2026. Premium features are locked - your data is kept.");
    expect(within(card).getByRole("link", { name: "Choose a plan" })).toBeInTheDocument();
  });
});

describe("expiry helpers", () => {
  it("tells a trial from a plan and ignores active, never-started and not-enforced accounts", () => {
    expect(lapseOf(trialEnded())).toEqual({ kind: "trial", endedAt: "2026-11-27T06:00:00.000Z" });
    expect(lapseOf(planEnded())?.kind).toBe("plan");
    expect(lapseOf(status({ endedFrom: undefined }))?.kind).toBe("plan"); // older server: no endedFrom
    expect(lapseOf(active())).toBeNull();
    expect(lapseOf(status({ status: "NONE" }))).toBeNull();
    expect(lapseOf({ ...trialEnded(), enforced: false })).toBeNull();
    expect(premiumLocked(status({ status: "NONE" }))).toBe(true);
    expect(premiumLocked({ ...trialEnded(), enforced: false })).toBe(false);
  });

  it("knows which paths are premium", () => {
    expect(premiumPageFor("/")?.label).toBe("Dashboard");
    expect(premiumPageFor("/opportunity/NIFTY/BULL_CALL_SPREAD")?.label).toBe("Opportunity analysis");
    expect(premiumPageFor("/option-chain")?.label).toBe("Option Chain");
    expect(premiumPageFor("/holdings")).toBeNull();
    expect(premiumPageFor("/trades/abc")).toBeNull();
  });
});

describe("sidebar Log Out control", () => {
  it("is labelled Logout, and the feed dot beside it carries no tooltip of its own on the button", () => {
    mine = active();
    const { container } = renderAt("/holdings", <Navbar />);
    const logout = screen.getByRole("button", { name: "Logout" });
    expect(logout.querySelector(".sidebar-tooltip")?.textContent).toBe("Logout");
    expect(logout.textContent).not.toMatch(/Live/);
    const dot = container.querySelector(".ws-indicator")!;
    expect(dot.getAttribute("title")).toBeNull(); // a native "Live market feed" title used to pop up next to the button
    expect(logout.contains(dot)).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import type { PlansDto, QuoteDto, SubscriptionStatusDto } from "../../src/api/subscriptionTypes";

const getQuote = vi.fn();
const cancel = vi.fn();
let mine: SubscriptionStatusDto | undefined;
const plans: PlansDto = {
  plans: [
    { id: "plan_trial", code: "TRIAL", name: "Free Trial", description: null, isTrial: true, durationDays: 7, basePaise: 0, planDiscountPaise: 0, subtotalPaise: 0, discountPercent: 0, features: ["Opportunity Radar (live signals)"], highlight: null },
    { id: "plan_month_1", code: "MONTH_1", name: "1 Month", description: null, isTrial: false, durationDays: 30, basePaise: 49_900, planDiscountPaise: 0, subtotalPaise: 49_900, discountPercent: 0, features: ["Opportunity Radar (live signals)"], highlight: null },
    { id: "plan_year_1", code: "YEAR_1", name: "1 Year", description: null, isTrial: false, durationDays: 365, basePaise: 598_800, planDiscountPaise: 209_580, subtotalPaise: 389_220, discountPercent: 35, features: ["Opportunity Radar (live signals)"], highlight: "Best Value" },
  ],
  offers: [],
  tax: { bps: 1800, label: "GST" },
  trialAvailable: true,
};
const quote = (o: Partial<QuoteDto> = {}): QuoteDto => ({ planId: "plan_year_1", basePaise: 598_800, planDiscountPaise: 209_580, subtotalPaise: 389_220, offer: null, coupon: null, discountPaise: 209_580, taxablePaise: 389_220, taxBps: 1800, taxLabel: "GST", taxPaise: 70_060, totalPaise: 459_280, notes: [], ...o });

vi.mock("../../src/api/subscriptionApi", () => ({
  useGetPlansQuery: () => ({ data: plans, isLoading: false, isError: false }),
  useGetMySubscriptionQuery: () => ({ data: mine, isLoading: false, isError: false }),
  useStartTrialMutation: () => [vi.fn(), { isLoading: false }],
  useGetQuoteMutation: () => [getQuote, { isLoading: false }],
  useStartCheckoutMutation: () => [vi.fn()],
  useRetryCheckoutMutation: () => [vi.fn()],
  useVerifyCheckoutMutation: () => [vi.fn()],
  useReportPaymentFailureMutation: () => [vi.fn()],
  useCancelSubscriptionMutation: () => [cancel, { isLoading: false }],
  useGetMyPaymentsQuery: () => ({ data: [] }),
  useGetSubscriptionNoticesQuery: () => ({ data: [] }),
  useMarkSubscriptionNoticesReadMutation: () => [vi.fn()],
  useLazyGetReceiptQuery: () => [vi.fn()],
}));

const { PricingPage } = await import("../../src/pages/PricingPage");
const { MySubscriptionPage } = await import("../../src/pages/MySubscriptionPage");
const { SubscriptionPrompt } = await import("../../src/components/SubscriptionPrompt");
const { SUBSCRIPTION_REQUIRED_EVENT } = await import("../../src/api/baseApi");
const { inrFromPaise } = await import("../../src/api/subscriptionTypes");
const { rupeesToPaise } = await import("../../src/pages/AdminSubscriptionsPage");

const status = (o: Partial<SubscriptionStatusDto["access"]> = {}): SubscriptionStatusDto => ({
  enforced: true,
  access: { active: true, status: "ACTIVE", planName: "1 Month", planCode: "MONTH_1", features: ["RADAR"], endsAt: "2026-12-20T06:00:00.000Z", daysLeft: 30, cancelAtPeriodEnd: false, ...o },
  current: null,
  upcoming: [],
  history: [],
  trialAvailable: false,
  trialDays: 7,
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem("tradebuddy_token", "x.eyJ1c2VySWQiOiJ1MSJ9.y");
  mine = status({ active: false, status: "NONE", planName: null, endsAt: null, daysLeft: 0 });
  getQuote.mockImplementation(({ couponCode }: { couponCode: string | null }) => ({
    unwrap: () => (couponCode === "BAD" ? Promise.reject({ message: "This coupon has expired" }) : Promise.resolve(couponCode ? quote({ coupon: { id: "c", code: couponCode, discountPaise: 38_922 }, taxablePaise: 350_298, taxPaise: 63_054, totalPaise: 413_352 }) : quote())),
  }));
});

describe("money in paise", () => {
  it("formats INR with Indian grouping and parses rupee input without floating point", () => {
    expect(inrFromPaise(459_280)).toBe("₹4,592.80");
    expect(inrFromPaise(1_00_00_000)).toBe("₹1,00,000");
    expect(rupeesToPaise("499.5")).toBe(49_950);
    expect(rupeesToPaise("0.07")).toBe(7);
    expect(rupeesToPaise("4.995")).toBeNull();
    expect(rupeesToPaise("-5")).toBeNull();
  });
});

describe("pricing page", () => {
  it("shows the yearly plan as Best Value with its original price, discount and final price", () => {
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const year = screen.getByRole("article", { name: "1 Year plan" });
    expect(within(year).getByText("Best Value")).toBeInTheDocument();
    expect(within(year).getByLabelText("Original price ₹5,988")).toBeInTheDocument();
    expect(within(year).getByText("35% off")).toBeInTheDocument();
    expect(within(year).getByText("₹3,892.20")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start free trial" })).toBeEnabled();
  });

  it("the checkout summary shows every discount, GST and the total; a coupon is checked by the server", async () => {
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Choose 1 Year" }));
    const summary = await screen.findByLabelText("Checkout summary");
    expect(within(summary).getByText("GST (18%)")).toBeInTheDocument();
    expect(within(summary).getByText("₹4,592.80")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Coupon code"), "bad");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This coupon has expired");

    await userEvent.clear(screen.getByLabelText("Coupon code"));
    await userEvent.type(screen.getByLabelText("Coupon code"), "save10");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText(/SAVE10 applied - you save ₹389.22/)).toBeInTheDocument();
    expect(getQuote).toHaveBeenLastCalledWith({ planId: "plan_year_1", couponCode: "SAVE10" });
    expect(screen.getByRole("button", { name: "Pay ₹4,133.52" })).toBeInTheDocument();
  });
});

describe("renew prompt and cancellation", () => {
  it("a 402 from any premium API opens one prompt - 'renew' after an expiry", async () => {
    // The prompt waits until the risk disclaimer is accepted (it never covers that gate).
    const store = configureStore({ reducer: { auth: () => ({ isAuthenticated: true, user: null, riskAcknowledged: true }) } });
    render(<Provider store={store}><MemoryRouter initialEntries={["/radar"]}><SubscriptionPrompt /></MemoryRouter></Provider>);
    act(() => {
      window.dispatchEvent(new CustomEvent(SUBSCRIPTION_REQUIRED_EVENT, { detail: { message: "Your subscription has ended - renew to keep using this feature", expired: true } }));
      window.dispatchEvent(new CustomEvent(SUBSCRIPTION_REQUIRED_EVENT, { detail: { message: "again", expired: true } }));
    });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByText("Your subscription has ended")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Renew now" })).toHaveAttribute("href", "/pricing");
  });

  it("cancelling offers 'at period end' (default, keeps access) and 'immediately' as clearly different choices", async () => {
    mine = status();
    cancel.mockReturnValue({ unwrap: () => Promise.resolve(status()) });
    render(<MemoryRouter><MySubscriptionPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Cancel subscription" }));
    expect(screen.getByText(/You keep premium access until 20 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Premium access stops right now/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel at period end" }));
    expect(cancel).toHaveBeenCalledWith({ mode: "END_OF_PERIOD", reason: null });
  });
});

describe("renew prompt waits for the risk disclaimer", () => {
  it("shows nothing until the disclaimer is accepted", () => {
    const store = configureStore({ reducer: { auth: () => ({ isAuthenticated: true, user: null, riskAcknowledged: false }) } });
    render(<Provider store={store}><MemoryRouter initialEntries={["/radar"]}><SubscriptionPrompt /></MemoryRouter></Provider>);
    act(() => {
      window.dispatchEvent(new CustomEvent(SUBSCRIPTION_REQUIRED_EVENT, { detail: { message: "needs a plan", expired: false } }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

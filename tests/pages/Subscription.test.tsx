import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import type { CheckoutCouponDto, CheckoutOffersDto, PaymentDto, PlansDto, QuoteDto, SubscriptionStatusDto } from "../../src/api/subscriptionTypes";

const getQuote = vi.fn();
const cancel = vi.fn();
const loadReceipt = vi.fn();
const downloadReceiptPdf = vi.fn(() => Promise.resolve());
let myPayments: PaymentDto[] = [];
let mine: SubscriptionStatusDto | undefined;
const offersAskedFor = vi.fn();
let checkoutOffers: CheckoutOffersDto | undefined;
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
  useGetCheckoutOffersQuery: (args: { planId: string }) => {
    offersAskedFor(args);
    return { data: checkoutOffers, isLoading: false, isError: false };
  },
  useStartCheckoutMutation: () => [vi.fn()],
  useRetryCheckoutMutation: () => [vi.fn()],
  useVerifyCheckoutMutation: () => [vi.fn()],
  useReportPaymentFailureMutation: () => [vi.fn()],
  useCancelSubscriptionMutation: () => [cancel, { isLoading: false }],
  useGetMyPaymentsQuery: () => ({ data: myPayments }),
  useGetSubscriptionNoticesQuery: () => ({ data: [] }),
  useMarkSubscriptionNoticesReadMutation: () => [vi.fn()],
  useLazyGetReceiptQuery: () => [loadReceipt],
}));
vi.mock("../../src/features/subscription/receiptPdf", () => ({ downloadReceiptPdf }));

const { PricingPage } = await import("../../src/pages/PricingPage");
const { MySubscriptionPage } = await import("../../src/pages/MySubscriptionPage");
const { OrderSummaryLines } = await import("../../src/features/subscription/components");
const { SubscriptionPrompt } = await import("../../src/components/SubscriptionPrompt");
const { SUBSCRIPTION_REQUIRED_EVENT } = await import("../../src/api/baseApi");
const { inrFromPaise, istDate } = await import("../../src/api/subscriptionTypes");
const { rupeesToPaise, reminderDays } = await import("../../src/pages/AdminSubscriptionsPage");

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
  myPayments = [];
  checkoutOffers = undefined;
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

  it("reads reminder days like '3, 1, 0' - 0 is the expiry date itself; junk and repeats are dropped", () => {
    expect(reminderDays("3, 1, 0")).toEqual([3, 1, 0]);
    expect(reminderDays(" 7,3 ,1,1, x, -2, 2.5, ")).toEqual([7, 3, 1]);
    expect(reminderDays("")).toEqual([]);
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
    const withCoupon = screen.getByLabelText("Checkout summary");
    expect(rowOf(withCoupon, "Additional coupon discount")).toHaveTextContent("SAVE10− ₹389.22");
    expect(within(withCoupon).getByLabelText("Total savings")).toHaveTextContent("₹2,485.02"); // plan ₹2,095.80 + coupon ₹389.22
    expect(within(withCoupon).getByLabelText("Final payable amount")).toHaveTextContent("₹4,133.52");
  });
});

describe("offers to pick at checkout", () => {
  const offerCoupon = (o: Partial<CheckoutCouponDto> = {}): CheckoutCouponDto => ({
    code: "SAVE10", description: null, discountType: "PERCENT", discountValue: 10, maxDiscountPaise: null, minOrderPaise: null, firstPurchaseOnly: false, endsAt: null,
    planNames: [], usesLeftForYou: null, stacksWithOffer: false, eligible: true, reason: null, couponDiscountPaise: 38_922, savingsPaise: 45_928, totalPaise: 413_352, note: null, best: false, ...o,
  });
  const openYear = async () => {
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Choose 1 Year" }));
    await screen.findByLabelText("Checkout summary");
    return screen.queryByRole("region", { name: "Offers for you" });
  };
  const row = (list: HTMLElement, code: string) => within(list).getByRole("listitem", { name: `Coupon ${code}` });

  it("starts as one line - how many coupons and the best saving - and opens to each coupon's discount, conditions and saving", async () => {
    checkoutOffers = {
      planId: "plan_year_1",
      baseline: quote(),
      autoOffer: null,
      coupons: [
        offerCoupon({ best: true, description: "Welcome offer", maxDiscountPaise: 50_000, minOrderPaise: 100_000, firstPurchaseOnly: true, usesLeftForYou: 1, planNames: ["1 Year"], endsAt: "2026-12-31T12:00:00.000Z" }),
        offerCoupon({ code: "FLAT100", discountType: "FLAT", discountValue: 10_000, couponDiscountPaise: 10_000, savingsPaise: 11_800, totalPaise: 447_480, usesLeftForYou: 36 }),
        offerCoupon({ code: "MONTHLY", eligible: false, reason: "This coupon doesn't apply to the selected plan", planNames: ["1 Month"], savingsPaise: 0, couponDiscountPaise: 0, totalPaise: 459_280 }),
      ],
    };
    const list = (await openYear())!;
    expect(offersAskedFor).toHaveBeenLastCalledWith({ planId: "plan_year_1" });
    const trigger = within(list).getByRole("button", { name: /Coupons & offers/ });
    expect(trigger).toHaveTextContent("2 coupons available · save up to ₹459.28");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(within(list).queryByRole("listitem")).toBeNull();

    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const save10 = row(list, "SAVE10");
    expect(save10).toHaveTextContent("10%off"); // the ticket stub
    expect(save10).toHaveTextContent("Best value");
    expect(save10).toHaveTextContent("Welcome offer");
    expect(save10).toHaveTextContent("Save ₹459.28");
    expect(save10).toHaveTextContent("You pay ₹4,133.52");
    // One line of conditions; the plan it's already on isn't repeated, and a last use is called out.
    expect(save10).toHaveTextContent("Up to ₹500 · Min. order ₹1,000 · First purchase only · Last use for you · Valid till 31 Dec 2026");
    expect(save10).not.toHaveTextContent("Only on 1 Year");
    const flat = row(list, "FLAT100");
    expect(flat).toHaveTextContent("₹100off");
    expect(flat).not.toHaveTextContent("uses left"); // plenty left: not worth a mention

    const monthly = row(list, "MONTHLY");
    expect(monthly).toHaveTextContent("Only on 1 Month");
    expect(monthly).toHaveTextContent("This coupon doesn't apply to the selected plan");
    expect(within(monthly).queryByRole("button")).toBeNull();
  });

  it("Apply closes the dropdown and shows the coupon as applied in its place; Change → Remove takes it off", async () => {
    checkoutOffers = { planId: "plan_year_1", baseline: quote(), autoOffer: null, coupons: [offerCoupon({ best: true })] };
    const list = (await openYear())!;
    await userEvent.click(within(list).getByRole("button", { name: /Coupons & offers/ }));
    await userEvent.click(within(list).getByRole("button", { name: "Apply coupon SAVE10" }));

    expect(getQuote).toHaveBeenLastCalledWith({ planId: "plan_year_1", couponCode: "SAVE10" });
    expect(await screen.findByRole("button", { name: /SAVE10 applied/ })).toHaveTextContent("You save ₹459.28 (incl. GST)");
    expect(within(list).queryByRole("listitem")).toBeNull();
    expect(screen.getByRole("button", { name: "Pay ₹4,133.52" })).toBeInTheDocument();
    // The dropdown shows it - no second "applied" box, no code field.
    expect(screen.queryByText(/SAVE10 applied - you save/)).toBeNull();
    expect(screen.queryByLabelText("Coupon code")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /SAVE10 applied/ }));
    expect(row(list, "SAVE10")).toHaveTextContent("Applied");
    await userEvent.click(within(list).getByRole("button", { name: "Remove coupon SAVE10" }));
    expect(getQuote).toHaveBeenLastCalledWith({ planId: "plan_year_1", couponCode: null });
    expect(await screen.findByLabelText("Coupon code")).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: /Coupons & offers/ })).toBeInTheDocument();
  });

  it("switching to another coupon applies the new one; Escape closes the dropdown", async () => {
    checkoutOffers = { planId: "plan_year_1", baseline: quote(), autoOffer: null, coupons: [offerCoupon(), offerCoupon({ code: "OTHER" })] };
    const list = (await openYear())!;
    await userEvent.click(within(list).getByRole("button", { name: /Coupons & offers/ }));
    await userEvent.click(within(list).getByRole("button", { name: "Apply coupon SAVE10" }));
    await userEvent.click(await screen.findByRole("button", { name: /SAVE10 applied/ }));
    await userEvent.click(within(list).getByRole("button", { name: "Apply coupon OTHER" }));
    expect(getQuote).toHaveBeenLastCalledWith({ planId: "plan_year_1", couponCode: "OTHER" });
    expect(await screen.findByRole("button", { name: /OTHER applied/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /OTHER applied/ }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await userEvent.keyboard("{Escape}");
    expect(within(list).queryByRole("listitem")).toBeNull();
  });

  it("shows the automatic offer as already applied, and says whether each coupon adds to it or replaces it", async () => {
    checkoutOffers = {
      planId: "plan_year_1",
      baseline: quote(),
      autoOffer: { id: "o1", name: "Diwali", description: "Festive price", discountPaise: 58_383, endsAt: "2026-12-10T12:00:00.000Z" },
      coupons: [
        offerCoupon({ code: "PLUS5", stacksWithOffer: true }),
        offerCoupon({ code: "SMALL", savingsPaise: 0, note: 'The "Diwali" offer saves more than coupon SMALL, so the offer applies instead (they don\'t combine).' }),
      ],
    };
    const list = (await openYear())!;
    const auto = within(list).getByRole("note");
    expect(auto).toHaveTextContent("Diwali applied automatically");
    expect(auto).toHaveTextContent("Festive price · Ends 10 Dec 2026");
    expect(auto).toHaveTextContent("Save ₹583.83");
    await userEvent.click(within(list).getByRole("button", { name: /Coupons & offers/ }));
    expect(row(list, "PLUS5")).toHaveTextContent("Adds to the Diwali offer");
    const small = row(list, "SMALL");
    expect(small).toHaveTextContent("Replaces the Diwali offer");
    expect(small).toHaveTextContent("No extra saving on this plan");
    expect(small).toHaveTextContent(/Diwali.*saves more/);
  });

  it("when no coupon fits this plan the line says so", async () => {
    checkoutOffers = { planId: "plan_year_1", baseline: quote(), autoOffer: null, coupons: [offerCoupon({ code: "MONTHLY", eligible: false, reason: "This coupon doesn't apply to the selected plan", savingsPaise: 0 })] };
    const list = (await openYear())!;
    expect(within(list).getByRole("button", { name: /Coupons & offers/ })).toHaveTextContent("None apply to this plan");
  });

  it("with nothing to offer there's no dropdown - typing a code still works", async () => {
    checkoutOffers = { planId: "plan_year_1", baseline: quote(), autoOffer: null, coupons: [] };
    expect(await openYear()).toBeNull();
    expect(screen.getByLabelText("Coupon code")).toBeInTheDocument();
  });
});

/** The summary row whose label starts with `label` (label and amount share one flex row). */
const rowOf = (summary: HTMLElement, label: string) =>
  within(summary).getByText((_, el) => el?.tagName === "SPAN" && el.parentElement?.tagName === "DIV" && Boolean(el.textContent?.startsWith(label))).closest("div")!;

describe("checkout order summary", () => {
  it("shows original price, plan discount, coupon, GST, total savings and the final payable amount", () => {
    render(<OrderSummaryLines quote={quote()} />);
    const summary = screen.getByLabelText("Checkout summary");
    expect(rowOf(summary, "Original price")).toHaveTextContent("₹5,988");
    expect(rowOf(summary, "Plan discount")).toHaveTextContent("35% off− ₹2,095.80");
    expect(rowOf(summary, "Additional coupon discount")).toHaveTextContent("Not applied");
    expect(rowOf(summary, "Price after discounts")).toHaveTextContent("₹3,892.20");
    expect(rowOf(summary, "GST (18%)")).toHaveTextContent("+ ₹700.60");
    expect(within(summary).getByLabelText("Total savings")).toHaveTextContent("Total savings35% off the original price₹2,095.80");
    expect(within(summary).getByLabelText("Final payable amount")).toHaveTextContent("Final payable amountIncluding GST · one-time payment₹4,592.80");
    const order = ["Original price", "Plan discount", "Additional coupon discount", "Price after discounts", "GST (18%)", "Total savings", "Final payable amount"];
    const positions = order.map((text) => summary.textContent!.indexOf(text));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("lists an offer and a coupon separately and adds both into the savings", () => {
    render(
      <OrderSummaryLines
        quote={quote({ offer: { id: "o", name: "Diwali", discountPaise: 38_922 }, coupon: { id: "c", code: "EXTRA5", discountPaise: 17_515 }, discountPaise: 266_017, taxablePaise: 332_783, taxPaise: 59_901, totalPaise: 392_684 })}
      />,
    );
    const summary = screen.getByLabelText("Checkout summary");
    expect(rowOf(summary, "Offer · Diwali")).toHaveTextContent("− ₹389.22");
    expect(rowOf(summary, "Additional coupon discount")).toHaveTextContent("EXTRA5− ₹175.15");
    expect(within(summary).getByLabelText("Total savings")).toHaveTextContent("44% off the original price₹2,660.17");
    expect(within(summary).getByLabelText("Final payable amount")).toHaveTextContent("₹3,926.84");
  });

  it("a plan with no discount says so and saves nothing", () => {
    render(<OrderSummaryLines quote={quote({ basePaise: 49_900, planDiscountPaise: 0, subtotalPaise: 49_900, discountPaise: 0, taxablePaise: 49_900, taxPaise: 8_982, totalPaise: 58_882 })} />);
    const summary = screen.getByLabelText("Checkout summary");
    expect(rowOf(summary, "Plan discount")).toHaveTextContent("None");
    expect(within(summary).getByLabelText("Total savings")).toHaveTextContent("Total savings₹0");
    expect(within(summary).getByLabelText("Final payable amount")).toHaveTextContent("₹588.82");
  });
});

describe("pricing page: the plan you're on now", () => {
  const DAY = 86_400_000;
  const period = (o: Partial<NonNullable<SubscriptionStatusDto["current"]>> = {}): NonNullable<SubscriptionStatusDto["current"]> => ({
    id: "p1", planId: "plan_month_1", planName: "1 Month", planCode: "MONTH_1", status: "ACTIVE", source: "PURCHASE",
    startAt: new Date(Date.now() - 7 * DAY).toISOString(), endAt: new Date(Date.now() + 23 * DAY - 3_600_000).toISOString(),
    renewalReminders: true, cancelledAt: null, amountPaise: 58_882, ...o,
  });
  const onPlan = (current = period(), o: Partial<SubscriptionStatusDto> = {}, access: Partial<SubscriptionStatusDto["access"]> = {}): SubscriptionStatusDto => ({
    ...status({ endsAt: current.endAt, daysLeft: 23, ...access }), current, ...o,
  });
  const summary = (name: string) => screen.getByRole("region", { name: `${name} (your current plan)` });

  it("a summary at the top shows the plan, its activation and expiry dates and the days left, with one-click renew", async () => {
    const current = period();
    mine = onPlan(current);
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const top = summary("1 Month plan");
    expect(top).toHaveAttribute("aria-current", "true");
    expect(within(top).getByText("Active")).toBeInTheDocument();
    expect(within(top).getByText(istDate(current.startAt))).toBeInTheDocument();
    expect(within(top).getByText(istDate(current.endAt))).toBeInTheDocument();
    expect(within(top).getByLabelText("23 days left")).toBeInTheDocument();
    expect(within(top).getByRole("progressbar", { name: "Plan validity used" })).toHaveAttribute("aria-valuenow", "23");

    await userEvent.click(within(top).getByRole("button", { name: "Renew 1 Month" }));
    const month = screen.getByRole("article", { name: "1 Month plan (your current plan)" });
    expect(within(month).getByText("Selected for renewal")).toBeInTheDocument();
    expect(screen.getByText("Renewing your current plan")).toBeInTheDocument();
  });

  it("the current plan's card is labelled with its dates and kept apart from the plan selected to buy", async () => {
    const current = period();
    mine = onPlan(current);
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const month = screen.getByRole("article", { name: "1 Month plan (your current plan)" });
    expect(month).toHaveAttribute("aria-current", "true");
    expect(within(month).getByText("Current plan")).toBeInTheDocument();
    const details = within(month).getByLabelText("Your current plan");
    expect(within(details).getByText(istDate(current.startAt))).toBeInTheDocument();
    expect(within(details).getByText(istDate(current.endAt))).toBeInTheDocument();
    expect(within(details).getByText("23 days left")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Legend" })).toHaveTextContent(/Your plan now.*Selected to buy/);
    expect(screen.getByRole("heading", { name: "Renew or change your plan" })).toBeInTheDocument();

    // The featured yearly plan is preselected for purchase - selected, but not labelled current.
    const year = screen.getByRole("article", { name: "1 Year plan" });
    expect(year).not.toHaveAttribute("aria-current");
    expect(within(year).queryByText("Current plan")).toBeNull();
    expect(within(year).getByRole("button", { name: "Choose 1 Year" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Your next plan, after 1 Month")).toBeInTheDocument();

    await userEvent.click(within(month).getByRole("button", { name: "Renew 1 Month" }));
    expect(within(month).getByRole("button", { name: "Renew 1 Month" })).toHaveAttribute("aria-pressed", "true");
    expect(within(month).getByText("Current plan")).toBeInTheDocument();
  });

  it("a renewal already booked is shown (and no renew button), a cancellation is flagged", () => {
    const current = period();
    const booked = { ...period({ id: "p2" }), startAt: current.endAt, endAt: new Date(Date.parse(current.endAt) + 30 * DAY).toISOString() };
    mine = onPlan(current, { upcoming: [booked] });
    const { unmount } = render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const top = summary("1 Month plan");
    expect(top).toHaveTextContent(`Renewal already booked: ${istDate(booked.startAt)} → ${istDate(booked.endAt)}`);
    expect(within(top).queryByRole("button", { name: "Renew 1 Month" })).toBeNull();
    unmount();
    mine = onPlan(period(), {}, { cancelAtPeriodEnd: true });
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(within(summary("1 Month plan")).getByText("Cancelled")).toBeInTheDocument();
    expect(summary("1 Month plan")).toHaveTextContent("access continues until it expires");
  });

  it("the last week is flagged 'Ends soon'; one day reads '1 day left', the last hours 'Ends today'", () => {
    mine = onPlan(period({ endAt: new Date(Date.now() + DAY - 60_000).toISOString() }));
    const { unmount } = render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(within(summary("1 Month plan")).getByText("Ends soon")).toBeInTheDocument();
    expect(within(summary("1 Month plan")).getByLabelText("1 day left")).toBeInTheDocument();
    unmount();
    mine = onPlan(period({ endAt: new Date(Date.now() - 1).toISOString() }));
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(within(summary("1 Month plan")).getAllByText("Ends today").length).toBeGreaterThan(0);
  });

  it("on the free trial, the summary shows the trial; no paid card is labelled and the trial banner is not repeated", () => {
    const current = period({ planId: "plan_trial", planName: "Free Trial", planCode: "TRIAL", status: "TRIAL", source: "TRIAL" });
    mine = onPlan(current, {}, { status: "TRIAL" });
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const top = summary("Free trial");
    expect(within(top).getAllByText("Free trial").length).toBeGreaterThan(0);
    expect(within(top).getByText(istDate(current.endAt))).toBeInTheDocument();
    expect(within(top).getByLabelText("23 days left")).toBeInTheDocument();
    expect(screen.queryByText("Current plan", { selector: "article *" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Free trial" })).toBeNull();
    expect(screen.getByText("You're getting")).toBeInTheDocument();
  });

  it("buying during the trial shows the trial days carried over and the new end date before paying", async () => {
    const endAt = new Date(Date.now() + 7 * DAY - 60_000).toISOString(); // a little under 7 days left
    mine = onPlan(period({ planId: "plan_trial", planName: "Free Trial", planCode: "TRIAL", status: "TRIAL", source: "TRIAL", endAt }), {}, { status: "TRIAL" });
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Choose 1 Month" }));
    const note = screen.getByLabelText("Trial days carried over");
    expect(note).toHaveTextContent("+ 6 days 23 hours from your free trial.");
    expect(note).toHaveTextContent(`valid until ${istDate(new Date(Date.parse(endAt) + 30 * DAY).toISOString())}`);
    expect(screen.getByText(/remaining trial days added on top/)).toBeInTheDocument();
  });

  it("no carry-over note for a paid renewal", async () => {
    mine = onPlan(period());
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(screen.queryByLabelText("Trial days carried over")).toBeNull();
  });

  it("a current plan that's no longer offered is still shown in the summary, with a link to manage it", () => {
    mine = onPlan(period({ planId: "plan_legacy", planName: "Founders 6 Months" }));
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    const top = summary("Founders 6 Months plan");
    expect(within(top).getByLabelText("23 days left")).toBeInTheDocument();
    expect(within(top).getByRole("link", { name: "Manage subscription" })).toHaveAttribute("href", "/subscription");
    expect(screen.queryByRole("article", { name: /your current plan/ })).toBeNull();
  });

  it("no current plan (none, or expired): nothing is labelled current", () => {
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(screen.queryByText("Current plan")).toBeNull();
    expect(screen.queryByRole("region", { name: /your current plan/ })).toBeNull();
    mine = { ...status({ active: false, status: "EXPIRED", planName: null, endsAt: null, daysLeft: 0 }), current: null, history: [period({ status: "EXPIRED" })] };
    render(<MemoryRouter><PricingPage /></MemoryRouter>);
    expect(screen.queryByText("Current plan")).toBeNull();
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

describe("subscription history on My subscription", () => {
  it("lists past plans with payment status, dates and a working invoice download", async () => {
    const day = 86_400_000;
    const at = (d: number) => new Date(Date.now() + d * day).toISOString();
    mine = {
      ...status(),
      history: [
        { id: "sub_1", planId: "plan_month_1", planName: "1 Month", planCode: "MONTH_1", status: "ACTIVE", source: "PURCHASE", startAt: at(-5), endAt: at(25), renewalReminders: true, cancelledAt: null, amountPaise: 58_882 },
        { id: "sub_t", planId: "plan_trial", planName: "Free Trial", planCode: "TRIAL", status: "EXPIRED", source: "TRIAL", startAt: at(-12), endAt: at(-5), renewalReminders: true, cancelledAt: null, amountPaise: 0 },
      ],
    };
    myPayments = [
      { id: "pay_1", planName: "1 Month", status: "PAID", amountPaise: 58_882, currency: "INR", createdAt: at(-5), paidAt: at(-5), receiptNumber: "TB-1", failureReason: null, couponCode: null, period: { id: "sub_1", status: "ACTIVE", startAt: at(-5), endAt: at(25), cancelledAt: null } },
    ];
    const receiptDto = { receiptNumber: "TB-1" };
    loadReceipt.mockReturnValue({ unwrap: () => Promise.resolve(receiptDto) });
    render(<MemoryRouter><MySubscriptionPage /></MemoryRouter>);

    const history = screen.getByRole("region", { name: "Subscription history" });
    const rows = within(history).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("1 Month");
    expect(rows[0]).toHaveTextContent(istDate(at(-5)));
    expect(rows[0]).toHaveTextContent(istDate(at(25)));
    expect(within(rows[0]).getByText("Paid")).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("Free Trial");
    expect(within(rows[1]).getByText("Expired")).toBeInTheDocument();

    await userEvent.click(within(history).getByRole("button", { name: "Download invoice TB-1" }));
    expect(loadReceipt).toHaveBeenCalledWith({ paymentId: "pay_1" });
    expect(downloadReceiptPdf).toHaveBeenCalledWith(receiptDto);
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

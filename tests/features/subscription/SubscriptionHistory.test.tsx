import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PaymentDto, PeriodDto } from "../../../src/api/subscriptionTypes";
import {
  buildHistoryRows,
  HISTORY_PREVIEW_ROWS,
  SubscriptionHistory,
  validityOf,
} from "../../../src/features/subscription/SubscriptionHistory";

const NOW = Date.parse("2026-12-08T06:00:00.000Z");
const DAY = 86_400_000;
const iso = (offsetDays: number) => new Date(NOW + offsetDays * DAY).toISOString();

const payment = (o: Partial<PaymentDto> = {}): PaymentDto => ({
  id: "pay_1",
  planName: "1 Month",
  status: "PAID",
  amountPaise: 58_882,
  currency: "INR",
  createdAt: iso(-10),
  paidAt: iso(-10),
  receiptNumber: "TB-20261128-0001",
  failureReason: null,
  couponCode: null,
  period: { id: "sub_1", status: "ACTIVE", startAt: iso(-10), endAt: iso(20), cancelledAt: null },
  ...o,
});
const trial: PeriodDto = {
  id: "sub_trial", planId: "plan_trial", planName: "Free Trial", planCode: "TRIAL", status: "EXPIRED", source: "TRIAL",
  startAt: iso(-17), endAt: iso(-10), renewalReminders: true, cancelledAt: null, amountPaise: 0,
};
const purchasedPeriod: PeriodDto = { ...trial, id: "sub_1", planName: "1 Month", planCode: "MONTH_1", status: "ACTIVE", source: "PURCHASE", startAt: iso(-10), endAt: iso(20) };

describe("buildHistoryRows", () => {
  it("lists payments plus the trial and admin grants, newest first, without repeating purchased periods", () => {
    const grant: PeriodDto = { ...trial, id: "sub_grant", planName: "1 Year", source: "ADMIN_GRANT", status: "ACTIVE", startAt: iso(-1), endAt: iso(30) };
    const pending: PeriodDto = { ...trial, id: "sub_pending", source: "ADMIN_GRANT", status: "PENDING_PAYMENT", startAt: iso(0) };
    const failed = payment({ id: "pay_2", status: "FAILED", paidAt: null, createdAt: iso(-3), receiptNumber: null, failureReason: "Card declined", period: null });
    const rows = buildHistoryRows([payment(), failed], [trial, purchasedPeriod, grant, pending]);
    expect(rows.map((r) => r.key)).toEqual(["sub_grant", "pay_2", "pay_1", "sub_trial"]);
    expect(rows.find((r) => r.key === "sub_trial")).toMatchObject({ source: "TRIAL", payment: null, amountPaise: null });
  });
});

describe("validityOf", () => {
  const dates = (o: Partial<PeriodDto> = {}) => ({ status: "ACTIVE" as const, startAt: iso(-10), endAt: iso(20), cancelledAt: null, ...o });
  it("says whether a plan is running, queued, over or cancelled", () => {
    expect(validityOf(dates(), NOW)).toEqual({ label: "Active", tone: "green", note: "20 days left" });
    expect(validityOf(dates({ startAt: iso(20), endAt: iso(50) }), NOW)).toEqual({ label: "Upcoming", tone: "blue", note: "Starts in 20 days" });
    expect(validityOf(dates({ endAt: iso(-1) }), NOW)).toMatchObject({ label: "Expired" }); // ended, even before the server marks it
    expect(validityOf(dates({ status: "EXPIRED" }), NOW)).toMatchObject({ label: "Expired" });
    expect(validityOf(dates({ status: "CANCELLED", cancelledAt: iso(-2) }), NOW)).toEqual({ label: "Cancelled", tone: "red", note: "Stopped 6 Dec 2026" });
  });
});

describe("SubscriptionHistory", () => {
  const renderIt = (payments: PaymentDto[], periods: PeriodDto[] = [], props: Partial<Parameters<typeof SubscriptionHistory>[0]> = {}) => {
    const onDownload = vi.fn(() => Promise.resolve());
    const onRetry = vi.fn();
    render(<SubscriptionHistory payments={payments} periods={periods} onDownload={onDownload} onRetry={onRetry} now={NOW} {...props} />);
    return { onDownload, onRetry };
  };
  const rowFor = (text: string) => screen.getAllByRole("row").find((row) => within(row).queryByText(text))!;

  it("shows plan, payment status, activation and expiry dates and validity for each entry", () => {
    const failed = payment({ id: "pay_2", status: "FAILED", paidAt: null, createdAt: iso(-3), receiptNumber: null, failureReason: "Card declined", period: null, planName: "1 Year", amountPaise: 459_280 });
    renderIt([payment({ couponCode: "WELCOME10" }), failed], [trial, purchasedPeriod]);

    expect(screen.getByRole("heading", { name: "Subscription history" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Plan", "Payment", "Activated", "Expires", "Validity", "Invoice"]);

    const paid = rowFor("1 Month");
    expect(paid).toHaveTextContent("Purchase · Coupon WELCOME10");
    expect(paid).toHaveTextContent("₹588.82");
    expect(within(paid).getByText("Paid")).toBeInTheDocument();
    expect(paid).toHaveTextContent("28 Nov 2026"); // activated
    expect(paid).toHaveTextContent("28 Dec 2026"); // expires
    expect(within(paid).getByText("Active")).toBeInTheDocument();
    expect(paid).toHaveTextContent("20 days left");

    const failedRow = rowFor("1 Year");
    expect(within(failedRow).getByText("Failed")).toBeInTheDocument();
    expect(failedRow).toHaveTextContent("Card declined");
    expect(failedRow).toHaveTextContent("Not activated");
    expect(within(failedRow).queryByRole("button", { name: /Download invoice/ })).toBeNull();

    const trialRow = rowFor("Free Trial");
    expect(within(trialRow).getByText("Free")).toBeInTheDocument();
    expect(within(trialRow).getByText("Expired")).toBeInTheDocument();
    expect(trialRow).toHaveTextContent("21 Nov 2026");

    const summary = screen.getByLabelText("Purchase summary");
    expect(summary).toHaveTextContent("Purchases1");
    expect(summary).toHaveTextContent("Total paid₹588.82");
  });

  it("downloads a paid entry's invoice and offers a retry for an unpaid one", async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => (finish = resolve));
    const failed = payment({ id: "pay_2", status: "CREATED", paidAt: null, receiptNumber: null, period: null, planName: "1 Year" });
    const { onDownload, onRetry } = renderIt([payment(), failed], [], { onDownload: vi.fn(() => pending) });

    await user.click(screen.getByRole("button", { name: "Download invoice TB-20261128-0001" }));
    expect(screen.getByText("Preparing…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download invoice TB-20261128-0001" })).toBeDisabled();
    finish();
    expect(await screen.findByText("Invoice")).toBeInTheDocument();
    expect(onDownload).not.toHaveBeenCalled(); // the prop override was used

    await user.click(within(rowFor("1 Year")).getByRole("button", { name: /Retry payment/ }));
    expect(onRetry).toHaveBeenCalledWith("pay_2");
  });

  it("calls onDownload with the payment id", async () => {
    const { onDownload } = renderIt([payment()]);
    await userEvent.click(screen.getByRole("button", { name: /Download invoice/ }));
    expect(onDownload).toHaveBeenCalledWith("pay_1");
  });

  it("shows the first rows and the rest on request", async () => {
    const many = Array.from({ length: HISTORY_PREVIEW_ROWS + 3 }, (_, i) => payment({ id: `pay_${i}`, receiptNumber: `TB-${i}`, paidAt: iso(-i), createdAt: iso(-i) }));
    renderIt(many);
    expect(screen.getAllByRole("row")).toHaveLength(HISTORY_PREVIEW_ROWS + 1);
    await userEvent.click(screen.getByRole("button", { name: `Show all ${many.length}` }));
    expect(screen.getAllByRole("row")).toHaveLength(many.length + 1);
  });

  it("an empty history says so", () => {
    renderIt([], []);
    expect(screen.getByText("No subscriptions yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

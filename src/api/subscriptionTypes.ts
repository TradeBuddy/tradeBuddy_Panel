/** Subscription API shapes - mirror the backend's subscription DTOs. Money is integer paise; dates are UTC ISO. */

export type FeatureKey = "RADAR" | "OPPORTUNITY_ANALYSIS" | "OPTION_CHAIN" | "TRADE_TRACKING";
export const FEATURE_KEYS: FeatureKey[] = ["RADAR", "OPPORTUNITY_ANALYSIS", "OPTION_CHAIN", "TRADE_TRACKING"];
export const FEATURE_NAMES: Record<FeatureKey, string> = {
  RADAR: "Opportunity Radar",
  OPPORTUNITY_ANALYSIS: "Strategy analysis",
  OPTION_CHAIN: "Option chain analytics",
  TRADE_TRACKING: "Track new trades",
};

export interface PublicPlanDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isTrial: boolean;
  durationDays: number;
  basePaise: number;
  planDiscountPaise: number;
  subtotalPaise: number;
  discountPercent: number;
  features: string[];
  highlight: string | null;
}

export interface PlansDto {
  plans: PublicPlanDto[];
  offers: Array<{ id: string; name: string; description: string | null; planIds: string[]; endsAt: string }>;
  tax: { bps: number; label: string };
  trialAvailable: boolean;
}

export interface QuoteDto {
  planId: string;
  basePaise: number;
  planDiscountPaise: number;
  subtotalPaise: number;
  offer: { id: string; name: string; discountPaise: number } | null;
  coupon: { id: string; code: string; discountPaise: number } | null;
  discountPaise: number;
  taxablePaise: number;
  taxBps: number;
  taxLabel: string;
  taxPaise: number;
  totalPaise: number;
  notes: string[];
}

/** A coupon a buyer can pick at checkout, priced for them on one plan. */
export interface CheckoutCouponDto {
  code: string;
  description: string | null;
  discountType: "PERCENT" | "FLAT";
  /** PERCENT: 1-100. FLAT: paise. */
  discountValue: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number | null;
  firstPurchaseOnly: boolean;
  endsAt: string | null;
  /** Empty = every plan. */
  planNames: string[];
  usesLeftForYou: number | null;
  stacksWithOffer: boolean;
  eligible: boolean;
  reason: string | null;
  couponDiscountPaise: number;
  /** How much less the buyer pays with it (tax included). */
  savingsPaise: number;
  totalPaise: number;
  note: string | null;
  best: boolean;
}

export interface CheckoutOffersDto {
  planId: string;
  /** The price without a coupon (the automatic offer already in it). */
  baseline: QuoteDto;
  autoOffer: { id: string; name: string; description: string | null; discountPaise: number; endsAt: string } | null;
  coupons: CheckoutCouponDto[];
}

export interface PeriodDto {
  id: string;
  planId: string;
  planName: string;
  planCode: string;
  status: "TRIAL" | "ACTIVE" | "EXPIRED" | "CANCELLED" | "PENDING_PAYMENT";
  source: "TRIAL" | "PURCHASE" | "ADMIN_GRANT";
  startAt: string;
  endAt: string;
  renewalReminders: boolean;
  cancelledAt: string | null;
  amountPaise: number;
}

export interface AccessDto {
  active: boolean;
  status: "TRIAL" | "ACTIVE" | "EXPIRED" | "NONE";
  planName: string | null;
  planCode: string | null;
  features: string[];
  endsAt: string | null;
  daysLeft: number;
  cancelAtPeriodEnd: boolean;
  /** With status EXPIRED: whether the free trial or a plan ran out, and when. Absent from older servers. */
  endedFrom?: "TRIAL" | "PLAN" | null;
  endedAt?: string | null;
}

export interface SubscriptionStatusDto {
  enforced: boolean;
  access: AccessDto;
  current: PeriodDto | null;
  upcoming: PeriodDto[];
  history: PeriodDto[];
  trialAvailable: boolean;
  trialDays: number;
}

export interface CheckoutDto {
  activated: boolean;
  paymentId: string;
  quote: QuoteDto;
  planName: string;
  order: { id: string; amountPaise: number; currency: string; keyId: string } | null;
  status?: SubscriptionStatusDto;
}

export interface PaymentDto {
  id: string;
  planName: string;
  status: "CREATED" | "PAID" | "FAILED";
  amountPaise: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  receiptNumber: string | null;
  failureReason: string | null;
  couponCode: string | null;
  /** The plan period a paid payment bought; null until paid (and from servers older than this field). */
  period?: { id: string; status: PeriodDto["status"]; startAt: string; endAt: string; cancelledAt: string | null } | null;
}

export interface ReceiptDto {
  receiptNumber: string;
  paidAt: string;
  business: { name: string; gstin: string | null };
  customer: { name: string | null; email: string };
  planName: string;
  periodStart: string | null;
  periodEnd: string | null;
  quote: QuoteDto;
  provider: string;
  providerPaymentId: string | null;
  providerOrderId: string | null;
}

export interface SubscriptionNoticeDto {
  id: string;
  kind: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

// --- admin -----------------------------------------------------------------------------------------------------------

export interface AdminPlanDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isTrial: boolean;
  durationDays: number;
  pricePaise: number;
  discountPercent: number;
  features: string[];
  displayOrder: number;
  isActive: boolean;
  highlight: string | null;
}

export interface CouponDto {
  id: string;
  code: string;
  description: string | null;
  discountType: "PERCENT" | "FLAT";
  discountValue: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number | null;
  planIds: string[];
  startsAt: string | null;
  endsAt: string | null;
  totalUsageLimit: number | null;
  perUserLimit: number | null;
  firstPurchaseOnly: boolean;
  stackable: boolean;
  /** Listed to buyers at checkout; off = only people given the code can use it. */
  showInCheckout: boolean;
  isActive: boolean;
  usedCount: number;
}

export interface OfferDto {
  id: string;
  name: string;
  description: string | null;
  discountType: "PERCENT" | "FLAT";
  discountValue: number;
  maxDiscountPaise: number | null;
  planIds: string[];
  startsAt: string;
  endsAt: string;
  firstPurchaseOnly: boolean;
  stackableWithCoupons: boolean;
  isActive: boolean;
}

export interface SubscriptionSettingsDto {
  trialDays: number;
  taxBps: number;
  taxLabel: string;
  allowStacking: boolean;
  /** Days before the trial's expiry date to remind on (0 = on the expiry date). */
  trialReminderDays: number[];
  paidReminderDays: number[];
  businessName: string;
  businessGstin: string | null;
}

export interface OverviewDto {
  activeSubscribers: number;
  trialUsers: number;
  expiredSubscribers: number;
  upcomingExpirations: Array<{ userId: string; email: string; planName: string; status: string; endAt: string }>;
  revenue: { totalPaise: number; payments: number; last30DaysPaise: number; payments30d: number };
}

export interface AdminUserRowDto {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: string;
  access: AccessDto;
}

export interface AdminUserDetailDto {
  user: { id: string; email: string; name: string | null; role: string; createdAt: string };
  access: AccessDto;
  periods: Array<{ id: string; planName: string; status: string; source: string; startAt: string; endAt: string; cancelledAt: string | null; cancelReason: string | null; amountPaise: number }>;
  payments: Array<{ id: string; planName: string; status: string; amountPaise: number; createdAt: string; paidAt: string | null; receiptNumber: string | null; failureReason: string | null; providerPaymentId: string | null }>;
  audit: Array<{ id: string; action: string; actorId: string | null; details: unknown; createdAt: string }>;
}

export interface AdminPaymentRowDto {
  id: string;
  user: { id: string; email: string; name: string | null };
  planName: string;
  status: string;
  amountPaise: number;
  provider: string;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  receiptNumber: string | null;
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
}

/** ₹4,592.80 - integer paise in, Indian grouping out (never float arithmetic on money). */
export function inrFromPaise(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${sign}₹${rupees.toLocaleString("en-IN")}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}

/** 27 Nov 2026 - India time. */
export const istDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "—");
export const istDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

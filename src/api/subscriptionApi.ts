import { baseApi } from "./baseApi";
import type {
  AdminPaymentRowDto,
  AdminPlanDto,
  AdminUserDetailDto,
  AdminUserRowDto,
  CheckoutDto,
  CheckoutOffersDto,
  CouponDto,
  OfferDto,
  OverviewDto,
  PaymentDto,
  PlansDto,
  QuoteDto,
  ReceiptDto,
  SubscriptionNoticeDto,
  SubscriptionSettingsDto,
  SubscriptionStatusDto,
} from "./subscriptionTypes";

/**
 * Subscriptions: plans, the viewer's own subscription and billing, and the admin pages. Anything that changes access
 * invalidates "Subscription" (and the premium data that depends on it re-fetches on its own).
 */
export const subscriptionApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPlans: builder.query<PlansDto, void>({ query: () => "/subscriptions/plans", providesTags: ["Subscription"] }),
    getMySubscription: builder.query<SubscriptionStatusDto, void>({ query: () => "/subscriptions/me", providesTags: ["Subscription"] }),
    startTrial: builder.mutation<SubscriptionStatusDto, void>({
      query: () => ({ url: "/subscriptions/trial", method: "POST" }),
      invalidatesTags: ["Subscription", "Opportunities", "Onboarding"],
    }),
    getQuote: builder.mutation<QuoteDto, { planId: string; couponCode?: string | null }>({
      query: (body) => ({ url: "/subscriptions/quote", method: "POST", body }),
    }),
    // Re-fetched after a purchase ("Subscription"): a coupon this buyer has used up drops off the list.
    getCheckoutOffers: builder.query<CheckoutOffersDto, { planId: string }>({
      query: ({ planId }) => ({ url: "/subscriptions/offers", params: { planId } }),
      providesTags: ["Subscription"],
    }),
    startCheckout: builder.mutation<CheckoutDto, { planId: string; couponCode?: string | null }>({
      query: (body) => ({ url: "/subscriptions/checkout", method: "POST", body }),
      invalidatesTags: ["Subscription", "Onboarding"],
    }),
    verifyCheckout: builder.mutation<SubscriptionStatusDto, { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }>({
      query: (body) => ({ url: "/subscriptions/checkout/verify", method: "POST", body }),
      invalidatesTags: ["Subscription", "Opportunities", "Onboarding"],
    }),
    retryCheckout: builder.mutation<CheckoutDto, string>({
      query: (paymentId) => ({ url: `/subscriptions/checkout/${paymentId}/retry`, method: "POST" }),
      invalidatesTags: ["Subscription"],
    }),
    reportPaymentFailure: builder.mutation<null, { paymentId: string; reason: string }>({
      query: ({ paymentId, reason }) => ({ url: `/subscriptions/checkout/${paymentId}/failed`, method: "POST", body: { reason } }),
      invalidatesTags: ["Subscription"],
    }),
    cancelSubscription: builder.mutation<SubscriptionStatusDto, { mode: "END_OF_PERIOD" | "IMMEDIATE"; reason?: string | null }>({
      query: (body) => ({ url: "/subscriptions/cancel", method: "POST", body }),
      invalidatesTags: ["Subscription"],
    }),
    getMyPayments: builder.query<PaymentDto[], void>({ query: () => "/subscriptions/payments", providesTags: ["Subscription"] }),
    getReceipt: builder.query<ReceiptDto, { paymentId: string; admin?: boolean }>({
      query: ({ paymentId, admin }) => (admin ? `/admin/subscriptions/payments/${paymentId}/receipt` : `/subscriptions/payments/${paymentId}/receipt`),
    }),
    getSubscriptionNotices: builder.query<SubscriptionNoticeDto[], void>({ query: () => "/subscriptions/notifications", providesTags: ["Subscription"] }),
    markSubscriptionNoticesRead: builder.mutation<null, void>({
      query: () => ({ url: "/subscriptions/notifications/read", method: "POST" }),
      invalidatesTags: ["Subscription"],
    }),

    // --- admin ---
    getSubscriptionOverview: builder.query<OverviewDto, void>({ query: () => "/admin/subscriptions/overview", providesTags: ["SubscriptionAdmin"] }),
    getAdminPlans: builder.query<AdminPlanDto[], void>({ query: () => "/admin/subscriptions/plans", providesTags: ["SubscriptionAdmin"] }),
    createPlan: builder.mutation<AdminPlanDto, Omit<AdminPlanDto, "id" | "isTrial">>({
      query: (body) => ({ url: "/admin/subscriptions/plans", method: "POST", body }),
      invalidatesTags: ["SubscriptionAdmin", "Subscription"],
    }),
    updatePlan: builder.mutation<AdminPlanDto, { id: string } & Partial<Omit<AdminPlanDto, "id" | "code" | "isTrial">>>({
      query: ({ id, ...body }) => ({ url: `/admin/subscriptions/plans/${id}`, method: "PUT", body }),
      invalidatesTags: ["SubscriptionAdmin", "Subscription"],
    }),
    getCoupons: builder.query<CouponDto[], void>({ query: () => "/admin/subscriptions/coupons", providesTags: ["SubscriptionAdmin"] }),
    createCoupon: builder.mutation<CouponDto, Partial<CouponDto>>({
      query: (body) => ({ url: "/admin/subscriptions/coupons", method: "POST", body }),
      invalidatesTags: ["SubscriptionAdmin"],
    }),
    updateCoupon: builder.mutation<CouponDto, { id: string } & Partial<CouponDto>>({
      query: ({ id, ...body }) => ({ url: `/admin/subscriptions/coupons/${id}`, method: "PUT", body }),
      invalidatesTags: ["SubscriptionAdmin"],
    }),
    getOffers: builder.query<OfferDto[], void>({ query: () => "/admin/subscriptions/offers", providesTags: ["SubscriptionAdmin"] }),
    createOffer: builder.mutation<OfferDto, Partial<OfferDto>>({
      query: (body) => ({ url: "/admin/subscriptions/offers", method: "POST", body }),
      invalidatesTags: ["SubscriptionAdmin", "Subscription"],
    }),
    updateOffer: builder.mutation<OfferDto, { id: string } & Partial<OfferDto>>({
      query: ({ id, ...body }) => ({ url: `/admin/subscriptions/offers/${id}`, method: "PUT", body }),
      invalidatesTags: ["SubscriptionAdmin", "Subscription"],
    }),
    getSubscriptionSettings: builder.query<SubscriptionSettingsDto, void>({ query: () => "/admin/subscriptions/settings", providesTags: ["SubscriptionAdmin"] }),
    updateSubscriptionSettings: builder.mutation<SubscriptionSettingsDto, Partial<SubscriptionSettingsDto>>({
      query: (body) => ({ url: "/admin/subscriptions/settings", method: "PUT", body }),
      invalidatesTags: ["SubscriptionAdmin", "Subscription"],
    }),
    searchSubscriptionUsers: builder.query<AdminUserRowDto[], string>({ query: (q) => `/admin/subscriptions/users?q=${encodeURIComponent(q)}`, providesTags: ["SubscriptionAdmin"] }),
    getSubscriptionUser: builder.query<AdminUserDetailDto, string>({ query: (id) => `/admin/subscriptions/users/${id}`, providesTags: ["SubscriptionAdmin"] }),
    grantAccess: builder.mutation<AdminUserDetailDto, { id: string; planId: string; days: number; reason: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/subscriptions/users/${id}/grant`, method: "POST", body }),
      invalidatesTags: ["SubscriptionAdmin"],
    }),
    extendAccess: builder.mutation<AdminUserDetailDto, { id: string; days: number; reason: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/subscriptions/users/${id}/extend`, method: "POST", body }),
      invalidatesTags: ["SubscriptionAdmin"],
    }),
    revokeAccess: builder.mutation<AdminUserDetailDto, { id: string; reason: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/subscriptions/users/${id}/revoke`, method: "POST", body }),
      invalidatesTags: ["SubscriptionAdmin"],
    }),
    getAdminPayments: builder.query<{ total: number; items: AdminPaymentRowDto[] }, { status?: string; q?: string; page: number }>({
      query: ({ status, q, page }) => ({ url: "/admin/subscriptions/payments", params: { page, pageSize: 25, ...(status ? { status } : {}), ...(q ? { q } : {}) } }),
      providesTags: ["SubscriptionAdmin"],
    }),
  }),
});

export const {
  useGetPlansQuery,
  useGetMySubscriptionQuery,
  useStartTrialMutation,
  useGetQuoteMutation,
  useGetCheckoutOffersQuery,
  useStartCheckoutMutation,
  useVerifyCheckoutMutation,
  useRetryCheckoutMutation,
  useReportPaymentFailureMutation,
  useCancelSubscriptionMutation,
  useGetMyPaymentsQuery,
  useLazyGetReceiptQuery,
  useGetSubscriptionNoticesQuery,
  useMarkSubscriptionNoticesReadMutation,
  useGetSubscriptionOverviewQuery,
  useGetAdminPlansQuery,
  useCreatePlanMutation,
  useUpdatePlanMutation,
  useGetCouponsQuery,
  useCreateCouponMutation,
  useUpdateCouponMutation,
  useGetOffersQuery,
  useCreateOfferMutation,
  useUpdateOfferMutation,
  useGetSubscriptionSettingsQuery,
  useUpdateSubscriptionSettingsMutation,
  useSearchSubscriptionUsersQuery,
  useGetSubscriptionUserQuery,
  useGrantAccessMutation,
  useExtendAccessMutation,
  useRevokeAccessMutation,
  useGetAdminPaymentsQuery,
} = subscriptionApi;

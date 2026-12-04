import { useEffect, useRef, useState } from "react";
import { getStoredUser } from "../../api/baseApi";
import { useReportPaymentFailureMutation, useRetryCheckoutMutation, useStartCheckoutMutation, useVerifyCheckoutMutation } from "../../api/subscriptionApi";
import type { CheckoutDto } from "../../api/subscriptionTypes";
import { openRazorpayCheckout } from "./razorpayCheckout";

export type CheckoutState =
  | { phase: "idle" }
  | { phase: "working"; message: string }
  | { phase: "done"; message: string }
  | { phase: "failed"; message: string; paymentId: string | null }
  | { phase: "cancelled"; message: string; paymentId: string };

const errorText = (error: unknown, fallback: string) => (error as { message?: string } | undefined)?.message ?? fallback;

/**
 * Pay for a plan (or retry an unfinished payment): the server creates the order, Razorpay takes the payment, the
 * server verifies it. Access turns on only after that verification - never on the browser's word alone.
 */
export function useCheckout() {
  const [state, setState] = useState<CheckoutState>({ phase: "idle" });
  const [startCheckout] = useStartCheckoutMutation();
  const [retryCheckout] = useRetryCheckoutMutation();
  const [verify] = useVerifyCheckoutMutation();
  const [reportFailure] = useReportPaymentFailureMutation();
  const current = useRef<string | null>(null);

  // A failed attempt inside the Razorpay window (it stays open for another try) - recorded for the history.
  useEffect(() => {
    const onFailed = (event: Event) => {
      if (current.current) void reportFailure({ paymentId: current.current, reason: String((event as CustomEvent).detail ?? "Payment failed") });
    };
    window.addEventListener("tradebuddy:payment-attempt-failed", onFailed);
    return () => window.removeEventListener("tradebuddy:payment-attempt-failed", onFailed);
  }, [reportFailure]);

  async function run(checkout: CheckoutDto): Promise<boolean> {
    if (checkout.activated) {
      setState({ phase: "done", message: `${checkout.planName} is active - nothing to pay.` });
      return true;
    }
    if (!checkout.order) throw new Error("The payment couldn't be started");
    current.current = checkout.paymentId;
    const user = getStoredUser();
    setState({ phase: "working", message: "Complete the payment in the Razorpay window…" });
    const outcome = await openRazorpayCheckout({ keyId: checkout.order.keyId, orderId: checkout.order.id, amountPaise: checkout.order.amountPaise, currency: checkout.order.currency, planName: checkout.planName, email: user?.email, name: user?.name });
    if (outcome.kind === "dismissed") {
      setState({ phase: "cancelled", message: "Payment window closed - nothing was charged. You can retry whenever you're ready.", paymentId: checkout.paymentId });
      return false;
    }
    if (outcome.kind === "failed") {
      await reportFailure({ paymentId: checkout.paymentId, reason: outcome.reason });
      setState({ phase: "failed", message: `Payment failed: ${outcome.reason}`, paymentId: checkout.paymentId });
      return false;
    }
    setState({ phase: "working", message: "Confirming your payment…" });
    try {
      await verify({ razorpayOrderId: outcome.orderId, razorpayPaymentId: outcome.paymentId, razorpaySignature: outcome.signature }).unwrap();
      setState({ phase: "done", message: `Payment received - ${checkout.planName} is active. A receipt is in My Subscription.` });
      return true;
    } catch (error) {
      setState({ phase: "failed", message: errorText(error, "We couldn't confirm the payment yet. If money was taken it will be confirmed automatically in a few minutes."), paymentId: checkout.paymentId });
      return false;
    }
  }

  return {
    state,
    reset: () => setState({ phase: "idle" }),
    async pay(planId: string, couponCode?: string | null): Promise<boolean> {
      setState({ phase: "working", message: "Preparing your order…" });
      try {
        return await run(await startCheckout({ planId, couponCode: couponCode || null }).unwrap());
      } catch (error) {
        setState({ phase: "failed", message: errorText(error, "Couldn't start the payment"), paymentId: null });
        return false;
      }
    },
    async retry(paymentId: string): Promise<boolean> {
      setState({ phase: "working", message: "Reopening your order…" });
      try {
        return await run(await retryCheckout(paymentId).unwrap());
      } catch (error) {
        setState({ phase: "failed", message: errorText(error, "Couldn't retry this payment"), paymentId });
        return false;
      }
    },
  };
}

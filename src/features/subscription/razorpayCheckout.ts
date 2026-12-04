/**
 * Razorpay Checkout, loaded on demand. The order (and its amount) always comes from our server; this only opens the
 * payment window and hands back what Razorpay returns, which the server then verifies by signature. Card details go
 * straight to Razorpay - never through TradeBuddy.
 */

const SCRIPT_URL = "https://checkout.razorpay.com/v1/checkout.js";

interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface RazorpayFailure {
  error?: { description?: string; reason?: string };
}
interface RazorpayInstance {
  open(): void;
  on(event: "payment.failed", handler: (response: RazorpayFailure) => void): void;
}
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

let loading: Promise<RazorpayConstructor> | null = null;

export function loadRazorpay(): Promise<RazorpayConstructor> {
  const existing = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (existing) return Promise.resolve(existing);
  loading ??= new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const ctor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (ctor) resolve(ctor);
      else reject(new Error("Razorpay didn't load"));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error("Couldn't reach Razorpay - check your connection and try again"));
    };
    document.body.appendChild(script);
  });
  return loading;
}

export type CheckoutOutcome =
  | { kind: "paid"; orderId: string; paymentId: string; signature: string }
  | { kind: "failed"; reason: string }
  | { kind: "dismissed" };

/** Opens the payment window; resolves once with what happened. */
export async function openRazorpayCheckout(input: {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  planName: string;
  email?: string | null;
  name?: string | null;
}): Promise<CheckoutOutcome> {
  const Razorpay = await loadRazorpay();
  return new Promise<CheckoutOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: CheckoutOutcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };
    const instance = new Razorpay({
      key: input.keyId,
      order_id: input.orderId,
      amount: input.amountPaise,
      currency: input.currency,
      name: "TradeBuddy",
      description: `${input.planName} subscription`,
      prefill: { email: input.email ?? undefined, name: input.name ?? undefined },
      theme: { color: "#2563eb" },
      handler: (response: RazorpaySuccess) => finish({ kind: "paid", orderId: response.razorpay_order_id, paymentId: response.razorpay_payment_id, signature: response.razorpay_signature }),
      modal: { ondismiss: () => finish({ kind: "dismissed" }) },
    });
    // A failed attempt leaves the window open for a retry; we record it but keep waiting for the final outcome.
    instance.on("payment.failed", (response) => {
      window.dispatchEvent(new CustomEvent("tradebuddy:payment-attempt-failed", { detail: response.error?.description ?? response.error?.reason ?? "Payment failed" }));
    });
    instance.open();
  });
}

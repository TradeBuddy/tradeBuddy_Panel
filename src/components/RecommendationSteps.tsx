import type { RecommendationDto, TradeState } from "../api/types";

export function RecommendationSteps({ action, tradeState, resolved = false, risk }: { action?: string | null; tradeState?: TradeState | null; resolved?: boolean; risk?: RecommendationDto["risk"] }) {
  let title = "Review before deciding";
  let steps = ["Open the position and check the latest prices and reason for this alert.", "Confirm whether you hold it in your broker before choosing an action."];
  if (resolved) {
    title = "This alert has cleared";
    steps = ["Open the position for its latest recommendation.", "Use the current view before making a decision."];
  } else if (tradeState === "EXITED") {
    title = "Review your trade history";
    steps = ["This position is no longer active in TradeBuddy.", "Check your recorded fills and final P&L against your broker."];
  } else if (action === "NO_DATA") {
    title = "Check live data first";
    steps = ["Check prices and open positions in your broker.", "Wait for fresh data before relying on this recommendation."];
  } else if (tradeState === "IDEA") {
    const drop = ["EXIT", "INVALIDATED", "RISK_WARNING"].includes(action ?? "");
    title = drop ? "Drop this idea if you no longer want to track it" : "Keep watching this idea";
    steps = drop
      ? ["This is recorded as an idea, so there is no recorded position to exit.", "Open the idea and choose Stop monitoring to archive it. If you already traded it, record the entry first."]
      : ["Check the latest setup and entry conditions before trading.", "Keep monitoring, or choose Stop monitoring to drop the idea. Record an entry only after trading in your broker."];
  } else if (tradeState === "ENTERED") {
    if (action === "HOLD") {
      title = "Hold and keep monitoring";
      steps = ["The current rules do not call for an exit. Review your stop, target and latest prices.", "Keep monitoring for changes. Hold does not mean add more to the position."];
    } else if (["EXIT", "BOOK_FULL", "PROTECT_PROFIT"].includes(action ?? "")) {
      title = action === "EXIT" ? "Exit the position" : action === "BOOK_FULL" ? "Take the full profit" : "Protect the remaining profit";
      steps = ["Review the trigger and executable prices in your broker.", "If you follow this recommendation, close the remaining position in your broker.", "Return to TradeBuddy and record the close using your actual fill prices."];
    } else if (action === "RISK_WARNING") {
      title = "Check the risk warning now";
      steps = ["Check your actual position and executable prices with your broker.",
        "Read the specific risk trigger above. A warning does not mean a hard exit rule has fired.",
        "If you reduce or close the position in your broker, record the closed lots and actual fill prices here."];
      if (risk?.distanceToLossLimit != null && risk.lossLimit != null) {
        const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
        steps[1] = `${rupees(risk.distanceToLossLimit)} remains to your ${rupees(risk.lossLimit)} loss limit before charges and price changes. Review this limit now; it is not a guaranteed exit price.`;
      }
    } else if (action === "INVALIDATED") {
      title = "The original setup no longer holds";
      steps = ["Check the invalidation trigger and your actual position with your broker.", "Review closing or reducing the position; the original entry signal no longer supports holding it.", "Record any close here only after it fills in your broker."];
    } else if (action === "EXPIRY_WARNING") {
      title = "Review your expiry plan";
      steps = ["Check the contract expiry and settlement requirements in your broker.", "Review the plan’s time stop and decide how to handle the remaining position before expiry.", "Record any broker close here using actual fill prices."];
    } else if (action === "BOOK_PARTIAL") {
      title = "Take some profit, monitor the rest";
      steps = ["Review the suggested lots and prices in your broker.", "If you act, close only that quantity across the strategy’s legs.", "Record the lots and fill prices here. The remaining lots stay monitored."];
    } else {
      steps = ["Review what changed, your remaining risk and current broker prices.", "Decide whether to hold, reduce or exit. Compare alternatives only after reviewing this position.", "If you close any lots in your broker, record their actual fill prices here."];
    }
  }
  return <section className="recommendation-steps" aria-label="What to do next">
    <span className="recommendation-eyebrow">What to do next</span>
    <h3>{title}</h3>
    <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
  </section>;
}

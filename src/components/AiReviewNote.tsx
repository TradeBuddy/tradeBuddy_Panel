import { Sparkles } from "lucide-react";
import type { AiReviewDto } from "../api/types";

const HEADLINE: Record<AiReviewDto["verdict"], string> = { READY: "AI check: no objection", WATCH: "AI check: wait", AVOID: "AI check: avoid" };

/** The AI's second opinion on a setup, with its reason. Nothing while the check is off or hasn't answered. */
export function AiReviewNote({ review }: { review?: AiReviewDto | null }) {
  if (!review) return null;
  const tone = review.verdict === "READY" ? "text-ink-muted" : review.verdict === "WATCH" ? "text-amber-700 dark:text-amber-300" : "text-rose-700 dark:text-rose-300";
  return (
    <p className="m-0 flex items-start gap-1.5 text-xs leading-relaxed text-ink-muted">
      <Sparkles size={13} className={`mt-0.5 shrink-0 ${tone}`} aria-hidden />
      <span><strong className={tone}>{HEADLINE[review.verdict]}</strong> - {review.reason}</span>
    </p>
  );
}

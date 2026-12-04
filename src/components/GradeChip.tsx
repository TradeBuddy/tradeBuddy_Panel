import type { ConfidenceLevel, OpportunityGradeDto } from "../api/types";
import { TONE_CLASS, label } from "../features/lockedTrades/format";

const TONE: Record<ConfidenceLevel, keyof typeof TONE_CLASS> = { HIGH: "good", MEDIUM: "warn", LOW: "bad" };

/** "High / Medium / Low" opportunity grade - the five factors behind it on hover. */
export function GradeChip({ grade }: { grade: OpportunityGradeDto }) {
  const title = [grade.summary, ...grade.factors.map((factor) => `${factor.name}: ${label(factor.level)} - ${factor.detail}`), grade.cap ? `Capped: ${grade.cap}` : ""].filter(Boolean).join("\n");
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-bold ${TONE_CLASS[TONE[grade.level]]}`} title={title} aria-label={`${label(grade.level)} grade. ${grade.summary}`}>
      {label(grade.level)}
    </span>
  );
}

/** The grade with each factor's level and reason - why it is High, Medium or Low. */
export function GradeBreakdown({ grade }: { grade: OpportunityGradeDto }) {
  return (
    <div aria-label="Opportunity grade">
      <div className="flex flex-wrap items-center gap-2">
        <GradeChip grade={grade} />
        <span className="text-2xs text-ink-muted">{grade.summary}</span>
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {grade.factors.map((factor) => (
          <li key={factor.key} className="flex items-start justify-between gap-3 text-2xs">
            <span className="text-ink">
              <strong>{factor.name}</strong>
              <span className="block text-ink-faint">{factor.detail}</span>
            </span>
            <span className={`shrink-0 rounded-full border px-1.5 py-px font-bold ${TONE_CLASS[TONE[factor.level]]}`}>{label(factor.level)}</span>
          </li>
        ))}
      </ul>
      {grade.cap && <p className="mt-1 text-2xs text-warn">Capped: {grade.cap}</p>}
      <p className="mt-1 text-2xs text-ink-faint">A summary of model estimates - not a probability or a promise.</p>
    </div>
  );
}

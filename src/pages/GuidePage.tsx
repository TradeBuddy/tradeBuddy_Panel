import { useMemo, useState } from "react";
import { BookOpen, Search, X } from "lucide-react";
import { Link } from "react-router-dom";
import { GUIDE } from "../features/guide/glossary";
import { TONE_CLASS } from "../features/lockedTrades/format";

/**
 * "What does this mean?" - every label TradeBuddy shows, what it means and what to do, grouped by where you see it.
 * The same words the "?" tips beside the labels use.
 */
export function GuidePage() {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const sections = useMemo(
    () =>
      GUIDE.map((section) => ({
        ...section,
        rows: Object.entries(section.entries).filter(([, entry]) => !needle || `${entry.term} ${entry.meaning} ${entry.action ?? ""}`.toLowerCase().includes(needle)),
      })).filter((section) => section.rows.length > 0),
    [needle]
  );

  return (
    <div className="page p-4 md:p-6 max-w-[1100px]">
      <header className="page-header">
        <div>
          <h1 className="flex items-center gap-2"><BookOpen size={20} aria-hidden /> Guide</h1>
          <p className="page-subtitle">What every label means and what to do about it. The same explanations appear when you tap the small ? next to a label anywhere in the app.</p>
        </div>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex min-w-[16rem] flex-1 items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs">
          <Search size={14} className="text-ink-faint" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder='Search, e.g. "protect profit" or "ready"' aria-label="Search the guide" className="w-full border-0 bg-transparent text-ink outline-none" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="border-0 bg-transparent text-ink-faint"><X size={13} /></button>}
        </label>
        <nav className="flex flex-wrap gap-1.5" aria-label="Guide sections">
          {GUIDE.map((section) => (
            <a key={section.id} href={`#${section.id}`} className="rounded-full border border-border bg-surface px-2.5 py-1 text-2xs font-semibold text-ink-muted no-underline hover:border-primary hover:text-primary">{section.title}</a>
          ))}
        </nav>
      </div>

      <section className="mb-4 rounded-lg border border-primary/30 bg-primary-soft p-4" aria-label="In short">
        <h2 className="m-0 text-sm font-bold text-ink">In short</h2>
        <ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5 text-xs text-ink">
          <li><strong>Radar:</strong> <em>Best</em> is the quality, <em>Ready</em> means it passed every entry check. Buy what is both; star anything you want to keep an eye on.</li>
          <li><strong>Watchlist:</strong> setups and stocks you're following - simulated, not your money. Advice there only says whether entering still makes sense.</li>
          <li><strong>Holdings:</strong> what you bought. Advice there is the plan speaking: <em>Hold</em>, <em>Book</em>, <em>Protect profit</em> or <em>Exit</em>. Only these pop up.</li>
          <li><strong>Signal timeline</strong> on the Radar keeps every Best or Ready setup from today, so one that appeared for a minute isn't missed.</li>
        </ul>
      </section>

      {sections.length === 0 && <p className="text-sm text-ink-muted">Nothing matches "{query.trim()}".</p>}
      <div className="flex flex-col gap-4">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-4 rounded-lg border border-border bg-surface p-4 shadow-sm" aria-labelledby={`${section.id}-title`}>
            <h2 id={`${section.id}-title`} className="m-0 text-sm font-bold text-ink">{section.title}</h2>
            <p className="m-0 mt-0.5 text-2xs text-ink-faint">{section.intro}</p>
            <dl className="m-0 mt-3 grid gap-2 md:grid-cols-2">
              {section.rows.map(([key, entry]) => (
                <div key={key} className="rounded-md border border-border bg-surface-alt p-3">
                  <dt><span className={`inline-block rounded-full border px-2 py-0.5 text-2xs font-bold ${TONE_CLASS[entry.tone]}`}>{entry.term}</span></dt>
                  <dd className="m-0 mt-1.5 text-xs text-ink">{entry.meaning}</dd>
                  {entry.action && <dd className="m-0 mt-1 text-2xs text-ink-muted"><strong className="text-ink">What to do: </strong>{entry.action}</dd>}
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="mt-4 text-2xs text-ink-faint">TradeBuddy is decision support - it never places an order. Questions about a specific trade? Open it from the <Link className="text-primary hover:underline" to="/trades">Watchlist</Link> or <Link className="text-primary hover:underline" to="/holdings">Holdings</Link> - each card explains its own advice.</p>
    </div>
  );
}

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HelpCircle } from "lucide-react";
import type { GuideEntry } from "../features/guide/glossary";

const WIDTH = 272;
const GAP = 6;

/**
 * A small "?" beside a label: what it means and what to do, in plain words. Opens on hover, keyboard focus or tap;
 * Esc or moving away closes it. Rendered in a portal so a scrolling table never clips it.
 */
export function InfoTip({ entry, className = "" }: { entry: GuideEntry | null | undefined; className?: string }) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const left = Math.max(8, Math.min(window.innerWidth - WIDTH - 8, rect.left + rect.width / 2 - WIDTH / 2));
      setPos({ top: rect.bottom + GAP, left });
    };
    place();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && (setOpen(false), setPinned(false));
    const onClick = (event: MouseEvent) => {
      if (pinned && !buttonRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open, pinned]);

  if (!entry) return null;
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`inline-flex shrink-0 cursor-help items-center border-0 bg-transparent p-0 align-middle text-ink-faint hover:text-primary focus-visible:text-primary ${className}`}
        aria-label={`What does "${entry.term}" mean?`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => !pinned && setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => !pinned && setOpen(false)}
        onClick={(event) => {
          // Inside a link or a clickable row, the tip must not trigger it.
          event.preventDefault();
          event.stopPropagation();
          setPinned((value) => !value);
          setOpen(true);
        }}
      >
        <HelpCircle size={12} aria-hidden />
      </button>
      {open && pos && createPortal(
        <span
          id={id}
          role="tooltip"
          className="fixed z-[1000] block rounded-lg border border-border bg-surface p-3 text-left text-2xs font-normal normal-case leading-snug tracking-normal text-ink shadow-lg"
          style={{ top: pos.top, left: pos.left, width: WIDTH }}
        >
          <strong className="block text-xs text-ink">{entry.term}</strong>
          <span className="mt-1 block text-ink-muted">{entry.meaning}</span>
          {entry.action && <span className="mt-1.5 block"><strong className="text-ink">What to do: </strong>{entry.action}</span>}
        </span>,
        document.body
      )}
    </>
  );
}

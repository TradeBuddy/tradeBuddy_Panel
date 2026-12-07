import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const openDialogs: HTMLElement[] = [];
let bodyOverflow = "";

/**
 * Accessible modal: labelled by its title, Esc and the backdrop close it
 * (unless `busy`), focus moves into it on open and back to the opener on
 * close. Uses the app's existing modal styles.
 */
export function Dialog({ title, subtitle, onClose, busy = false, width = 520, children, footer, role = "dialog", headerless = false }: { title: string; subtitle?: string; onClose: () => void; busy?: boolean; width?: number; children: ReactNode; footer?: ReactNode; role?: "dialog" | "alertdialog"; headerless?: boolean }) {
  const titleId = useId();
  const subtitleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const card = cardRef.current!;
    if (openDialogs.length === 0) {
      bodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    openDialogs.push(card);
    const first = cardRef.current?.querySelector<HTMLElement>("input:not([disabled]), button:not([disabled]), [href], select, textarea");
    (first ?? cardRef.current)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== card) return;
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        if (!busyRef.current) closeRef.current();
      }
      if (event.key === "Tab") {
        const items = Array.from(cardRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]') ?? []).filter((el) => !el.closest("[hidden]"));
        const first = items[0];
        const last = items[items.length - 1];
        if (!first) { event.preventDefault(); cardRef.current?.focus(); }
        else if (event.shiftKey && (document.activeElement === first || document.activeElement === cardRef.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const wasTop = openDialogs[openDialogs.length - 1] === card;
      const index = openDialogs.indexOf(card);
      if (index !== -1) openDialogs.splice(index, 1);
      if (openDialogs.length === 0) document.body.style.overflow = bodyOverflow;
      if (wasTop && opener?.isConnected) opener.focus();
    };
  }, []);

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <div
        ref={cardRef}
        className={`modal-card${headerless ? " relative overflow-hidden" : ""}`}
        style={{ maxWidth: width }}
        role={role}
        aria-modal="true"
        aria-label={headerless ? title : undefined}
        aria-labelledby={headerless ? undefined : titleId}
        aria-describedby={!headerless && subtitle ? subtitleId : undefined}
        tabIndex={-1}
      >
        {headerless ? (
          <>
            <button type="button" className="modal-close absolute right-4 top-4 z-10" aria-label="Close" onClick={onClose} disabled={busy}>
              <X size={16} />
            </button>
            <div className="p-6">{children}</div>
          </>
        ) : (
          <>
            <div className="modal-header">
              <div>
                <h3 id={titleId}>{title}</h3>
                {subtitle && <p id={subtitleId} className="m-0 text-2xs text-ink-muted">{subtitle}</p>}
              </div>
              <button type="button" className="modal-close" aria-label="Close" onClick={onClose} disabled={busy}>
                <X size={16} />
              </button>
            </div>
            <div className="px-4 py-3">{children}</div>
            {footer && <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface px-4 py-3">{footer}</div>}
          </>
        )}
      </div>
    </div>, document.body
  );
}

/** A numbered question inside a dialog. */
export function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="mb-4 border-0 p-0">
      <legend className="flex items-center gap-2 text-sm font-bold text-ink">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-soft text-2xs font-bold text-primary">{n}</span>
        {title}
      </legend>
      {hint && <p className="mt-0.5 text-2xs text-ink-muted">{hint}</p>}
      <div className="mt-2">{children}</div>
    </fieldset>
  );
}

/** A selectable answer card (radio). */
export function Choice({ name, value, checked, disabled, onChange, title, detail }: { name: string; value: string; checked: boolean; disabled?: boolean; onChange: (value: string) => void; title: string; detail?: ReactNode }) {
  return (
    <label className={`mb-1.5 flex cursor-pointer items-start gap-2.5 rounded-md border p-2.5 text-2xs ${checked ? "border-primary bg-primary-soft" : "border-border bg-surface"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}>
      <input type="radio" name={name} value={value} checked={checked} disabled={disabled} onChange={() => onChange(value)} className="mt-0.5" />
      <span>
        <strong className="block text-xs text-ink">{title}</strong>
        {detail && <span className="text-ink-muted">{detail}</span>}
      </span>
    </label>
  );
}

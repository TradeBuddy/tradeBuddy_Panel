import { useEffect, useId, useRef, useState } from "react";
import { BadgeCheck, ChevronDown, Gift, Sparkles, Tag } from "lucide-react";
import { useGetCheckoutOffersQuery } from "../../api/subscriptionApi";
import { inrFromPaise, istDate, type CheckoutCouponDto } from "../../api/subscriptionTypes";

/** Uses left are worth mentioning only when they're about to run out. */
const FEW_USES_LEFT = 3;

/** "10% off (up to ₹500)" / "₹100 off". */
export function discountHeadline(coupon: Pick<CheckoutCouponDto, "discountType" | "discountValue" | "maxDiscountPaise">): string {
  if (coupon.discountType === "FLAT") return `${inrFromPaise(coupon.discountValue)} off`;
  return `${coupon.discountValue}% off${coupon.maxDiscountPaise ? ` (up to ${inrFromPaise(coupon.maxDiscountPaise)})` : ""}`;
}

/** The big text on the ticket stub: "₹455" / "10%". */
const stubValue = (coupon: CheckoutCouponDto) =>
  coupon.discountType === "FLAT" ? inrFromPaise(coupon.discountValue).replace(/\.00$/, "") : `${coupon.discountValue}%`;

/**
 * The coupon's conditions in plain words, as one short line. A plan restriction is only spelled out when it stops the
 * coupon here (on its own plan it says nothing new), and uses left only when few remain.
 */
export function couponConditions(coupon: CheckoutCouponDto, offerName: string | null): string[] {
  const parts: string[] = [];
  if (coupon.planNames.length > 0 && !coupon.eligible) parts.push(`Only on ${coupon.planNames.join(", ")}`);
  if (coupon.discountType === "PERCENT" && coupon.maxDiscountPaise) parts.push(`Up to ${inrFromPaise(coupon.maxDiscountPaise)}`);
  if (coupon.minOrderPaise) parts.push(`Min. order ${inrFromPaise(coupon.minOrderPaise)}`);
  if (coupon.firstPurchaseOnly) parts.push("First purchase only");
  if (coupon.usesLeftForYou !== null && coupon.usesLeftForYou <= FEW_USES_LEFT) parts.push(coupon.usesLeftForYou === 1 ? "Last use for you" : `${coupon.usesLeftForYou} uses left`);
  if (coupon.endsAt) parts.push(`Valid till ${istDate(coupon.endsAt)}`);
  if (offerName) parts.push(coupon.stacksWithOffer ? `Adds to the ${offerName} offer` : `Replaces the ${offerName} offer`);
  return parts;
}

function CouponRow({
  coupon,
  offerName,
  applied,
  disabled,
  onApply,
  onRemove,
}: {
  coupon: CheckoutCouponDto;
  offerName: string | null;
  applied: boolean;
  disabled: boolean;
  onApply: () => void;
  onRemove: () => void;
}) {
  const saves = coupon.eligible && coupon.savingsPaise > 0;
  const conditions = couponConditions(coupon, offerName);
  return (
    <li
      aria-label={`Coupon ${coupon.code}`}
      className={`flex overflow-hidden rounded-xl border border-solid ${
        applied
          ? "border-[#07865f]/50 bg-profit-soft/60"
          : coupon.eligible
            ? "border-slate-200 bg-white dark:border-[#2c3240] dark:bg-[#141820]"
            : "border-slate-200 bg-slate-50 dark:border-[#232835] dark:bg-transparent"
      }`}
    >
      {/* Ticket stub: the discount at a glance. */}
      <div
        className={`flex w-[68px] shrink-0 flex-col items-center justify-center border-0 border-r-2 border-dashed px-1 py-3 text-center ${
          coupon.eligible
            ? "border-blue-200 bg-blue-50 text-[#2962ff] dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300"
            : "border-slate-200 bg-slate-100 text-slate-400 dark:border-[#2c3240] dark:bg-[#1a1f2a] dark:text-slate-500"
        }`}
        aria-hidden
      >
        <span className="text-[15px] font-extrabold leading-tight tracking-tight">{stubValue(coupon)}</span>
        <span className="text-[10px] font-bold uppercase tracking-wider">off</span>
      </div>

      <div className={`flex min-w-0 flex-1 flex-col gap-1 px-3 py-2.5 ${coupon.eligible ? "" : "opacity-75"}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-bold tracking-wide text-ink">{coupon.code}</span>
            {coupon.best && !applied && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                <Sparkles size={9} aria-hidden /> Best value
              </span>
            )}
          </div>
          {saves && <span className="shrink-0 text-xs font-bold tabular-nums text-profit">Save {inrFromPaise(coupon.savingsPaise)}</span>}
        </div>

        <p className="m-0 text-xs text-ink-muted">
          <span className="sr-only">{discountHeadline(coupon)}. </span>
          {coupon.description ?? discountHeadline(coupon)}
        </p>
        {conditions.length > 0 && <p className="m-0 text-[11px] leading-snug text-ink-faint">{conditions.join(" · ")}</p>}
        {!coupon.eligible && coupon.reason && <p className="m-0 text-[11px] font-semibold text-loss">{coupon.reason}</p>}
        {coupon.eligible && coupon.note && <p className="m-0 text-[11px] text-ink-muted">{coupon.note}</p>}

        {coupon.eligible && (
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] tabular-nums text-ink-muted">{saves ? <>You pay {inrFromPaise(coupon.totalPaise)}</> : "No extra saving on this plan"}</span>
            {applied ? (
              <span className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#07865f] dark:text-emerald-300">
                  <BadgeCheck size={13} aria-hidden /> Applied
                </span>
                <button type="button" className="sb-link text-xs" onClick={onRemove} disabled={disabled} aria-label={`Remove coupon ${coupon.code}`}>
                  Remove
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={onApply}
                disabled={disabled}
                aria-label={`Apply coupon ${coupon.code}`}
                className="cursor-pointer rounded-lg border border-solid border-[#2962ff] bg-transparent px-3 py-1 text-xs font-bold text-[#2962ff] transition-colors hover:bg-[#2962ff] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:text-blue-300"
              >
                Apply
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * Coupons and offers for one plan, as a dropdown: one line saying what's available (or what's applied), opening to
 * ticket-style coupons with their discount, conditions and exact savings - priced for this buyer by the server.
 * Apply / Remove work like a typed code. Shows nothing when there's nothing to offer or the list can't load.
 */
export function CheckoutOffers({
  planId,
  appliedCode,
  onSelect,
  disabled = false,
}: {
  planId: string;
  appliedCode: string | null;
  onSelect: (code: string | null) => void;
  disabled?: boolean;
}) {
  const { data, isLoading, isError } = useGetCheckoutOffersQuery({ planId });
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);

  // A new plan starts closed.
  useEffect(() => setOpen(false), [planId]);

  if (isLoading) return <div className="sb-skeleton h-14 w-full rounded-xl" aria-busy="true" aria-label="Loading offers" />;
  if (isError || !data || (!data.autoOffer && data.coupons.length === 0)) return null;

  const { autoOffer, coupons } = data;
  const available = coupons.filter((coupon) => coupon.eligible);
  const bestSaving = Math.max(0, ...available.map((coupon) => coupon.savingsPaise));
  const applied = coupons.find((coupon) => coupon.code === appliedCode) ?? null;
  const choose = (code: string | null) => {
    onSelect(code);
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <section aria-label="Offers for you" className="flex flex-col gap-2">
      {autoOffer && (
        <div className="flex items-center gap-2.5 rounded-xl bg-profit-soft px-3.5 py-2.5 text-[#07865f] dark:text-emerald-300" role="note">
          <Gift size={16} className="shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 text-xs">
            <span className="font-bold">{autoOffer.name}</span> applied automatically
            <span className="block text-[11px] opacity-80">
              {autoOffer.description ? `${autoOffer.description} · ` : ""}Ends {istDate(autoOffer.endsAt)}
            </span>
          </span>
          <span className="shrink-0 text-xs font-bold tabular-nums">Save {inrFromPaise(autoOffer.discountPaise)}</span>
        </div>
      )}

      {coupons.length > 0 && (
        <div
          className={`overflow-hidden rounded-xl border border-solid transition-colors ${
            open ? "border-[#2962ff]/60 shadow-sm" : applied ? "border-[#07865f]/40" : "border-dashed border-slate-300 dark:border-[#363d4d]"
          }`}
          onKeyDown={(event) => {
            if (event.key === "Escape" && open) {
              setOpen(false);
              trigger.current?.focus();
            }
          }}
        >
          <button
            ref={trigger}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(!open)}
            className={`flex w-full cursor-pointer items-center gap-3 border-0 px-3.5 py-3 text-left ${applied ? "bg-profit-soft/50" : "bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.03]"}`}
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${applied ? "bg-[#07865f] text-white" : "bg-blue-50 text-[#2962ff] dark:bg-blue-500/15 dark:text-blue-300"}`}
              aria-hidden
            >
              {applied ? <BadgeCheck size={16} /> : <Tag size={15} />}
            </span>
            <span className="min-w-0 flex-1">
              {applied ? (
                <>
                  <span className="block text-sm font-bold text-ink">
                    <span className="font-mono">{applied.code}</span> applied
                  </span>
                  <span className="block text-xs font-semibold text-profit">You save {inrFromPaise(applied.savingsPaise)} (incl. GST)</span>
                </>
              ) : (
                <>
                  <span className="block text-sm font-bold text-ink">Coupons &amp; offers</span>
                  <span className="block text-xs text-ink-muted">
                    {available.length === 0
                      ? "None apply to this plan"
                      : `${available.length === 1 ? "1 coupon" : `${available.length} coupons`} available${bestSaving > 0 ? ` · save up to ${inrFromPaise(bestSaving)}` : ""}`}
                  </span>
                </>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-[#2962ff] dark:text-blue-300">
              {applied ? "Change" : open ? "Close" : "View"}
              <ChevronDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
            </span>
          </button>

          {open && (
            <div id={panelId} className="border-0 border-t border-solid border-slate-200 bg-slate-50/70 p-2.5 dark:border-[#272c38] dark:bg-[#10131a]">
              <ul aria-label="Coupons" className="m-0 flex max-h-[340px] list-none flex-col gap-2 overflow-y-auto p-0">
                {coupons.map((coupon) => (
                  <CouponRow
                    key={coupon.code}
                    coupon={coupon}
                    offerName={autoOffer?.name ?? null}
                    applied={coupon.code === appliedCode}
                    disabled={disabled}
                    onApply={() => choose(coupon.code)}
                    onRemove={() => choose(null)}
                  />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

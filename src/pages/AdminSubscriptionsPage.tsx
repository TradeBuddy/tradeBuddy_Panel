import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { NavLink, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Gift,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Loader2,
  Pencil,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Ticket,
  TrendingUp,
  Users as UsersIcon,
} from "lucide-react";
import { Dialog } from "../components/Dialog";
import {
  useCreateCouponMutation,
  useCreateOfferMutation,
  useCreatePlanMutation,
  useExtendAccessMutation,
  useGetAdminPaymentsQuery,
  useGetAdminPlansQuery,
  useGetCouponsQuery,
  useGetOffersQuery,
  useGetSubscriptionOverviewQuery,
  useGetSubscriptionSettingsQuery,
  useGetSubscriptionUserQuery,
  useGrantAccessMutation,
  useRevokeAccessMutation,
  useSearchSubscriptionUsersQuery,
  useUpdateCouponMutation,
  useUpdateOfferMutation,
  useUpdatePlanMutation,
  useUpdateSubscriptionSettingsMutation,
} from "../api/subscriptionApi";
import {
  FEATURE_KEYS,
  FEATURE_NAMES,
  inrFromPaise,
  istDate,
  istDateTime,
  type AdminPlanDto,
  type CouponDto,
  type FeatureKey,
  type OfferDto,
  type PublicPlanDto,
  type SubscriptionSettingsDto,
} from "../api/subscriptionTypes";
import {
  durationLabel,
  PAYMENT_LABEL,
  PAYMENT_TONE,
  perMonthPaise,
  PlanCard,
  SOURCE_LABEL,
  StatusPill,
  SUBSCRIPTION_LABEL,
  SUBSCRIPTION_TONE,
} from "../features/subscription/components";

/** "499.5" -> 49950 paise, by string parsing (never float multiplication). Null when not a valid amount. */
export function rupeesToPaise(input: string): number | null {
  const match = /^\s*(\d{1,9})(?:\.(\d{1,2}))?\s*$/.exec(input);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

const paiseToRupeesInput = (paise: number | null | undefined) =>
  paise === null || paise === undefined
    ? ""
    : `${Math.floor(paise / 100)}${paise % 100 ? `.${String(paise % 100).padStart(2, "0")}` : ""}`;
const errorText = (error: unknown) => (error as { message?: string } | undefined)?.message ?? "Something went wrong";
/** A datetime-local value is India time; the API takes UTC ISO. */
const fromLocalInput = (value: string) => (value ? new Date(`${value}:00+05:30`).toISOString() : null);
/** The inverse of fromLocalInput: an ISO time as the IST "YYYY-MM-DDTHH:mm" a datetime-local field shows. */
export const toLocalInput = (iso: string | null | undefined) => (iso ? new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 16) : "");
const humanize = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");
const initials = (name: string | null, email: string) =>
  (name || email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
/** The customer price before tax - the same floor rounding the server uses. */
const customerPaise = (pricePaise: number, discountPercent: number) => pricePaise - Math.floor((pricePaise * discountPercent) / 100);

const TABS = [
  ["overview", "Overview", LayoutDashboard],
  ["plans", "Plans", Layers],
  ["coupons", "Coupons & offers", Ticket],
  ["users", "Users", UsersIcon],
  ["payments", "Payments", CreditCard],
  ["settings", "Settings", SettingsIcon],
] as const;

const INPUT_CLS =
  "h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#2962ff] focus:ring-2 focus:ring-[#2962ff]/20 dark:border-[#2e3545] dark:bg-[#0f131a] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#5b8dff]";
const BTN_PRIMARY =
  "inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 bg-[#2962ff] px-3.5 text-xs font-extrabold text-white shadow-[0_6px_16px_-4px_rgba(41,98,255,0.5)] transition hover:bg-[#1e53e5] disabled:cursor-not-allowed disabled:opacity-50";
const BTN_OUTLINE =
  "inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-solid border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:bg-[#1b202c]";
const BTN_OUTLINE_SM =
  "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-solid border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-200 dark:hover:bg-[#1b202c]";
const BTN_DANGER_SM =
  "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-solid border-rose-300 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25";

// --- Building blocks ----------------------------------------------------------------------------------------------------

const Field = ({ label, children, hint, className = "" }: { label: string; children: ReactNode; hint?: string; className?: string }) => (
  <label className={`flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 ${className}`}>
    <span>{label}</span>
    {children}
    {hint && <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">{hint}</span>}
  </label>
);

const Affix = ({ prefix, suffix, children }: { prefix?: string; suffix?: string; children: ReactNode }) => (
  <div className="relative flex items-center">
    {prefix && (
      <span className="pointer-events-none absolute left-3 text-xs font-bold text-slate-400 dark:text-slate-500">{prefix}</span>
    )}
    <div className={`w-full ${prefix ? "[&_input]:pl-7" : ""} ${suffix ? "[&_input]:pr-12" : ""}`}>{children}</div>
    {suffix && (
      <span className="pointer-events-none absolute right-3 text-xs font-bold text-slate-400 dark:text-slate-500">{suffix}</span>
    )}
  </div>
);

/** "3, 1, 0" -> [3, 1, 0]: whole days, no repeats; blanks and anything else are dropped. */
export const reminderDays = (text: string): number[] =>
  [...new Set(text.split(",").map((part) => part.trim()).filter((part) => /^\d{1,2}$/.test(part)).map(Number))].slice(0, 5);

function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#f8fafd] px-3.5 py-2.5 dark:border-[#272c38] dark:bg-[#12151c]">
      <span className="min-w-0">
        <span className="block text-xs font-bold text-slate-900 dark:text-white">{label}</span>
        {hint && <small className="block text-[11px] text-slate-500 dark:text-slate-400">{hint}</small>}
      </span>
      <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span className="h-5 w-9 rounded-full bg-slate-300 transition peer-checked:bg-[#2962ff] dark:bg-[#32394a]" />
        <span className="pointer-events-none absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

const ChipCheck = ({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode }) => (
  <label
    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
      checked
        ? "border-[#2962ff] bg-blue-50 text-[#2962ff] dark:border-[#2962ff] dark:bg-[#2962ff]/15 dark:text-blue-300"
        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300"
    }`}
  >
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="sr-only" />
    <span
      className={`flex h-4 w-4 items-center justify-center rounded border ${
        checked ? "border-[#2962ff] bg-[#2962ff] text-white" : "border-slate-300 bg-white text-transparent dark:border-[#363d4d] dark:bg-[#171b24]"
      }`}
      aria-hidden
    >
      <Check size={10} strokeWidth={3} />
    </span>
    {children}
  </label>
);

const FormSection = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="mb-5 border-0 border-b border-solid border-slate-200 pb-5 last:mb-0 last:border-b-0 last:pb-0 dark:border-[#272c38]">
    <header className="mb-3">
      <h4 className="m-0 text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">{title}</h4>
      {hint && <p className="m-0 mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </header>
    {children}
  </section>
);

const Panel = ({
  icon,
  title,
  hint,
  actions,
  children,
  className = "",
}: {
  icon?: ReactNode;
  title: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section
    className={`overflow-hidden rounded-[20px] border border-slate-300/90 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] dark:border-[#272c38]/90 dark:bg-[#171b24] dark:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85)] ${className}`}
  >
    <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#141820]">
      <div className="flex items-center gap-3">
        {icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-[#2962ff] dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
            {icon}
          </span>
        )}
        <div>
          <h2 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">{title}</h2>
          {hint && <p className="m-0 mt-0.5 text-xs text-slate-600 dark:text-slate-400">{hint}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
    {children}
  </section>
);

const CountBadge = ({ children }: { children: ReactNode }) => (
  <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300">
    {children}
  </span>
);

const Empty = ({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
    <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-slate-500 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-400">
      {icon}
    </span>
    <strong className="mt-1 text-sm font-extrabold text-slate-950 dark:text-white">{title}</strong>
    <p className="m-0 max-w-sm text-xs text-slate-500 dark:text-slate-400">{text}</p>
    {action && <div className="mt-2">{action}</div>}
  </div>
);

const LoadingRows = ({ rows = 4 }: { rows?: number }) => (
  <div className="flex flex-col gap-3 p-5" aria-busy="true">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-200/80 dark:bg-[#222836]" />
    ))}
  </div>
);

const Notice = ({ tone, children }: { tone: "ok" | "error"; children: ReactNode }) => (
  <p
    className={`m-0 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
      tone === "ok"
        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200"
        : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200"
    }`}
    role={tone === "ok" ? "status" : "alert"}
  >
    {children}
  </p>
);

const STAT_TONES = {
  green: {
    border: "border-t-emerald-500 dark:border-t-emerald-500",
    icon: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  blue: {
    border: "border-t-[#2962ff] dark:border-t-[#2962ff]",
    icon: "border-blue-200 bg-blue-50 text-[#2962ff] dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400",
  },
  amber: {
    border: "border-t-amber-500 dark:border-t-amber-500",
    icon: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-400",
  },
  indigo: {
    border: "border-t-indigo-500 dark:border-t-indigo-500",
    icon: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-400",
  },
  cyan: {
    border: "border-t-cyan-500 dark:border-t-cyan-500",
    icon: "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/35 dark:bg-cyan-500/15 dark:text-cyan-400",
  },
} as const;

function Stat({
  label,
  value,
  sub,
  icon,
  tone = "blue",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: ReactNode;
  tone?: keyof typeof STAT_TONES;
}) {
  const palette = STAT_TONES[tone];
  return (
    <div
      className={`admin-subscription-metric rounded-2xl border border-slate-300/90 border-t-[3px] bg-white p-4 shadow-sm dark:border-[#272c38] dark:bg-[#171b24] ${palette.border}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</span>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${palette.icon}`} aria-hidden>
          {icon}
        </span>
      </div>
      <strong className="mt-2 block text-2xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-white">
        {value}
      </strong>
      {sub && <span className="mt-1 block text-xs font-medium text-slate-500 dark:text-slate-400">{sub}</span>}
    </div>
  );
}

// --- Overview -------------------------------------------------------------------------------------------------------------

function Overview() {
  const { data, isLoading, isError } = useGetSubscriptionOverviewQuery();
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" aria-busy="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-[#272c38] dark:bg-[#171b24]" />
        ))}
      </div>
    );
  }
  if (isError || !data) {
    return <Notice tone="error">Subscription overview is unavailable. Refresh the page to try again.</Notice>;
  }
  const daysUntil = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000));

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Stat
          label="Active subscribers"
          value={data.activeSubscribers}
          sub="Paid plans live now"
          tone="green"
          icon={<UsersIcon size={14} />}
        />
        <Stat
          label="On free trial"
          value={data.trialUsers}
          sub="Not yet converted"
          tone="blue"
          icon={<Clock size={14} />}
        />
        <Stat
          label="Expired"
          value={data.expiredSubscribers}
          sub="Win-back opportunities"
          tone="amber"
          icon={<AlertCircle size={14} />}
        />
        <Stat
          label="Revenue · all time"
          value={inrFromPaise(data.revenue.totalPaise)}
          sub={`${data.revenue.payments} payments`}
          tone="indigo"
          icon={<IndianRupee size={14} />}
        />
        <Stat
          label="Revenue · last 30 days"
          value={inrFromPaise(data.revenue.last30DaysPaise)}
          sub={`${data.revenue.payments30d} payments`}
          tone="cyan"
          icon={<TrendingUp size={14} />}
        />
      </div>

      <Panel
        icon={<CalendarClock size={16} />}
        title="Upcoming expirations"
        hint="Subscribers whose access ends within the next seven days."
        actions={
          <CountBadge>
            {data.upcomingExpirations.length} {data.upcomingExpirations.length === 1 ? "subscriber" : "subscribers"}
          </CountBadge>
        }
      >
        {data.upcomingExpirations.length === 0 ? (
          <Empty
            icon={<CalendarClock size={20} aria-hidden />}
            title="Nothing expiring this week"
            text="No subscriptions end in the next seven days."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Access ends</th>
                  <th className="px-5 py-3 text-right">Days left</th>
                </tr>
              </thead>
              <tbody>
                {data.upcomingExpirations.map((row) => {
                  const left = daysUntil(row.endAt);
                  return (
                    <tr
                      key={`${row.userId}-${row.endAt}`}
                      className="border-0 border-b border-solid border-slate-200/80 transition-colors last:border-b-0 hover:bg-slate-50/70 dark:border-[#272c38]/75 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-5 py-3 font-bold text-slate-950 dark:text-white">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[11px] font-extrabold uppercase text-[#2962ff] dark:bg-[#2962ff]/15 dark:text-blue-300">
                            {initials(null, row.email)}
                          </span>
                          <span>{row.email}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">{row.planName}</td>
                      <td className="px-4 py-3">
                        <StatusPill tone={SUBSCRIPTION_TONE[row.status] ?? "gray"} dot>
                          {SUBSCRIPTION_LABEL[row.status] ?? row.status}
                        </StatusPill>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {istDateTime(row.endAt)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusPill tone={left <= 2 ? "red" : "amber"}>{left === 0 ? "Today" : `${left}d`}</StatusPill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

// --- Plans ------------------------------------------------------------------------------------------------------------------

type PlanForm = {
  code: string;
  name: string;
  description: string;
  price: string;
  discountPercent: string;
  durationDays: string;
  displayOrder: string;
  highlight: string;
  isActive: boolean;
  features: string[];
};
const DURATION_PRESETS = [30, 90, 180, 365];
const codeFrom = (name: string) => name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);

/** Create a paid plan, or edit any plan (including the trial's name, badge, features and visibility). */
function PlanDialog({ plan, nextOrder, onClose }: { plan: AdminPlanDto | null; nextOrder: number; onClose: () => void }) {
  const creating = plan === null;
  const isTrial = plan?.isTrial ?? false;
  const [update, updateState] = useUpdatePlanMutation();
  const [create, createState] = useCreatePlanMutation();
  const busy = updateState.isLoading || createState.isLoading;
  const [form, setForm] = useState<PlanForm>(() =>
    plan
      ? {
          code: plan.code,
          name: plan.name,
          description: plan.description ?? "",
          price: paiseToRupeesInput(plan.pricePaise),
          discountPercent: String(plan.discountPercent),
          durationDays: String(plan.durationDays),
          displayOrder: String(plan.displayOrder),
          highlight: plan.highlight ?? "",
          isActive: plan.isActive,
          features: plan.features,
        }
      : {
          code: "",
          name: "",
          description: "",
          price: "",
          discountPercent: "0",
          durationDays: "30",
          displayOrder: String(nextOrder),
          highlight: "",
          isActive: true,
          features: [...FEATURE_KEYS],
        },
  );
  const [codeTouched, setCodeTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof PlanForm>(key: K, value: PlanForm[K]) =>
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key === "name" && creating && !codeTouched ? { code: codeFrom(String(value)) } : {}),
    }));

  const pricePaise = rupeesToPaise(form.price);
  const discount = Number(form.discountPercent);
  const days = Number(form.durationDays);
  const preview: PublicPlanDto | null =
    !isTrial && pricePaise !== null && pricePaise > 0 && days > 0 && discount >= 0 && discount <= 100
      ? {
          id: "preview",
          code: form.code,
          name: form.name || "New plan",
          description: form.description || null,
          isTrial: false,
          durationDays: days,
          basePaise: pricePaise,
          planDiscountPaise: Math.floor((pricePaise * discount) / 100),
          subtotalPaise: customerPaise(pricePaise, discount),
          discountPercent: discount,
          features: form.features.map((key) => FEATURE_NAMES[key as FeatureKey] ?? key),
          highlight: form.highlight || null,
        }
      : null;

  const save = async () => {
    setError(null);
    if (!form.name.trim()) return setError("Give the plan a name.");
    if (creating && !/^[A-Z0-9_]{2,40}$/.test(form.code))
      return setError("The plan code uses capital letters, digits and _ (2-40 characters).");
    if (!isTrial && (pricePaise === null || pricePaise <= 0)) return setError("Enter the price in rupees, e.g. 499 or 499.50.");
    if (!isTrial && (!Number.isInteger(discount) || discount < 0 || discount > 100))
      return setError("The discount is a whole percentage from 0 to 100.");
    if (!isTrial && (!Number.isInteger(days) || days < 1)) return setError("The duration is a whole number of days.");
    if (form.features.length === 0) return setError("Pick at least one feature for this plan.");
    const body = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      pricePaise: pricePaise ?? 0,
      discountPercent: discount,
      durationDays: days,
      displayOrder: Number(form.displayOrder) || 0,
      highlight: form.highlight.trim() || null,
      isActive: form.isActive,
      features: form.features,
    };
    try {
      if (creating) await create({ code: form.code, ...body }).unwrap();
      else
        await update({
          id: plan.id,
          ...(isTrial
            ? { name: body.name, description: body.description, displayOrder: body.displayOrder, highlight: body.highlight, isActive: body.isActive, features: body.features }
            : body),
        }).unwrap();
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Dialog
      title={creating ? "New plan" : `Edit ${plan.name}`}
      subtitle={creating ? "Add a paid plan to the pricing page and checkout." : `Plan code ${plan.code}${isTrial ? " · free trial" : ""}`}
      onClose={onClose}
      busy={busy}
      width={isTrial ? 620 : 980}
      footer={
        <>
          {error && (
            <span className="mr-auto text-xs font-semibold text-rose-600 dark:text-rose-400" role="alert">
              {error}
            </span>
          )}
          <button type="button" className={BTN_OUTLINE} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={BTN_PRIMARY} onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : creating ? "Create plan" : "Save changes"}
          </button>
        </>
      }
    >
      <div data-dashboard-themed="true" className={`grid gap-8 py-1 text-slate-900 dark:text-slate-100 ${isTrial ? "" : "lg:grid-cols-[minmax(0,1fr)_320px]"}`}>
        <div className="flex min-w-0 flex-col">
          <FormSection title="Basics" hint="How the plan appears to customers.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Plan name">
                <input
                  className={INPUT_CLS}
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="e.g. 6 Months"
                  maxLength={60}
                  autoFocus
                />
              </Field>
              {creating ? (
                <Field label="Plan code" hint="Permanent internal key - can't be changed later.">
                  <input
                    className={`${INPUT_CLS} font-mono uppercase`}
                    value={form.code}
                    onChange={(e) => {
                      setCodeTouched(true);
                      set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""));
                    }}
                    placeholder="MONTH_6"
                    maxLength={40}
                  />
                </Field>
              ) : (
                <Field label="Badge" hint="Optional ribbon, e.g. Best Value">
                  <input
                    className={INPUT_CLS}
                    value={form.highlight}
                    onChange={(e) => set("highlight", e.target.value)}
                    maxLength={30}
                    placeholder="None"
                  />
                </Field>
              )}
              <Field label="Short description" className="sm:col-span-2">
                <input
                  className={INPUT_CLS}
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                  maxLength={300}
                  placeholder="e.g. Best for swing traders who plan a quarter ahead"
                />
              </Field>
              {creating && (
                <Field label="Badge" hint="Optional ribbon, e.g. Best Value">
                  <input
                    className={INPUT_CLS}
                    value={form.highlight}
                    onChange={(e) => set("highlight", e.target.value)}
                    maxLength={30}
                    placeholder="None"
                  />
                </Field>
              )}
            </div>
          </FormSection>

          {!isTrial && (
            <FormSection title="Pricing & duration" hint="Prices are before GST. Tax is added at checkout from Settings.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="List price">
                  <Affix prefix="₹">
                    <input
                      className={INPUT_CLS}
                      inputMode="decimal"
                      value={form.price}
                      onChange={(e) => set("price", e.target.value)}
                      placeholder="0.00"
                      aria-invalid={form.price !== "" && pricePaise === null}
                    />
                  </Affix>
                </Field>
                <Field label="Plan discount" hint="Shown as a strike-through price.">
                  <Affix suffix="%">
                    <input
                      className={INPUT_CLS}
                      type="number"
                      min={0}
                      max={100}
                      value={form.discountPercent}
                      onChange={(e) => set("discountPercent", e.target.value)}
                    />
                  </Affix>
                </Field>
                <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 sm:col-span-2">
                  <span>Duration</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={days === preset ? BTN_PRIMARY : BTN_OUTLINE_SM}
                        onClick={() => set("durationDays", String(preset))}
                        aria-pressed={days === preset}
                      >
                        {durationLabel(preset)}
                      </button>
                    ))}
                    <div className="w-36">
                      <Affix suffix="days">
                        <input
                          className={INPUT_CLS}
                          type="number"
                          min={1}
                          max={3660}
                          value={form.durationDays}
                          onChange={(e) => set("durationDays", e.target.value)}
                          aria-label="Duration in days"
                        />
                      </Affix>
                    </div>
                  </div>
                </div>
              </div>
            </FormSection>
          )}

          <FormSection title="Features unlocked" hint="Premium tools a subscriber on this plan can use.">
            <div className="flex flex-wrap gap-2">
              {FEATURE_KEYS.map((key) => (
                <ChipCheck
                  key={key}
                  checked={form.features.includes(key)}
                  onChange={(on) => set("features", on ? [...form.features, key] : form.features.filter((f) => f !== key))}
                >
                  {FEATURE_NAMES[key]}
                </ChipCheck>
              ))}
            </div>
          </FormSection>

          <FormSection title="Visibility">
            <div className="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-start">
              <Field label="Display order" hint="Lower shows first.">
                <input
                  className={INPUT_CLS}
                  type="number"
                  min={0}
                  max={100}
                  value={form.displayOrder}
                  onChange={(e) => set("displayOrder", e.target.value)}
                />
              </Field>
              <div className="sm:mt-5">
                <Switch
                  checked={form.isActive}
                  onChange={(v) => set("isActive", v)}
                  label="Active"
                  hint="Shown on the pricing page and available at checkout."
                />
              </div>
            </div>
            {isTrial && (
              <p className="m-0 mt-2 text-xs text-slate-500 dark:text-slate-400">
                The trial is free and its length is set in <strong className="text-slate-800 dark:text-slate-200">Settings</strong>.
              </p>
            )}
          </FormSection>
        </div>

        {!isTrial && (
          <aside className="flex flex-col gap-4 lg:sticky lg:top-0 lg:self-start" aria-label="Customer preview">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Customer preview
            </span>
            {preview ? (
              <>
                <div className="pt-2">
                  <PlanCard plan={preview} preview />
                </div>
                <dl className="m-0 flex flex-col gap-2 rounded-2xl border border-slate-200 bg-[#f8fafd] px-4 py-3.5 text-xs dark:border-[#272c38] dark:bg-[#12151c]">
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">List price</dt>
                    <dd className="m-0 tabular-nums text-slate-800 dark:text-slate-200">{inrFromPaise(preview.basePaise)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Discount</dt>
                    <dd className="m-0 font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      − {inrFromPaise(preview.planDiscountPaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-0 border-t border-solid border-slate-200 pt-2 font-bold dark:border-[#272c38]">
                    <dt className="text-slate-900 dark:text-white">Customer price</dt>
                    <dd className="m-0 tabular-nums text-slate-950 dark:text-white">{inrFromPaise(preview.subtotalPaise)}</dd>
                  </div>
                  {perMonthPaise(preview) && (
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">Per month</dt>
                      <dd className="m-0 tabular-nums text-slate-700 dark:text-slate-300">{inrFromPaise(perMonthPaise(preview)!)}</dd>
                    </div>
                  )}
                </dl>
              </>
            ) : (
              <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-[#f8fafd] px-6 text-center dark:border-[#363d4d] dark:bg-[#12151c]">
                <Sparkles size={20} className="text-slate-400" aria-hidden />
                <p className="m-0 text-xs text-slate-500 dark:text-slate-400">
                  Enter a price and duration to see the card customers will see.
                </p>
              </div>
            )}
          </aside>
        )}
      </div>
    </Dialog>
  );
}

function AdminPlanCard({ plan, onEdit }: { plan: AdminPlanDto; onEdit: () => void }) {
  const price = customerPaise(plan.pricePaise, plan.discountPercent);
  const monthly = perMonthPaise({ durationDays: plan.durationDays, subtotalPaise: price });

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-2xl border transition ${
        plan.isActive
          ? "border-slate-300/90 bg-white shadow-sm dark:border-[#272c38] dark:bg-[#12151c]"
          : "border-slate-200 bg-slate-50/70 opacity-75 dark:border-[#222733] dark:bg-[#10131a]"
      } ${plan.highlight ? "border-t-[3px] border-t-[#2962ff] dark:border-t-[#2962ff]" : ""}`}
      aria-label={`${plan.name} (admin)`}
    >
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="m-0 truncate text-base font-extrabold text-slate-950 dark:text-white">{plan.name}</h3>
              {plan.highlight && (
                <StatusPill tone="blue">
                  <Sparkles size={10} aria-hidden /> {plan.highlight}
                </StatusPill>
              )}
            </div>
            <span className="mt-1 block font-mono text-[11px] font-bold text-slate-400 dark:text-slate-500">{plan.code}</span>
          </div>
          <StatusPill tone={plan.isActive ? "green" : "gray"} dot>
            {plan.isActive ? "Active" : "Hidden"}
          </StatusPill>
        </div>

        {plan.isTrial ? (
          <div>
            <div className="text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">Free</div>
            <p className="m-0 mt-1.5 text-xs text-slate-500 dark:text-slate-400">Trial length is set in Settings · once per account</p>
          </div>
        ) : (
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-white">
                {inrFromPaise(price)}
              </span>
              {plan.discountPercent > 0 && (
                <s className="text-sm tabular-nums text-slate-400 dark:text-slate-500">{inrFromPaise(plan.pricePaise)}</s>
              )}
            </div>
            <p className="m-0 mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {durationLabel(plan.durationDays)}
              {monthly ? ` · ${inrFromPaise(monthly)}/mo` : ""} · before GST
            </p>
          </div>
        )}

        {plan.description && (
          <p className="m-0 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{plan.description}</p>
        )}

        <div className="flex flex-wrap gap-1.5">
          {plan.features.map((key) => (
            <span
              key={key}
              className="rounded-lg border border-slate-200 bg-[#f4f7fc] px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-[#272c38] dark:bg-[#171b24] dark:text-slate-300"
            >
              {FEATURE_NAMES[key as FeatureKey] ?? key}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 border-0 border-t border-solid border-slate-200 bg-[#f8fafd] px-5 py-2.5 text-xs dark:border-[#272c38] dark:bg-[#141820]">
        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Duration</span>
          <strong className="font-bold text-slate-800 dark:text-slate-200">{plan.isTrial ? "Settings" : `${plan.durationDays}d`}</strong>
        </div>
        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Discount</span>
          <strong className="font-bold text-slate-800 dark:text-slate-200">{plan.discountPercent}%</strong>
        </div>
        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Order</span>
          <strong className="font-bold text-slate-800 dark:text-slate-200">#{plan.displayOrder}</strong>
        </div>
      </div>

      <div className="flex items-center justify-between border-0 border-t border-solid border-slate-200 px-5 py-3 dark:border-[#272c38]">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{plan.isTrial ? "Free trial plan" : "Paid plan"}</span>
        <button type="button" className={BTN_OUTLINE_SM} onClick={onEdit}>
          <Pencil size={12} aria-hidden /> Edit
        </button>
      </div>
    </article>
  );
}

function Plans() {
  const { data, isLoading, isError } = useGetAdminPlansQuery();
  const [editing, setEditing] = useState<AdminPlanDto | "new" | null>(null);
  const activePlans = data?.filter((plan) => plan.isActive).length ?? 0;
  const nextOrder = Math.min(100, Math.max(0, ...(data ?? []).map((plan) => plan.displayOrder)) + 1);
  const newPlan = (
    <button type="button" className={BTN_PRIMARY} onClick={() => setEditing("new")}>
      <Plus size={15} aria-hidden /> New plan
    </button>
  );

  return (
    <Panel
      icon={<Layers size={16} />}
      title="Plan catalogue"
      hint="The plans customers can buy. Changes apply to new purchases right away."
      actions={
        <>
          <CountBadge>
            <strong>{activePlans}</strong> of {data?.length ?? 0} active
          </CountBadge>
          {newPlan}
        </>
      }
    >
      <div className="p-5">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[320px] animate-pulse rounded-2xl bg-slate-200/80 dark:bg-[#222836]" />
            ))}
          </div>
        ) : isError ? (
          <Notice tone="error">Plans could not be loaded. Refresh the page and try again.</Notice>
        ) : !data?.length ? (
          <Empty
            icon={<Layers size={20} aria-hidden />}
            title="No plans yet"
            text="Create your first paid plan to open checkout."
            action={newPlan}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.map((plan) => (
              <AdminPlanCard key={plan.id} plan={plan} onEdit={() => setEditing(plan)} />
            ))}
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="flex min-h-[280px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-[#f8fafd] p-6 text-center transition hover:border-[#2962ff] hover:bg-blue-50/40 dark:border-[#363d4d] dark:bg-[#12151c] dark:hover:border-[#2962ff] dark:hover:bg-[#2962ff]/5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-[#2962ff] dark:bg-[#2962ff]/15 dark:text-blue-400">
                <Plus size={20} aria-hidden />
              </span>
              <strong className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">Add a plan</strong>
              <small className="max-w-[220px] text-xs text-slate-500 dark:text-slate-400">
                Set a price, duration and the features it unlocks.
              </small>
            </button>
          </div>
        )}
      </div>
      {editing && <PlanDialog plan={editing === "new" ? null : editing} nextOrder={nextOrder} onClose={() => setEditing(null)} />}
    </Panel>
  );
}

// --- Coupons & offers ---------------------------------------------------------------------------------------------------

type DiscountValue = { discountType: "PERCENT" | "FLAT"; discountValue: string; maxDiscount: string; planIds: string[] };

function DiscountFields({ value, onChange, plans }: { value: DiscountValue; onChange: (v: DiscountValue) => void; plans: AdminPlanDto[] }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Type">
          <select
            className={INPUT_CLS}
            value={value.discountType}
            onChange={(e) => onChange({ ...value, discountType: e.target.value as "PERCENT" | "FLAT" })}
          >
            <option value="PERCENT">Percentage</option>
            <option value="FLAT">Fixed amount</option>
          </select>
        </Field>
        <Field label="Discount">
          {value.discountType === "PERCENT" ? (
            <Affix suffix="%">
              <input
                className={INPUT_CLS}
                inputMode="numeric"
                value={value.discountValue}
                onChange={(e) => onChange({ ...value, discountValue: e.target.value })}
              />
            </Affix>
          ) : (
            <Affix prefix="₹">
              <input
                className={INPUT_CLS}
                inputMode="decimal"
                value={value.discountValue}
                onChange={(e) => onChange({ ...value, discountValue: e.target.value })}
              />
            </Affix>
          )}
        </Field>
        <Field label="Maximum discount" hint="Optional cap">
          <Affix prefix="₹">
            <input
              className={INPUT_CLS}
              inputMode="decimal"
              value={value.maxDiscount}
              onChange={(e) => onChange({ ...value, maxDiscount: e.target.value })}
              placeholder="No cap"
            />
          </Affix>
        </Field>
      </div>
      <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
        <span>Eligible plans</span>
        <span className="-mt-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">
          Leave all unticked to apply to every paid plan.
        </span>
        <div className="mt-1 flex flex-wrap gap-2">
          {plans
            .filter((p) => !p.isTrial)
            .map((plan) => (
              <ChipCheck
                key={plan.id}
                checked={value.planIds.includes(plan.id)}
                onChange={(on) =>
                  onChange({
                    ...value,
                    planIds: on ? [...value.planIds, plan.id] : value.planIds.filter((id) => id !== plan.id),
                  })
                }
              >
                {plan.name}
              </ChipCheck>
            ))}
        </div>
      </div>
    </div>
  );
}

const discountPayload = (v: DiscountValue) => {
  const discountValue = v.discountType === "PERCENT" ? Number(v.discountValue) : rupeesToPaise(v.discountValue);
  const maxDiscountPaise = v.maxDiscount.trim() ? rupeesToPaise(v.maxDiscount) : null;
  if (!discountValue || !Number.isInteger(discountValue) || discountValue < 1) throw new Error("Enter a valid discount");
  if (v.maxDiscount.trim() && maxDiscountPaise === null) throw new Error("Enter a valid maximum discount");
  return { discountType: v.discountType, discountValue, maxDiscountPaise, planIds: v.planIds };
};

const FormFooter = ({
  formId,
  busy,
  label,
  error,
  onClose,
}: {
  formId: string;
  busy: boolean;
  label: string;
  error: string | null;
  onClose: () => void;
}) => (
  <>
    {error && (
      <span className="mr-auto text-xs font-semibold text-rose-600 dark:text-rose-400" role="alert">
        {error}
      </span>
    )}
    <button type="button" className={BTN_OUTLINE} onClick={onClose} disabled={busy}>
      Cancel
    </button>
    <button type="submit" form={formId} className={BTN_PRIMARY} disabled={busy}>
      {busy ? "Saving…" : label}
    </button>
  </>
);

const discountFrom = (row: Pick<CouponDto, "discountType" | "discountValue" | "maxDiscountPaise" | "planIds">): DiscountValue => ({
  discountType: row.discountType,
  discountValue: row.discountType === "PERCENT" ? String(row.discountValue) : paiseToRupeesInput(row.discountValue),
  maxDiscount: paiseToRupeesInput(row.maxDiscountPaise),
  planIds: [...row.planIds],
});

/**
 * Only the fields an edit actually changes, so the audit log shows what the admin changed (dates compare to the minute
 * the field shows, plan lists ignore order). Empty when nothing changed.
 */
export function changedFields<T extends Record<string, unknown>>(original: Record<string, unknown>, next: T): Partial<T> {
  const same = (a: unknown, b: unknown) => {
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000");
    if (typeof a === "string" && typeof b === "string" && /^\d{4}-\d\d-\d\dT/.test(a) && /^\d{4}-\d\d-\d\dT/.test(b)) return Math.floor(Date.parse(a) / 60_000) === Math.floor(Date.parse(b) / 60_000); // the field holds minutes
    return (a ?? null) === (b ?? null);
  };
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(original[key], value))) as Partial<T>;
}

const wholeOrNull = (value: string, label: string) => {
  if (!value.trim()) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${label} must be a whole number of at least 1`);
  return n;
};

/** Create a coupon, or edit one (`coupon` given): everything but the code, which customers already have. */
function CouponForm({ plans, coupon = null, onClose }: { plans: AdminPlanDto[]; coupon?: CouponDto | null; onClose: () => void }) {
  const editing = coupon !== null;
  const [create, createState] = useCreateCouponMutation();
  const [update, updateState] = useUpdateCouponMutation();
  const busy = createState.isLoading || updateState.isLoading;
  const [discount, setDiscount] = useState<DiscountValue>(() =>
    coupon ? discountFrom(coupon) : { discountType: "PERCENT", discountValue: "10", maxDiscount: "", planIds: [] },
  );
  const [form, setForm] = useState(() => ({
    code: coupon?.code ?? "",
    description: coupon?.description ?? "",
    minOrder: paiseToRupeesInput(coupon?.minOrderPaise),
    startsAt: toLocalInput(coupon?.startsAt),
    endsAt: toLocalInput(coupon?.endsAt),
    totalUsageLimit: coupon?.totalUsageLimit ? String(coupon.totalUsageLimit) : "",
    perUserLimit: coupon ? (coupon.perUserLimit ? String(coupon.perUserLimit) : "") : "1",
    firstPurchaseOnly: coupon?.firstPurchaseOnly ?? false,
    stackable: coupon?.stackable ?? false,
    showInCheckout: coupon?.showInCheckout ?? false,
    isActive: coupon?.isActive ?? true,
  }));
  const [error, setError] = useState<string | null>(null);
  const used = coupon?.usedCount ?? 0;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      const minOrderPaise = form.minOrder.trim() ? rupeesToPaise(form.minOrder) : null;
      if (form.minOrder.trim() && minOrderPaise === null) throw new Error("Enter a valid minimum order");
      const startsAt = fromLocalInput(form.startsAt);
      const endsAt = fromLocalInput(form.endsAt);
      if (startsAt && endsAt && Date.parse(startsAt) >= Date.parse(endsAt)) throw new Error("The end must be after the start");
      const totalUsageLimit = wholeOrNull(form.totalUsageLimit, "Total uses");
      if (totalUsageLimit !== null && totalUsageLimit < used) throw new Error(`Already used ${used} times - total uses can't be lower`);
      const body = {
        description: form.description.trim() || null,
        ...discountPayload(discount),
        minOrderPaise,
        startsAt,
        endsAt,
        totalUsageLimit,
        perUserLimit: wholeOrNull(form.perUserLimit, "Uses per customer"),
        firstPurchaseOnly: form.firstPurchaseOnly,
        stackable: form.stackable,
        showInCheckout: form.showInCheckout,
        isActive: form.isActive,
      };
      if (!coupon) {
        await create({ code: form.code.trim().toUpperCase(), ...body }).unwrap();
      } else {
        const changes = changedFields(coupon as unknown as Record<string, unknown>, body);
        if (Object.keys(changes).length) await update({ id: coupon.id, ...changes }).unwrap();
      }
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <Dialog
      title={editing ? `Edit coupon ${coupon.code}` : "New coupon"}
      subtitle={editing ? `Used ${used} time${used === 1 ? "" : "s"} so far. Changes apply to checkouts from now on; past payments keep their price.` : "A code customers enter at checkout."}
      onClose={onClose}
      busy={busy}
      width={680}
      footer={<FormFooter formId="coupon-form" busy={busy} label={editing ? "Save changes" : "Create coupon"} error={error} onClose={onClose} />}
    >
      <form id="coupon-form" data-dashboard-themed="true" className="flex flex-col py-1 text-slate-900 dark:text-slate-100" onSubmit={(e) => void submit(e)}>
        <FormSection title="Code">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Coupon code" hint={editing ? "Can't be changed - customers already have it." : undefined}>
              <input
                className={`${editing ? LOCKED_INPUT_CLS : INPUT_CLS} font-mono uppercase`}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required={!editing}
                readOnly={editing}
                aria-readonly={editing}
                minLength={3}
                maxLength={40}
                placeholder="WELCOME10"
                autoFocus={!editing}
              />
            </Field>
            <Field label="Internal note">
              <input
                className={INPUT_CLS}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g. Newsletter launch"
              />
            </Field>
          </div>
        </FormSection>
        <FormSection title="Discount">
          <DiscountFields value={discount} onChange={setDiscount} plans={plans} />
        </FormSection>
        <FormSection title="Validity & limits" hint="Times are India time (IST).">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valid from" hint="Blank = now">
              <input className={INPUT_CLS} type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
            </Field>
            <Field label="Valid until" hint="Blank = no end">
              <input className={INPUT_CLS} type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
            </Field>
            <Field label="Total uses" hint={editing ? `Blank = unlimited · used ${used} so far` : "Blank = unlimited"}>
              <input className={INPUT_CLS} type="number" min={1} value={form.totalUsageLimit} onChange={(e) => setForm({ ...form, totalUsageLimit: e.target.value })} />
            </Field>
            <Field label="Uses per customer" hint="Blank = unlimited">
              <input className={INPUT_CLS} type="number" min={1} value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })} />
            </Field>
            <Field label="Minimum order" hint="Optional - on the plan price after its own discount" className="sm:col-span-2">
              <Affix prefix="₹">
                <input
                  className={INPUT_CLS}
                  inputMode="decimal"
                  value={form.minOrder}
                  onChange={(e) => setForm({ ...form, minOrder: e.target.value })}
                  placeholder="None"
                />
              </Affix>
            </Field>
          </div>
        </FormSection>
        <FormSection title="Rules">
          <div className="grid gap-3 sm:grid-cols-2">
            <Switch
              checked={form.firstPurchaseOnly}
              onChange={(v) => setForm({ ...form, firstPurchaseOnly: v })}
              label="First purchase only"
              hint="Only customers who have never paid."
            />
            <Switch
              checked={form.stackable}
              onChange={(v) => setForm({ ...form, stackable: v })}
              label="Combine with offers"
              hint="Can apply on top of an automatic offer."
            />
            <Switch
              checked={form.showInCheckout}
              onChange={(v) => setForm({ ...form, showInCheckout: v })}
              label="Show in checkout"
              hint="Listed for buyers to pick, with its conditions and savings - no code to type. Off = only people you give the code to."
            />
            <Switch
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
              label="Active"
              hint="Off = customers can't use this code."
            />
          </div>
        </FormSection>
      </form>
    </Dialog>
  );
}

/** Create an automatic offer, or edit one (`offer` given). */
function OfferForm({ plans, offer = null, onClose }: { plans: AdminPlanDto[]; offer?: OfferDto | null; onClose: () => void }) {
  const editing = offer !== null;
  const [create, createState] = useCreateOfferMutation();
  const [update, updateState] = useUpdateOfferMutation();
  const busy = createState.isLoading || updateState.isLoading;
  const [discount, setDiscount] = useState<DiscountValue>(() =>
    offer ? discountFrom(offer) : { discountType: "PERCENT", discountValue: "10", maxDiscount: "", planIds: [] },
  );
  const [form, setForm] = useState(() => ({
    name: offer?.name ?? "",
    description: offer?.description ?? "",
    startsAt: toLocalInput(offer?.startsAt),
    endsAt: toLocalInput(offer?.endsAt),
    firstPurchaseOnly: offer?.firstPurchaseOnly ?? false,
    stackableWithCoupons: offer?.stackableWithCoupons ?? false,
    isActive: offer?.isActive ?? true,
  }));
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      if (!form.startsAt || !form.endsAt) throw new Error("An offer needs a start and an end");
      const startsAt = fromLocalInput(form.startsAt)!;
      const endsAt = fromLocalInput(form.endsAt)!;
      if (Date.parse(startsAt) >= Date.parse(endsAt)) throw new Error("The end must be after the start");
      const body = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        ...discountPayload(discount),
        startsAt,
        endsAt,
        firstPurchaseOnly: form.firstPurchaseOnly,
        stackableWithCoupons: form.stackableWithCoupons,
        isActive: form.isActive,
      };
      if (!offer) {
        await create(body).unwrap();
      } else {
        const changes = changedFields(offer as unknown as Record<string, unknown>, body);
        if (Object.keys(changes).length) await update({ id: offer.id, ...changes }).unwrap();
      }
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <Dialog
      title={editing ? `Edit offer ${offer.name}` : "New automatic offer"}
      subtitle={editing ? "Changes apply to checkouts from now on; past payments keep their price." : "Applied at checkout without a code while it runs."}
      onClose={onClose}
      busy={busy}
      width={680}
      footer={<FormFooter formId="offer-form" busy={busy} label={editing ? "Save changes" : "Create offer"} error={error} onClose={onClose} />}
    >
      <form id="offer-form" data-dashboard-themed="true" className="flex flex-col py-1 text-slate-900 dark:text-slate-100" onSubmit={(e) => void submit(e)}>
        <FormSection title="Offer" hint="The name and description are shown on the pricing page.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <input
                className={INPUT_CLS}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                placeholder="e.g. Diwali sale"
                autoFocus={!editing}
              />
            </Field>
            <Field label="Description">
              <input
                className={INPUT_CLS}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g. 20% off every plan"
              />
            </Field>
          </div>
        </FormSection>
        <FormSection title="Discount">
          <DiscountFields value={discount} onChange={setDiscount} plans={plans} />
        </FormSection>
        <FormSection title="Schedule" hint="Times are India time (IST).">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts">
              <input className={INPUT_CLS} type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} required />
            </Field>
            <Field label="Ends">
              <input className={INPUT_CLS} type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} required />
            </Field>
          </div>
        </FormSection>
        <FormSection title="Rules">
          <div className="grid gap-3 sm:grid-cols-2">
            <Switch
              checked={form.firstPurchaseOnly}
              onChange={(v) => setForm({ ...form, firstPurchaseOnly: v })}
              label="First purchase only"
              hint="Only customers who have never paid."
            />
            <Switch
              checked={form.stackableWithCoupons}
              onChange={(v) => setForm({ ...form, stackableWithCoupons: v })}
              label="Combine with coupons"
              hint="Coupons can apply on top of this offer."
            />
            <Switch
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
              label="Active"
              hint="Off = the offer doesn't apply, even inside its dates."
            />
          </div>
        </FormSection>
      </form>
    </Dialog>
  );
}

const describeDiscount = (row: Pick<CouponDto, "discountType" | "discountValue" | "maxDiscountPaise">) =>
  row.discountType === "PERCENT" ? `${row.discountValue}% off` : `${inrFromPaise(row.discountValue)} off`;

const RuleTags = ({ tags }: { tags: Array<string | number | false | null | undefined> }) => {
  const list = tags.filter((tag): tag is string => typeof tag === "string" && tag.length > 0);
  return list.length ? (
    <div className="flex flex-wrap gap-1">
      {list.map((tag) => (
        <span
          key={tag}
          className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-[#363d4d] dark:bg-[#12151c] dark:text-slate-300"
        >
          {tag}
        </span>
      ))}
    </div>
  ) : (
    <span className="text-slate-400 dark:text-slate-500">—</span>
  );
};

/** A field shown but not editable (the code of an existing coupon). */
const LOCKED_INPUT_CLS = INPUT_CLS.replace("bg-white", "cursor-not-allowed bg-slate-100")
  .replace("text-slate-900", "text-slate-500")
  .replace("dark:bg-[#0f131a]", "dark:bg-[#171b24]")
  .replace("dark:text-slate-100", "dark:text-slate-400");

const ROW_ACTION =
  "inline-flex cursor-pointer items-center gap-1 rounded-lg border-0 bg-transparent px-2 py-1 text-xs font-bold text-[#2962ff] transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/15";

/** Status pill, quick activate/deactivate, and the edit button for a coupon or offer row. */
const RowActions = ({ active, onToggle, onEdit, name }: { active: boolean; onToggle: () => void; onEdit: () => void; name: string }) => (
  <div className="flex items-center justify-end gap-1.5">
    <StatusPill tone={active ? "green" : "gray"} dot>
      {active ? "Active" : "Inactive"}
    </StatusPill>
    <button type="button" className={ROW_ACTION} onClick={onToggle} aria-label={`${active ? "Deactivate" : "Activate"} ${name}`}>
      {active ? "Deactivate" : "Activate"}
    </button>
    <button type="button" className={ROW_ACTION} onClick={onEdit} aria-label={`Edit ${name}`}>
      <Pencil size={12} aria-hidden /> Edit
    </button>
  </div>
);

function CouponsAndOffers() {
  const { data: plans = [] } = useGetAdminPlansQuery();
  const { data: coupons, isLoading: couponsLoading } = useGetCouponsQuery();
  const { data: offers, isLoading: offersLoading } = useGetOffersQuery();
  const [updateCoupon] = useUpdateCouponMutation();
  const [updateOffer] = useUpdateOfferMutation();
  const [form, setForm] = useState<"coupon" | "offer" | { coupon: CouponDto } | { offer: OfferDto } | null>(null);
  const planNames = (ids: string[]) => (ids.length ? ids.map((id) => plans.find((p) => p.id === id)?.name ?? "?").join(", ") : "All paid plans");

  return (
    <div className="flex flex-col gap-5">
      <Panel
        icon={<Ticket size={16} />}
        title="Coupons"
        hint="Codes customers type at checkout."
        actions={
          <button type="button" className={BTN_PRIMARY} onClick={() => setForm("coupon")}>
            <Plus size={15} aria-hidden /> New coupon
          </button>
        }
      >
        {couponsLoading ? (
          <LoadingRows />
        ) : !coupons?.length ? (
          <Empty
            icon={<Ticket size={20} aria-hidden />}
            title="No coupons yet"
            text="Create a code for a campaign, partner or support goodwill."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                  <th className="px-5 py-3">Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Applies to</th>
                  <th className="px-4 py-3">Valid</th>
                  <th className="px-4 py-3 text-right">Used</th>
                  <th className="px-4 py-3">Rules</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((coupon) => (
                  <tr
                    key={coupon.id}
                    className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 hover:bg-slate-50/70 dark:border-[#272c38]/75 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-3">
                      <span className="font-mono font-bold text-slate-950 dark:text-white">{coupon.code}</span>
                      {coupon.description && <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">{coupon.description}</span>}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {describeDiscount(coupon)}
                      {coupon.maxDiscountPaise && (
                        <span className="mt-0.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          max {inrFromPaise(coupon.maxDiscountPaise)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{planNames(coupon.planIds)}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                      {coupon.startsAt ? istDate(coupon.startsAt) : "Now"} → {coupon.endsAt ? istDate(coupon.endsAt) : "No end"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {coupon.usedCount}
                      <span className="text-slate-400 dark:text-slate-500">
                        {coupon.totalUsageLimit ? ` / ${coupon.totalUsageLimit}` : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <RuleTags
                        tags={[
                          coupon.firstPurchaseOnly && "First purchase",
                          coupon.stackable && "Stackable",
                          coupon.showInCheckout && "Shown at checkout",
                          coupon.perUserLimit && `${coupon.perUserLimit} per user`,
                          coupon.minOrderPaise && `Min ${inrFromPaise(coupon.minOrderPaise)}`,
                        ]}
                      />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <RowActions
                        name={`coupon ${coupon.code}`}
                        active={coupon.isActive}
                        onToggle={() => void updateCoupon({ id: coupon.id, isActive: !coupon.isActive })}
                        onEdit={() => setForm({ coupon })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        icon={<Gift size={16} />}
        title="Automatic offers"
        hint="Time-boxed discounts applied without a code."
        actions={
          <button type="button" className={BTN_PRIMARY} onClick={() => setForm("offer")}>
            <Plus size={15} aria-hidden /> New offer
          </button>
        }
      >
        {offersLoading ? (
          <LoadingRows />
        ) : !offers?.length ? (
          <Empty
            icon={<Gift size={20} aria-hidden />}
            title="No offers yet"
            text="Run a sale for a festival or launch - it shows on the pricing page while live."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                  <th className="px-5 py-3">Offer</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Applies to</th>
                  <th className="px-4 py-3">Runs</th>
                  <th className="px-4 py-3">Rules</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((offer: OfferDto) => (
                  <tr
                    key={offer.id}
                    className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 hover:bg-slate-50/70 dark:border-[#272c38]/75 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-3">
                      <span className="font-bold text-slate-950 dark:text-white">{offer.name}</span>
                      {offer.description && <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">{offer.description}</span>}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {describeDiscount(offer)}
                      {offer.maxDiscountPaise && (
                        <span className="mt-0.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          max {inrFromPaise(offer.maxDiscountPaise)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{planNames(offer.planIds)}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                      {istDateTime(offer.startsAt)}
                      <span className="mt-0.5 block text-[11px] text-slate-400 dark:text-slate-500">→ {istDateTime(offer.endsAt)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <RuleTags
                        tags={[offer.firstPurchaseOnly && "First purchase", offer.stackableWithCoupons && "Stacks with coupons"]}
                      />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <RowActions
                        name={`offer ${offer.name}`}
                        active={offer.isActive}
                        onToggle={() => void updateOffer({ id: offer.id, isActive: !offer.isActive })}
                        onEdit={() => setForm({ offer })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {form === "coupon" && <CouponForm plans={plans} onClose={() => setForm(null)} />}
      {form === "offer" && <OfferForm plans={plans} onClose={() => setForm(null)} />}
      {typeof form === "object" && form && "coupon" in form && <CouponForm key={form.coupon.id} plans={plans} coupon={form.coupon} onClose={() => setForm(null)} />}
      {typeof form === "object" && form && "offer" in form && <OfferForm key={form.offer.id} plans={plans} offer={form.offer} onClose={() => setForm(null)} />}
    </div>
  );
}

// --- Users ------------------------------------------------------------------------------------------------------------------

const MiniTable = ({ head, children, empty }: { head: string[]; children: ReactNode; empty: string | null }) => (
  <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-[#272c38]">
    {empty ? (
      <p className="m-0 bg-[#f8fafd] px-4 py-5 text-center text-xs text-slate-500 dark:bg-[#12151c] dark:text-slate-400">{empty}</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-0 border-b border-solid border-slate-200 bg-[#f4f7fc] text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#141820] dark:text-slate-400">
              {head.map((h, i) => (
                <th key={i} className={`px-3.5 py-2.5 ${h.startsWith("#") ? "text-right" : ""}`}>
                  {h.replace(/^#/, "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 dark:divide-[#272c38]/80">{children}</tbody>
        </table>
      </div>
    )}
  </div>
);

function UserDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = useGetSubscriptionUserQuery(id);
  const { data: plans = [] } = useGetAdminPlansQuery();
  const [grant, grantState] = useGrantAccessMutation();
  const [extend, extendState] = useExtendAccessMutation();
  const [revoke, revokeState] = useRevokeAccessMutation();
  const [action, setAction] = useState({ planId: "", days: "30", reason: "" });
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const busy = grantState.isLoading || extendState.isLoading || revokeState.isLoading;
  const paidPlans = plans.filter((p) => !p.isTrial);
  const run = async (kind: "grant" | "extend" | "revoke") => {
    setMessage(null);
    if (action.reason.trim().length < 3) return setMessage({ text: "Give a reason - it goes in the audit log.", tone: "error" });
    try {
      if (kind === "grant")
        await grant({ id, planId: action.planId || paidPlans[0]?.id || "", days: Number(action.days), reason: action.reason }).unwrap();
      if (kind === "extend") await extend({ id, days: Number(action.days), reason: action.reason }).unwrap();
      if (kind === "revoke") await revoke({ id, reason: action.reason }).unwrap();
      setMessage({ text: "Done - recorded in the audit log.", tone: "ok" });
    } catch (e) {
      setMessage({ text: errorText(e), tone: "error" });
    }
  };
  return (
    <Dialog
      title={data ? data.user.name || data.user.email : "Subscriber"}
      subtitle={data ? `${data.user.email} · joined ${istDate(data.user.createdAt)}` : undefined}
      onClose={onClose}
      busy={busy}
      width={880}
    >
      {!data ? (
        <LoadingRows rows={5} />
      ) : (
        <div data-dashboard-themed="true" className="flex flex-col gap-6 py-1 text-slate-900 dark:text-slate-100">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              [
                "Access",
                <StatusPill key="s" tone={SUBSCRIPTION_TONE[data.access.status] ?? "gray"} dot>
                  {SUBSCRIPTION_LABEL[data.access.status]}
                </StatusPill>,
              ],
              ["Plan", data.access.planName ?? "—"],
              ["Ends", data.access.endsAt ? istDate(data.access.endsAt) : "—"],
              ["Days left", data.access.active ? data.access.daysLeft : "—"],
            ].map(([label, value]) => (
              <div
                key={label as string}
                className="rounded-2xl border border-slate-200 bg-[#f8fafd] px-4 py-3 dark:border-[#272c38] dark:bg-[#12151c]"
              >
                <span className="block text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">{label}</span>
                <strong className="mt-1.5 block text-sm font-bold text-slate-950 dark:text-white">{value}</strong>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-[#f8fafd] p-5 dark:border-[#272c38] dark:bg-[#12151c]">
            <h4 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Manage access</h4>
            <p className="m-0 mt-1 text-xs text-slate-500 dark:text-slate-400">
              Every change is logged with your account and the reason below.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_120px_2fr]">
              <Field label="Plan (for a grant)">
                <select className={INPUT_CLS} value={action.planId} onChange={(e) => setAction({ ...action, planId: e.target.value })}>
                  {paidPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Days">
                <input
                  className={INPUT_CLS}
                  type="number"
                  min={1}
                  value={action.days}
                  onChange={(e) => setAction({ ...action, days: e.target.value })}
                />
              </Field>
              <Field label="Reason (audited)">
                <input
                  className={INPUT_CLS}
                  value={action.reason}
                  onChange={(e) => setAction({ ...action, reason: e.target.value })}
                  placeholder="e.g. support goodwill, outage credit"
                />
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={() => void run("grant")}>
                Grant plan
              </button>
              <button
                type="button"
                className={BTN_OUTLINE_SM}
                disabled={busy || !data.access.active}
                onClick={() => void run("extend")}
              >
                Extend by {Number(action.days) || 0} days
              </button>
              <button
                type="button"
                className={`${BTN_DANGER_SM} ml-auto`}
                disabled={busy || !data.access.active}
                onClick={() => void run("revoke")}
              >
                Revoke access now
              </button>
            </div>
            {message && (
              <div className="mt-3">
                <Notice tone={message.tone}>{message.text}</Notice>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h4 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Subscription history</h4>
            <MiniTable
              head={["Plan", "Status", "Source", "Period", "Note"]}
              empty={data.periods.length ? null : "No subscription periods yet."}
            >
              {data.periods.map((p) => (
                <tr key={p.id}>
                  <td className="px-3.5 py-2.5 font-bold text-slate-900 dark:text-white">{p.planName}</td>
                  <td className="px-3.5 py-2.5">
                    <StatusPill tone={SUBSCRIPTION_TONE[p.status] ?? "gray"}>{SUBSCRIPTION_LABEL[p.status] ?? p.status}</StatusPill>
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">{SOURCE_LABEL[p.source] ?? p.source}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                    {istDate(p.startAt)} → {istDate(p.endAt)}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">{p.cancelReason ?? "—"}</td>
                </tr>
              ))}
            </MiniTable>
          </section>

          <section className="flex flex-col gap-3">
            <h4 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Payments</h4>
            <MiniTable head={["Date", "Plan", "#Amount", "Status", "Reference"]} empty={data.payments.length ? null : "No payments."}>
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap px-3.5 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                    {istDateTime(p.paidAt ?? p.createdAt)}
                  </td>
                  <td className="px-3.5 py-2.5 font-medium text-slate-800 dark:text-slate-200">{p.planName}</td>
                  <td className="px-3.5 py-2.5 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                    {inrFromPaise(p.amountPaise)}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <StatusPill tone={PAYMENT_TONE[p.status] ?? "gray"}>{PAYMENT_LABEL[p.status] ?? p.status}</StatusPill>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-300">{p.receiptNumber ?? p.failureReason ?? "—"}</td>
                </tr>
              ))}
            </MiniTable>
          </section>

          <section className="flex flex-col gap-3">
            <h4 className="m-0 text-sm font-extrabold text-slate-950 dark:text-white">Audit log</h4>
            {data.audit.length === 0 ? (
              <p className="m-0 rounded-2xl border border-slate-200 bg-[#f8fafd] px-4 py-5 text-center text-xs text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                No entries.
              </p>
            ) : (
              <ol className="m-0 flex list-none flex-col rounded-2xl border border-slate-200 bg-[#f8fafd] p-0 dark:border-[#272c38] dark:bg-[#12151c]">
                {data.audit.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between gap-4 border-0 border-b border-solid border-slate-200/80 px-4 py-3 text-xs last:border-b-0 dark:border-[#272c38]"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#2962ff]" aria-hidden />
                      <strong className="font-bold text-slate-950 dark:text-white">{humanize(a.action)}</strong>
                      <span className="text-slate-500 dark:text-slate-400">
                        by {a.actorId === data.user.id ? "the user" : a.actorId ?? "system"}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400 dark:text-slate-500">{istDateTime(a.createdAt)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}

function Users() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const { data, isFetching, isError } = useSearchSubscriptionUsersQuery(search);
  const counts = useMemo(() => {
    const by = (status: string) => data?.filter((user) => user.access.status === status).length ?? 0;
    return [
      ["Active", by("ACTIVE"), "green"],
      ["Trial", by("TRIAL"), "blue"],
      ["Expired", by("EXPIRED"), "amber"],
      ["No access", by("NONE"), "gray"],
    ] as const;
  }, [data]);

  return (
    <Panel
      icon={<UsersIcon size={16} />}
      title="Subscribers"
      hint="Find a customer to see their history or grant, extend and revoke access."
    >
      <form
        className="flex flex-wrap items-center gap-3 border-0 border-b border-solid border-slate-200 bg-[#f8fafd] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#12151c]"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <div className="relative min-w-[240px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className={`${INPUT_CLS} pl-9`}
            placeholder="Search by email or name"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search users"
          />
        </div>
        <button type="submit" className={BTN_OUTLINE}>
          Search
        </button>
        <div className="flex flex-wrap gap-2" aria-label="Access mix in these results">
          {counts.map(([label, count, tone]) => (
            <StatusPill key={label} tone={tone}>
              {label} · {count}
            </StatusPill>
          ))}
        </div>
      </form>

      {isError && (
        <div className="px-5 pt-4">
          <Notice tone="error">Could not load subscription records. Try the search again.</Notice>
        </div>
      )}
      {isFetching && !data ? (
        <LoadingRows />
      ) : !isError && data?.length === 0 ? (
        <Empty
          icon={<UsersIcon size={20} aria-hidden />}
          title="No matching users"
          text="Try another name or email address."
        />
      ) : (
        <div className={`overflow-x-auto transition-opacity ${isFetching ? "opacity-60" : ""}`} aria-busy={isFetching}>
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                <th className="px-5 py-3">User</th>
                <th className="px-4 py-3">Access</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Ends</th>
                <th className="px-4 py-3 text-right">Remaining</th>
                <th className="px-5 py-3 text-right" />
              </tr>
            </thead>
            <tbody>
              {data?.map((user) => (
                <tr
                  key={user.id}
                  className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 hover:bg-slate-50/70 dark:border-[#272c38]/75 dark:hover:bg-white/[0.02]"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-xs font-extrabold uppercase text-[#2962ff] dark:bg-[#2962ff]/15 dark:text-blue-300"
                        aria-hidden
                      >
                        {initials(user.name, user.email)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-bold text-slate-950 dark:text-white">{user.name || user.email}</span>
                        {user.name && <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">{user.email}</span>}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill tone={SUBSCRIPTION_TONE[user.access.status] ?? "gray"} dot>
                      {SUBSCRIPTION_LABEL[user.access.status]}
                    </StatusPill>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">
                    {user.access.planName ?? <span className="text-slate-400 dark:text-slate-500">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                    {user.access.endsAt ? istDate(user.access.endsAt) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {user.access.active ? `${user.access.daysLeft} days` : <span className="text-slate-400 dark:text-slate-500">—</span>}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button type="button" className={BTN_OUTLINE_SM} onClick={() => setOpen(user.id)}>
                      Manage <ArrowUpRight size={13} aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <UserDetail id={open} onClose={() => setOpen(null)} />}
    </Panel>
  );
}

// --- Payments ---------------------------------------------------------------------------------------------------------------

function Payments() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching } = useGetAdminPaymentsQuery({ status: status || undefined, q: search || undefined, page });
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 25));

  return (
    <Panel
      icon={<CreditCard size={16} />}
      title="Payments"
      hint="Every checkout attempt, with Razorpay references for reconciliation."
      actions={
        <CountBadge>
          <strong>{data?.total ?? 0}</strong> payments
        </CountBadge>
      }
    >
      <form
        className="flex flex-wrap items-center gap-3 border-0 border-b border-solid border-slate-200 bg-[#f8fafd] px-5 py-3.5 dark:border-[#272c38] dark:bg-[#12151c]"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
          setPage(1);
        }}
      >
        <select
          className={`${INPUT_CLS} w-auto min-w-[160px]`}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Payment status"
        >
          <option value="">All statuses</option>
          <option value="PAID">Paid</option>
          <option value="FAILED">Failed</option>
          <option value="CREATED">Not completed</option>
        </select>
        <div className="relative min-w-[240px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className={`${INPUT_CLS} pl-9`}
            placeholder="Email, order id, payment id or receipt no."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search payments"
          />
        </div>
        <button type="submit" className={BTN_OUTLINE}>
          Search
        </button>
      </form>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : !data?.items.length ? (
        <Empty
          icon={<CreditCard size={20} aria-hidden />}
          title="No payments found"
          text={search || status ? "Try a different filter or search." : "Payments will appear here as customers check out."}
        />
      ) : (
        <div className={`overflow-x-auto transition-opacity ${isFetching ? "opacity-60" : ""}`}>
          <table className="w-full min-w-[860px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-0 border-b border-solid border-slate-200 bg-slate-50/70 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3">Reference</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr
                  key={p.id}
                  className="border-0 border-b border-solid border-slate-200/80 last:border-b-0 hover:bg-slate-50/70 dark:border-[#272c38]/75 dark:hover:bg-white/[0.02]"
                >
                  <td className="whitespace-nowrap px-5 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                    {istDateTime(p.paidAt ?? p.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-bold text-slate-950 dark:text-white">{p.user.name || p.user.email}</span>
                    {p.user.name && <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">{p.user.email}</span>}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">{p.planName}</td>
                  <td className="px-4 py-3 text-right font-extrabold tabular-nums text-slate-950 dark:text-white">
                    {inrFromPaise(p.amountPaise)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill tone={PAYMENT_TONE[p.status] ?? "gray"}>{PAYMENT_LABEL[p.status] ?? p.status}</StatusPill>
                    {p.failureReason && (
                      <span className="mt-0.5 block max-w-[220px] truncate text-[11px] text-rose-600 dark:text-rose-400">
                        {p.failureReason}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 font-mono">
                    <span className="font-semibold text-slate-900 dark:text-slate-200">{p.receiptNumber ?? "—"}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                      {p.providerPaymentId ?? p.providerOrderId ?? ""}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-t border-solid border-slate-200 bg-[#f8fafd] px-5 py-3 text-xs text-slate-600 dark:border-[#272c38] dark:bg-[#12151c] dark:text-slate-400">
        <span>
          Page <strong className="text-slate-950 dark:text-white">{page}</strong> of {pages}
        </span>
        <div className="flex gap-2">
          <button type="button" className={BTN_OUTLINE_SM} disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={14} aria-hidden /> Previous
          </button>
          <button type="button" className={BTN_OUTLINE_SM} disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next <ChevronRight size={14} aria-hidden />
          </button>
        </div>
      </div>
    </Panel>
  );
}

// --- Settings ---------------------------------------------------------------------------------------------------------------

function SettingsForm({ settings }: { settings: SubscriptionSettingsDto }) {
  const [update, state] = useUpdateSubscriptionSettingsMutation();
  const [form, setForm] = useState({
    trialDays: String(settings.trialDays),
    taxPercent: String(settings.taxBps / 100),
    taxLabel: settings.taxLabel,
    allowStacking: settings.allowStacking,
    trialReminderDays: settings.trialReminderDays.join(", "),
    paidReminderDays: settings.paidReminderDays.join(", "),
    businessName: settings.businessName,
    businessGstin: settings.businessGstin ?? "",
  });
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    const taxMatch = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(form.taxPercent.trim());
    if (!taxMatch) return setMessage({ text: "Tax must be a percentage like 18 or 12.5", tone: "error" });
    const taxBps = Number(taxMatch[1]) * 100 + Number((taxMatch[2] ?? "").padEnd(2, "0"));
    try {
      await update({
        trialDays: Number(form.trialDays),
        taxBps,
        taxLabel: form.taxLabel,
        allowStacking: form.allowStacking,
        trialReminderDays: reminderDays(form.trialReminderDays),
        paidReminderDays: reminderDays(form.paidReminderDays),
        businessName: form.businessName,
        businessGstin: form.businessGstin || null,
      }).unwrap();
      setMessage({ text: "Settings saved.", tone: "ok" });
    } catch (e) {
      setMessage({ text: errorText(e), tone: "error" });
    }
  };
  return (
    <form className="flex max-w-5xl flex-col gap-5" onSubmit={(e) => void save(e)}>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Free trial" hint="Offered once per account.">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Trial length">
              <Affix suffix="days">
                <input
                  className={INPUT_CLS}
                  type="number"
                  min={1}
                  max={90}
                  value={form.trialDays}
                  onChange={(e) => setForm({ ...form, trialDays: e.target.value })}
                />
              </Affix>
            </Field>
            <Field label="Ending reminders" hint="Days before the trial ends, comma-separated - 0 = on the expiry date. E.g. 3, 1, 0">
              <input
                className={INPUT_CLS}
                value={form.trialReminderDays}
                onChange={(e) => setForm({ ...form, trialReminderDays: e.target.value })}
              />
            </Field>
          </div>
        </Panel>
        <Panel title="Renewal reminders" hint="Sent before a paid plan ends.">
          <div className="p-5">
            <Field label="Remind on these days before expiry" hint="Comma-separated, 0 = on the expiry date. E.g. 7, 3, 1. Each reminder links straight to renewing the same plan.">
              <input
                className={INPUT_CLS}
                value={form.paidReminderDays}
                onChange={(e) => setForm({ ...form, paidReminderDays: e.target.value })}
              />
            </Field>
          </div>
        </Panel>
        <Panel title="Tax" hint="Added on top of the plan price at checkout.">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Tax rate" hint="0 = no tax line">
              <Affix suffix="%">
                <input
                  className={INPUT_CLS}
                  inputMode="decimal"
                  value={form.taxPercent}
                  onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
                />
              </Affix>
            </Field>
            <Field label="Tax label" hint="Shown on checkout and receipts">
              <input className={INPUT_CLS} value={form.taxLabel} onChange={(e) => setForm({ ...form, taxLabel: e.target.value })} />
            </Field>
          </div>
        </Panel>
        <Panel title="Receipts" hint="Printed on every GST receipt.">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Business name">
              <input className={INPUT_CLS} value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
            </Field>
            <Field label="GSTIN" hint="Optional">
              <input
                className={`${INPUT_CLS} font-mono uppercase`}
                value={form.businessGstin}
                onChange={(e) => setForm({ ...form, businessGstin: e.target.value })}
              />
            </Field>
          </div>
        </Panel>
      </div>

      <Panel title="Discount stacking">
        <div className="p-5">
          <Switch
            checked={form.allowStacking}
            onChange={(v) => setForm({ ...form, allowStacking: v })}
            label="Allow a coupon to combine with an automatic offer"
            hint="Only applies to coupons and offers that also allow combining."
          />
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {message && (
          <div className="mr-auto">
            <Notice tone={message.tone}>{message.text}</Notice>
          </div>
        )}
        <button type="submit" className={BTN_PRIMARY} disabled={state.isLoading}>
          {state.isLoading && <Loader2 size={14} className="animate-spin" />}
          {state.isLoading ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}

function Settings() {
  const { data } = useGetSubscriptionSettingsQuery();
  return data ? (
    <SettingsForm settings={data} />
  ) : (
    <div className="grid max-w-5xl gap-5 lg:grid-cols-2" aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-44 animate-pulse rounded-[20px] border border-slate-200 bg-white dark:border-[#272c38] dark:bg-[#171b24]" />
      ))}
    </div>
  );
}

// --- Page shell -------------------------------------------------------------------------------------------------------------

/** Admin: subscriptions - overview, plans, coupons & offers, users, payments, settings. */
export function AdminSubscriptionsPage() {
  const { tab = "overview" } = useParams();
  const content: Record<string, ReactNode> = {
    overview: <Overview />,
    plans: <Plans />,
    coupons: <CouponsAndOffers />,
    users: <Users />,
    payments: <Payments />,
    settings: <Settings />,
  };
  const current = content[tab] ? tab : "overview";
  const currentTabMeta = TABS.find(([key]) => key === current) ?? TABS[0];

  return (
    <div
      data-dashboard-themed="true"
      className="admin-subscription-page min-h-full bg-[#eaeff7] pb-12 text-slate-900 transition-colors dark:bg-[#0f1115] dark:text-slate-100"
    >
      {/* ── TOP STATUS RIBBON ─────────────────────────────────────────────── */}
      <div className="border-0 border-b border-solid border-slate-300/90 bg-white px-4 py-2 text-xs text-slate-700 shadow-[0_1px_4px_rgba(15,23,42,0.04)] dark:border-[#272c38]/90 dark:bg-[#12151c] dark:text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
              Billing &amp; Entitlements
            </span>
            <span className="opacity-35">|</span>
            <span className="font-semibold">Section: {currentTabMeta[1]}</span>
          </div>
          <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-[#363d4d] dark:bg-[#171b24] dark:text-slate-300">
            INR · Razorpay Checkout
          </span>
        </div>
      </div>

      <div className="page admin-subscription-content flex flex-col gap-5 pt-5">
        {/* ── COMMAND HERO HEADER ─────────────────────────────────────────── */}
        <header className="admin-subscription-command">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-400">
            <CreditCard size={11} aria-hidden /> Administration · Billing
          </span>
          <h1 className="m-0 mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-[1.75rem]">
            Subscriptions
          </h1>
          <p className="m-0 mt-1 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Manage plans, subscriber access, payments and billing settings.
          </p>
        </header>

        {/* ── SEGMENTED TAB BAR ───────────────────────────────────────────── */}
        <nav
          className="admin-subscription-tabs inline-flex w-full flex-wrap items-center gap-1 self-start rounded-2xl border border-slate-300/90 bg-white p-1.5 shadow-sm dark:border-[#272c38] dark:bg-[#141820] sm:w-auto"
          aria-label="Subscription admin sections"
        >
          {TABS.map(([key, label, Icon]) => {
            const active = key === current;
            return (
              <NavLink
                key={key}
                to={`/admin/subscriptions/${key}`}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold no-underline transition ${
                  active
                    ? "bg-[#2962ff] text-white shadow-[0_4px_14px_-4px_rgba(41,98,255,0.6)]"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#1c212c] dark:hover:text-white"
                }`}
              >
                <Icon size={14} aria-hidden />
                <span>{label}</span>
              </NavLink>
            );
          })}
        </nav>

        {content[current]}
      </div>
    </div>
  );
}

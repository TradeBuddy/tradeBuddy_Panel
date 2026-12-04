import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useGetFuturesStatusQuery, type FuturesFeatureKey } from "../../api/futuresApi";

/** Renders its page only while the Futures module AND the given feature are on; otherwise sends the user away. */
export function FuturesGuard({ feature, children }: { feature: FuturesFeatureKey; children: ReactNode }) {
  const { data, isLoading } = useGetFuturesStatusQuery();
  if (isLoading) return <div className="page p-6"><p className="empty-state">Loading…</p></div>;
  if (!data?.enabled) return <Navigate to="/" replace />;
  if (!data.features[feature]) return <Navigate to="/futures" replace />;
  return <>{children}</>;
}

export const inr = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const rupees = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v < 0 ? "-" : ""}₹${Math.abs(Math.round(v)).toLocaleString("en-IN")}`);
export const pnlTone = (v: number | null | undefined) => (v === null || v === undefined || v === 0 ? "text-ink-muted" : v > 0 ? "text-profit" : "text-loss");
export const titleCase = (s: string) => s.split("_").map((w) => w[0] + w.slice(1).toLowerCase()).join(" ");

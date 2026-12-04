import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useGetPreferencesQuery } from "../../api/opportunityApi";
import type { UserPreferences } from "../../api/types";
import { settingsLoaded, type LocalSettingsState } from "./localSettingsSlice";

/** The account's saved preferences in the shape the app reads them (the Radar filters, alert toggles). */
export function localSettingsFrom(data: Pick<UserPreferences, "preferredMarkets" | "minConfidence" | "maxRisk" | "notifications">): LocalSettingsState {
  return {
    preferredMarkets: data.preferredMarkets,
    minConfidence: data.minConfidence,
    maxRisk: data.maxRisk === "CONSERVATIVE" ? "LOW" : data.maxRisk === "AGGRESSIVE" ? "HIGH" : "MODERATE",
    notifications: data.notifications,
  };
}

/**
 * Configurations are saved to the account, but each browser kept its own copy and only refreshed it on the
 * Configurations page - so a new device or browser ran the Radar (markets, model fit, risk) on stale defaults. This
 * loads the saved ones as soon as they arrive, on any page. Same cached request the navbar already makes - no extra call.
 */
export function useServerSettingsSync(): void {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth?.isAuthenticated);
  const { data } = useGetPreferencesQuery(undefined, { skip: !isAuthenticated });
  useEffect(() => {
    if (data) dispatch(settingsLoaded(localSettingsFrom(data)));
  }, [data, dispatch]);
}

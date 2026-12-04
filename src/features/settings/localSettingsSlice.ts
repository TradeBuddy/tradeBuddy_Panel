import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { NotificationPreferences, PreferredMarket } from "../../api/types";

export type { PreferredMarket } from "../../api/types";

export type NotificationPrefs = NotificationPreferences;

export interface LocalSettingsState {
  preferredMarkets: PreferredMarket[];
  minConfidence: number;
  maxRisk: "LOW" | "MODERATE" | "HIGH";
  notifications: NotificationPrefs;
}

const STORAGE_KEY = "tradebuddy.localSettings.v1";

const defaultState: LocalSettingsState = {
  preferredMarkets: ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX", "STOCKS"],
  minConfidence: 70,
  maxRisk: "MODERATE",
  notifications: {
    readyOpportunity: true,
    statusChanged: true,
    confidenceDropped: true,
    highEventRisk: true,
  },
};

function loadInitialState(): LocalSettingsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw);
    return { ...defaultState, ...parsed, notifications: { ...defaultState.notifications, ...parsed?.notifications } };
  } catch {
    return defaultState;
  }
}

function persist(state: LocalSettingsState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable (private browsing, quota) - settings just won't survive a reload.
  }
}

const localSettingsSlice = createSlice({
  name: "localSettings",
  initialState: loadInitialState(),
  reducers: {
    settingsLoaded: (_state, action: PayloadAction<LocalSettingsState>) => {
      persist(action.payload);
      return action.payload;
    },
    preferredMarketsChanged: (state, action: PayloadAction<PreferredMarket[]>) => {
      state.preferredMarkets = action.payload;
      persist(state);
    },
    minConfidenceChanged: (state, action: PayloadAction<number>) => {
      state.minConfidence = action.payload;
      persist(state);
    },
    maxRiskChanged: (state, action: PayloadAction<"LOW" | "MODERATE" | "HIGH">) => {
      state.maxRisk = action.payload;
      persist(state);
    },
    notificationToggled: (state, action: PayloadAction<keyof NotificationPrefs>) => {
      state.notifications[action.payload] = !state.notifications[action.payload];
      persist(state);
    },
  },
});

export const { settingsLoaded, preferredMarketsChanged, minConfidenceChanged, maxRiskChanged, notificationToggled } =
  localSettingsSlice.actions;
export default localSettingsSlice.reducer;

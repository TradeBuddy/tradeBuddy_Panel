import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { baseApi } from "../api/baseApi";
import authReducer from "../features/auth/authSlice";
import marketReducer from "../features/market/marketSlice";
import radarReducer from "../features/radar/radarSlice";
import localSettingsReducer from "../features/settings/localSettingsSlice";
import notificationsReducer from "../features/notifications/notificationsSlice";
import signalTimelineReducer, { TIMELINE_STORAGE_KEY } from "../features/radar/signalTimelineSlice";

export const store = configureStore({
  reducer: {
    [baseApi.reducerPath]: baseApi.reducer,
    auth: authReducer,
    market: marketReducer,
    radar: radarReducer,
    localSettings: localSettingsReducer,
    notifications: notificationsReducer,
    signalTimeline: signalTimelineReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
});

// Tracks tab focus / connectivity, so polls marked skipPollingIfUnfocused pause while the tab is hidden.
setupListeners(store.dispatch);

// Today's signal timeline survives a reload - saved at most once a second, and only when it changed.
let savedTimeline = store.getState().signalTimeline;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
store.subscribe(() => {
  const timeline = store.getState().signalTimeline;
  if (timeline === savedTimeline || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    savedTimeline = store.getState().signalTimeline;
    try {
      localStorage.setItem(TIMELINE_STORAGE_KEY, JSON.stringify(savedTimeline));
    } catch {
      // Storage full or blocked - the timeline still works for this visit.
    }
  }, 1000);
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { RadarSummaryDto, RankedOpportunityDto, StrategyType } from "../../api/types";
import { TRADABLE_INDICES } from "../../constants/watchlist";
import { RISK_ORDER, riskTierForStrategy } from "../../utils/risk";
import { structureKey } from "../lockedTrades/format";
import { radarSummaryReceived } from "./radarSlice";
import { legsText, theoreticalMax, verdictOf, type Verdict } from "./radarView";

/**
 * Today's signal timeline: every setup that turned Best or Ready, kept after it drops off the radar - when it
 * appeared, how long it lasted, and why it went - so a setup that qualified for a minute while you looked away
 * isn't missed. Fed by every live radar summary (the socket runs on every page), saved per viewer for the day.
 */

/** Missing this long (several scans) before it counts as gone - one scan's blip never ends an entry. */
export const ENDED_AFTER_MS = 15_000;
const MAX_ENTRIES = 200;
export const TIMELINE_STORAGE_KEY = "radar.signalTimeline.v1";

export interface TimelineEntry {
  /** Symbol, strategy and exact contracts - a new set of strikes is a new signal. */
  key: string;
  symbol: string;
  strategy: StrategyType;
  strategyLabel: string;
  legs: string;
  firstSeenAt: string;
  /** When it first read Best / turned Ready (null = never did). */
  bestAt: string | null;
  readyAt: string | null;
  lastSeenAt: string;
  live: boolean;
  /** Epoch ms it was first missing from the latest scans (null while present). */
  missingSince: number | null;
  endedAt: string | null;
  endReason: string | null;
  /** Times it came back after being gone. */
  returns: number;
  /** false until the viewer has looked at it - drives the "New" mark and the sidebar badge. */
  seen: boolean;
  verdict: Verdict;
  status: string;
  modelFit: number;
  maxLoss: number | null;
  maxProfit: number | null;
  openEnded: boolean;
  chance: number | null;
  edge: number | null;
}

export interface SignalTimelineState {
  /** IST trading day the entries belong to. */
  day: string;
  entries: TimelineEntry[];
}

const istDay = (ms: number) => new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
const keyOf = (opp: Pick<RankedOpportunityDto, "underlyingSymbol" | "strategy" | "legs">) => structureKey(opp.underlyingSymbol, opp.strategy, opp.legs);
const isReady = (opp: RankedOpportunityDto) => opp.status === "READY" && (opp.recommendationState ?? "QUALIFIED") === "QUALIFIED";

export function loadTimeline(now = Date.now()): SignalTimelineState {
  const empty = { day: istDay(now), entries: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(TIMELINE_STORAGE_KEY) ?? "null") as SignalTimelineState | null;
    return saved && saved.day === empty.day && Array.isArray(saved.entries) ? saved : empty;
  } catch {
    return empty;
  }
}

/** Why a live entry dropped off, read from the scan that ended it. */
function endReason(entry: TimelineEntry, summary: RadarSummaryDto): string {
  const same = summary.topOpportunities.find((opp) => keyOf(opp) === entry.key);
  if (same) {
    const { verdict } = verdictOf(same);
    return `Dropped to ${verdict === "BEST" ? "Best" : verdict === "GOOD" ? "Good" : "Weak"} · ${same.status === "READY" ? "Ready" : same.status.charAt(0) + same.status.slice(1).toLowerCase()}`;
  }
  const invalidated = summary.recentlyInvalidated?.find((row) => row.underlyingSymbol === entry.symbol && row.strategy === entry.strategy);
  if (invalidated) return invalidated.reason;
  if (summary.topOpportunities.some((opp) => opp.underlyingSymbol === entry.symbol && opp.strategy === entry.strategy)) return "Strikes re-selected - the new version is on the radar";
  const decision = summary.symbolDecisions?.find((row) => row.underlyingSymbol === entry.symbol);
  return decision ? `No longer qualifies: ${decision.noTradeReason ?? decision.reason}` : "No longer offered on the radar";
}

/** One summary's effect on the timeline (mutates the draft). `now` is the scan time, so it is deterministic. */
export function trackSignals(state: SignalTimelineState, summary: RadarSummaryDto, now: number): void {
  const day = istDay(now);
  if (state.day !== day) {
    state.day = day;
    state.entries = [];
  }
  // Nothing is read from a paused feed or a closed market - it would end every live entry at once.
  if (summary.isMarketOpen === false || summary.dataStatus === "STALE") return;
  const at = new Date(now).toISOString();
  const present = new Set<string>();

  for (const opp of summary.topOpportunities) {
    const { verdict } = verdictOf(opp);
    const ready = isReady(opp);
    if (verdict !== "BEST" && !ready) continue;
    const key = keyOf(opp);
    present.add(key);
    const numbers = {
      verdict,
      status: opp.status,
      modelFit: opp.confidenceScore,
      maxLoss: opp.maxLoss,
      maxProfit: opp.maxProfit,
      openEnded: theoreticalMax(opp),
      chance: opp.probabilityOfProfit,
      edge: opp.expectedEdge?.netEdge ?? null,
    };
    const entry = state.entries.find((row) => row.key === key);
    if (!entry) {
      state.entries.unshift({
        key, symbol: opp.underlyingSymbol, strategy: opp.strategy, strategyLabel: opp.strategyLabel, legs: legsText(opp),
        firstSeenAt: at, bestAt: verdict === "BEST" ? at : null, readyAt: ready ? at : null, lastSeenAt: at,
        live: true, missingSince: null, endedAt: null, endReason: null, returns: 0, seen: false, ...numbers,
      });
      continue;
    }
    if (!entry.live) {
      // Back after being gone - worth a fresh look.
      entry.live = true;
      entry.endedAt = null;
      entry.endReason = null;
      entry.returns += 1;
      entry.seen = false;
    }
    entry.lastSeenAt = at;
    entry.missingSince = null;
    entry.bestAt ??= verdict === "BEST" ? at : null;
    entry.readyAt ??= ready ? at : null;
    Object.assign(entry, numbers);
  }

  for (const entry of state.entries) {
    if (!entry.live || present.has(entry.key)) continue;
    entry.missingSince ??= now;
    if (now - entry.missingSince >= ENDED_AFTER_MS) {
      entry.live = false;
      entry.endedAt = new Date(entry.missingSince).toISOString();
      entry.endReason = endReason(entry, summary);
    }
  }
  if (state.entries.length > MAX_ENTRIES) state.entries = state.entries.slice(0, MAX_ENTRIES);
}

/** Whether an entry falls inside the viewer's radar settings - the timeline shows what their radar would. */
export function matchesSettings(entry: Pick<TimelineEntry, "symbol" | "strategy" | "modelFit">, settings: { minConfidence: number; maxRisk: string; preferredMarkets: string[] }): boolean {
  if (entry.modelFit < settings.minConfidence) return false;
  if (RISK_ORDER.indexOf(riskTierForStrategy(entry.strategy)) > RISK_ORDER.indexOf(settings.maxRisk as (typeof RISK_ORDER)[number])) return false;
  if (settings.preferredMarkets.length === 0) return true;
  const bucket = (TRADABLE_INDICES as string[]).includes(entry.symbol) ? entry.symbol : "STOCKS";
  return settings.preferredMarkets.includes(bucket);
}

const signalTimelineSlice = createSlice({
  name: "signalTimeline",
  initialState: loadTimeline,
  reducers: {
    timelineEntrySeen: (state, action: PayloadAction<string>) => {
      const entry = state.entries.find((row) => row.key === action.payload);
      if (entry) entry.seen = true;
    },
    timelineAllSeen: (state) => {
      for (const entry of state.entries) entry.seen = true;
    },
    /** Drops the entries that are gone; live ones stay. */
    timelineGoneCleared: (state) => {
      state.entries = state.entries.filter((entry) => entry.live);
    },
  },
  extraReducers: (builder) => {
    builder.addCase(radarSummaryReceived, (state, action) => {
      const now = Date.parse(action.payload.lastRecalculated);
      trackSignals(state, action.payload, Number.isFinite(now) ? now : Date.now());
    });
  },
});

export const { timelineEntrySeen, timelineAllSeen, timelineGoneCleared } = signalTimelineSlice.actions;
export default signalTimelineSlice.reducer;

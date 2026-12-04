import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { MultiTimeframeDto, TimeframeAnalysisDto } from "../../src/api/types";

const query = vi.fn();
vi.mock("../../src/api/radarApi", () => ({ useGetTimeframesQuery: (...args: unknown[]) => query(...args) }));
const { TraderRecommendation } = await import("../../src/components/TraderRecommendation");

const tf = (role: TimeframeAnalysisDto["role"], label: string, over: Partial<TimeframeAnalysisDto> = {}): TimeframeAnalysisDto => ({
  role,
  timeframe: role === "primary" ? "week" : role === "confirmation" ? "month" : "day",
  label,
  lastClosedAt: "2026-10-18T18:30:00.000Z",
  lastClosedEndsAt: null,
  closedBars: 120,
  lastClose: 25000,
  trend: "UP",
  strength: "MODERATE",
  trendScore: 0.45,
  adx: 24,
  momentum: "RISING",
  structure: "PULLBACK_UP",
  support: 24100,
  resistance: 26250,
  volatility: "NORMAL",
  atrPercent: 2.1,
  volume: null,
  signal: null,
  quality: { status: "OK", usable: true, issues: [], ageMinutes: 0, developing: false },
  reasons: [],
  ...over,
});

const read: MultiTimeframeDto = {
  traderType: "LONG_TERM_INVESTOR",
  traderLabel: "Long-Term Investor",
  horizon: "Months to years",
  profile: { primary: "week", confirmation: "month", entry: "day", entryStrategy: "maCross", entryConfirmBars: 1, confirmationConflict: "BLOCK" },
  timeframes: [
    tf("primary", "1W"),
    tf("confirmation", "1M", { strength: "STRONG" }),
    tf("entry", "1D", { trend: "DOWN", signal: { strategy: "maCross", strategyLabel: "MA Cross", side: "SELL", since: null, price: null, heldBars: 4, reason: null, forming: null } }),
  ],
  decision: {
    want: "UP",
    verdict: "WATCH",
    gate: "ENTRY",
    restriction: "TEMPORARY",
    bias: "BULLISH",
    alignment: "PARTIAL",
    score: 74,
    summary: "Trend fits, entry not confirmed: the 1D MA Cross is still SELL - waiting for it to turn BUY on a closed bar",
    supporting: ["1W: trend up (moderate) - trend score 0.45, ADX 24"],
    conflicting: ["1D is pulling back - a lower timeframe doesn't reverse the 1W trend"],
    confirmWhen: ["A closed 1D bar with MA Cross turning BUY"],
    invalidateWhen: ["A closed 1W bar below 24,100 (nearest 1W support)"],
    provisional: false,
  },
  asOf: "2026-10-27T10:30:00.000Z",
  profileProblem: null,
};

const renderCard = () => render(<MemoryRouter><TraderRecommendation symbol="NIFTY" /></MemoryRouter>);

describe("TraderRecommendation", () => {
  it("shows the verdict, each timeframe's role and read, and what would confirm or end it", () => {
    query.mockReturnValue({ data: read, isLoading: false, isError: false });
    renderCard();
    expect(screen.getByText("WATCH")).toBeInTheDocument();
    expect(screen.getByText(/For you · Long-Term Investor · Months to years/)).toBeInTheDocument();
    // The score, and that it ranks setups - it isn't a chance of profit (said on hover).
    expect(screen.getByText("74/100")).toHaveAttribute("title", expect.stringMatching(/not a chance of profit/));
    expect(screen.getByText("Up · moderate")).toBeInTheDocument();
    expect(screen.getByText("MA Cross SELL · held 4 closed bars")).toBeInTheDocument();
    expect(screen.getByText(/A timing wait - the trend view for your horizon is intact/)).toBeInTheDocument();
    expect(screen.getByText("A closed 1D bar with MA Cross turning BUY")).toBeInTheDocument();
    expect(screen.getByText("A closed 1W bar below 24,100 (nearest 1W support)")).toBeInTheDocument();
    expect(screen.getByText(/4h and faster: not used for a Long-Term Investor's trend/)).toBeInTheDocument();
    expect(screen.getByText(/Not investment advice/)).toBeInTheDocument();
    expect(query).toHaveBeenCalledWith("NIFTY", expect.objectContaining({ pollingInterval: 30_000 }));
  });

  it("asks for a trader type when none is set", () => {
    query.mockReturnValue({ data: null, isLoading: false, isError: false });
    renderCard();
    expect(screen.getByRole("link", { name: "Set your trader type" })).toHaveAttribute("href", "/preferences");
  });

  it("an unreadable timeframe says why, and the data verdict is not a forecast", () => {
    const stale = { status: "STALE" as const, usable: false, issues: ["Last closed 1D candle ended 900 trading minutes ago"], ageMinutes: 900, developing: false };
    query.mockReturnValue({
      data: { ...read, timeframes: [read.timeframes[0], read.timeframes[1], tf("entry", "1D", { trend: null, quality: stale })], decision: { ...read.decision, verdict: "AVOID", gate: "DATA", restriction: "HARD", summary: "No recommendation: entry 1D data is stale" } },
      isLoading: false,
      isError: false,
    });
    renderCard();
    expect(screen.getByText("AVOID")).toBeInTheDocument();
    expect(screen.getByText("Not read - candles behind")).toBeInTheDocument();
    expect(screen.getByText(/nothing is guessed in its place/)).toBeInTheDocument();
  });
});

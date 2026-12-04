import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

let notes: { items: unknown[]; unread: number } = { items: [], unread: 0 };
const markRead = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));
const sound = vi.fn();
vi.mock("../../../src/api/futuresApi", () => ({
  useGetFuturesStatusQuery: () => ({ data: { enabled: true, features: { FUTURES_RADAR_ENABLED: true } } }),
  useGetFuturesNotificationsQuery: () => ({ data: notes }),
  useMarkFuturesNotificationsReadMutation: () => [markRead, { isLoading: false }],
  useGetFuturesWatchesQuery: () => ({ data: [] }),
  useGetFuturesResearchQuery: () => ({ data: undefined }),
  useAddFuturesWatchMutation: () => [vi.fn(), { isLoading: false }],
  useRemoveFuturesWatchMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("../../../src/app/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { isAuthenticated: true } }) }));
vi.mock("../../../src/features/notifications/attention", () => ({ playAlertSound: (...a: unknown[]) => sound(...a) }));
const { FuturesAlertWatcher } = await import("../../../src/features/futures/FuturesAlerts");

const note = (id: string, o: Record<string, unknown> = {}) => ({ id, instrument: "NIFTY", profile: "SWING", fromStatus: "WATCH", toStatus: "RESEARCH", title: "NIFTY Swing: Research · paper only", message: "NIFTY BUY passed every live check...", createdAt: new Date().toISOString(), readAt: null, ...o });
const app = () => (
  <MemoryRouter initialEntries={["/holdings"]}>
    <Routes>
      <Route path="*" element={<FuturesAlertWatcher />} />
    </Routes>
  </MemoryRouter>
);

describe("Futures alert pop-ups (any page)", () => {
  it("never re-pops alerts already there on load; pops new ones with a sound; Dismiss marks them read", async () => {
    notes = { items: [note("old")], unread: 1 };
    const { rerender } = render(app());
    expect(screen.queryByRole("alert")).toBeNull(); // existing alerts aren't re-announced after a reload
    notes = { items: [note("new", { title: "NIFTY Swing: Ready to trade", toStatus: "READY" }), note("old")], unread: 2 };
    rerender(app());
    expect(screen.getByRole("alert")).toHaveTextContent("NIFTY Swing: Ready to trade");
    expect(sound).toHaveBeenCalledWith("notice");
    await userEvent.click(screen.getByRole("button", { name: /Dismiss/ }));
    expect(markRead).toHaveBeenCalledWith({ ids: ["new"] });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("session clock", async () => {
  const { sessionClockText } = await import("../../../src/features/futures/FuturesDecisionPanels");
  const at = (hhmm: string) => Date.parse(`2026-11-30T${hhmm}:00+05:30`);
  it("counts down to the close and the entry cutoffs (IST)", () => {
    expect(sessionClockText(at("12:50"))).toBe("Closes in 2h 40m · intraday entries 2h 10m more · swing entries 1h 10m more");
    expect(sessionClockText(at("14:30"))).toBe("Closes in 1h 0m · intraday entries 30m more · no new swing entries");
    expect(sessionClockText(at("15:40"))).toBe("Session over");
  });
});

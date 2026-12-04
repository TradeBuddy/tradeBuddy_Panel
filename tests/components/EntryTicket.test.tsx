import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { EntryTicket } from "../../src/components/EntryTicket";
import type { ExitPlanDto, StrategyLegDto } from "../../src/api/types";

const leg = (action: "BUY" | "SELL", strike: number, bid: number, ask: number) =>
  ({ action, optionType: "PE", strike, expiry: "2026-10-27", instrumentKey: `K${strike}`, symbol: `DRREDDY ${strike} PE`, ltp: (bid + ask) / 2, bid, ask, volume: 1, oi: 1, lotSize: 625 }) as StrategyLegDto;
const plan = { kind: "CREDIT", entryPerUnit: 4.85 } as ExitPlanDto;

describe("EntryTicket", () => {
  it("lists the orders hedge-first, with a mid limit, the worst price, and when to walk away", () => {
    render(<EntryTicket legs={[leg("SELL", 1180, 6.6, 7.0), leg("BUY", 1140, 1.6, 1.8)]} plan={plan} />);
    const ticket = screen.getByRole("region", { name: "How to place it" });
    const orders = within(ticket).getAllByRole("listitem").map((li) => li.textContent);
    expect(orders).toEqual(["BUY 625 × DRREDDY 1140 PE - limit ₹1.70, pay at most ₹1.80", "SELL 625 × DRREDDY 1180 PE - limit ₹6.80, accept at least ₹6.60"]);
    expect(ticket).toHaveTextContent("If you can't receive at least ₹4.35 per unit, skip it");
    expect(ticket).toHaveTextContent("Bought leg first");
  });
  it("shows nothing when a leg has no two-sided quote - never a made-up price", () => {
    const { container } = render(<EntryTicket legs={[leg("SELL", 1180, 6.6, 7.0), { ...leg("BUY", 1140, 1.6, 1.8), bid: null }]} plan={plan} />);
    expect(container).toBeEmptyDOMElement();
  });
});

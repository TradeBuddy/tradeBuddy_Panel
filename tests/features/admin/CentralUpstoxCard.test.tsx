import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { CentralSlotDto } from "../../../src/api/types";

const state = vi.hoisted(() => ({ slots: [] as CentralSlotDto[] }));
vi.mock("../../../src/api/connectionApi", () => {
  const noopMutation = () => [vi.fn(() => ({ unwrap: () => Promise.resolve() })), { isLoading: false, isError: false }];
  return {
  useGetCentralAccountsQuery: () => ({ data: state.slots, isLoading: false }),
  useLazyGetCentralLoginUrlQuery: () => [vi.fn(async () => ({ data: undefined })), { isFetching: false, isError: false }],
  useDisconnectCentralAccountMutation: noopMutation,
  useSaveCentralAppMutation: noopMutation,
  useRemoveCentralAppMutation: noopMutation,
  useGetUpstoxAppQuery: () => ({ data: undefined }),
  };
});

import { CentralUpstoxCard } from "../../../src/features/admin/CentralUpstoxCard";

function slot(n: 1 | 2 | 3, overrides: Partial<CentralSlotDto> = {}): CentralSlotDto {
  return {
    slot: n,
    status: "CONNECTED",
    usable: true,
    active: false,
    coolingDownUntil: null,
    connectedAt: null,
    tokenExpiresAt: null,
    upstoxAccount: `•CC${n}`,
    apiKey: null,
    lastFailureAt: null,
    lastFailureReason: null,
    ...overrides,
  };
}

const renderCard = (path = "/admin") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <CentralUpstoxCard dark={false} surfaceClass="" />
    </MemoryRouter>
  );

beforeEach(() => {
  state.slots = [slot(1, { active: true }), slot(2), slot(3, { status: "NOT_SET_UP", usable: false, upstoxAccount: null })];
});

describe("CentralUpstoxCard", () => {
  it("shows all three accounts and marks the one feeding live data", () => {
    renderCard();

    expect(screen.getByRole("heading", { name: "Live data is ON for all users" })).toBeTruthy();
    const primary = screen.getByLabelText("Central account 1");
    expect(within(primary).getByText("LIVE FEED")).toBeTruthy();
    expect(within(screen.getByLabelText("Central account 3")).getByText("Not set up")).toBeTruthy();
    expect(within(screen.getByLabelText("Central account 3")).getByRole("button", { name: "Connect" })).toBeTruthy();
  });

  it("says when the feed has failed over to a backup account", () => {
    state.slots = [slot(1, { status: "EXPIRED", usable: false, lastFailureReason: "Upstox rejected the access token", lastFailureAt: "2026-12-04T04:00:00Z" }), slot(2, { active: true }), slot(3)];
    renderCard();

    expect(screen.getByRole("heading", { name: /running on Backup 1 \(account 2\)/ })).toBeTruthy();
    expect(within(screen.getByLabelText("Central account 1")).getByRole("button", { name: "Reconnect" })).toBeTruthy();
    expect(screen.getByText(/Upstox rejected the access token/)).toBeTruthy();
  });

  it("says live data is off for everyone when no account works", () => {
    state.slots = [slot(1, { status: "EXPIRED", usable: false }), slot(2, { status: "DISCONNECTED", usable: false }), slot(3, { status: "NOT_SET_UP", usable: false })];
    renderCard();

    expect(screen.getByRole("heading", { name: /OFF for all users/ })).toBeTruthy();
  });

  it("shows the Upstox login error the callback sent back", () => {
    renderCard("/admin?upstox_error=That%20Upstox%20account%20is%20already%20central%20account%201");

    expect(screen.getByRole("alert").textContent).toMatch(/already central account 1/);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({ acknowledge: vi.fn(), dispatch: vi.fn() }));
vi.mock("../../src/app/hooks", () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: (pick: (s: unknown) => unknown) => pick({ auth: { isAuthenticated: true, riskAcknowledged: false } }),
}));
vi.mock("../../src/api/authApi", () => ({ useAcknowledgeRiskMutation: () => [mocks.acknowledge, { isLoading: false }] }));
vi.mock("../../src/features/theme/ThemeProvider", () => ({ useAppTheme: () => ({ dark: true }) }));

import { RiskDisclaimerGate } from "../../src/components/RiskDisclaimerGate";

const renderGate = () =>
  render(
    <MemoryRouter initialEntries={["/onboarding/welcome"]}>
      <RiskDisclaimerGate />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.acknowledge.mockReturnValue({ unwrap: () => Promise.resolve() });
});

describe("RiskDisclaimerGate", () => {
  it("presents TradeBuddy as education and research only - no advice, no real trades", () => {
    renderGate();

    expect(screen.getByRole("heading", { name: "Education & research platform" })).toBeTruthy();
    expect(screen.getByText("We never place trades for you")).toBeTruthy();
    expect(screen.getByText(/not investment advice/)).toBeTruthy();
  });

  it("can't be accepted until the box is ticked, then records the acknowledgement", async () => {
    renderGate();
    const button = screen.getByRole("button", { name: "Agree and continue" });
    expect(button).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox"));
    expect(button).not.toBeDisabled();
    await userEvent.click(button);

    expect(mocks.acknowledge).toHaveBeenCalledTimes(1);
    expect(mocks.dispatch).toHaveBeenCalled();
  });
});

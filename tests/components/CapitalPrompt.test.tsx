import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ update: vi.fn(), prefs: undefined as unknown, setup: "COMPLETED", auth: { isAuthenticated: true, riskAcknowledged: true } }));
vi.mock("../../src/api/opportunityApi", () => ({
  useGetPreferencesQuery: (_: unknown, o: { skip: boolean }) => ({ data: o.skip ? undefined : m.prefs }),
  useUpdatePreferencesMutation: () => [m.update, { isLoading: false, isError: false }],
}));
vi.mock("../../src/api/onboardingApi", () => ({ useGetOnboardingStateQuery: () => ({ data: { onboardingStatus: m.setup } }) }));
vi.mock("../../src/app/hooks", () => ({ useAppSelector: (pick: (s: unknown) => unknown) => pick({ auth: m.auth }) }));
vi.mock("../../src/features/theme/ThemeProvider", () => ({ useAppTheme: () => ({ dark: false }) }));
import { CapitalPrompt } from "../../src/components/CapitalPrompt";

const show = (path = "/") => render(<MemoryRouter initialEntries={[path]}><CapitalPrompt /></MemoryRouter>);

beforeEach(() => {
  sessionStorage.clear();
  m.update.mockReset().mockReturnValue({ unwrap: () => Promise.resolve() });
  m.prefs = { accountCapital: null };
  m.setup = "COMPLETED";
});

describe("CapitalPrompt", () => {
  it("asks an existing account without capital, and saves only the capital", async () => {
    show();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "₹1 lakh" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(m.update).toHaveBeenCalledWith({ accountCapital: 100_000 });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("Later keeps it away for this visit", async () => {
    const view = show();
    await userEvent.click(screen.getByRole("button", { name: "Later" }));
    view.unmount();
    show("/radar");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(m.update).not.toHaveBeenCalled();
  });
  it("stays quiet when capital is set, setup isn't finished, on Preferences, or before preferences load", () => {
    m.prefs = { accountCapital: 500_000 };
    show().unmount();
    m.prefs = undefined;
    show().unmount();
    m.prefs = { accountCapital: null };
    show("/preferences").unmount();
    m.setup = "IN_PROGRESS";
    show();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

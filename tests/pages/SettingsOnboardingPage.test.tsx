import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  complete: vi.fn(),
  saveSelection: vi.fn(),
  selection: { mode: "ALL", instrumentKeys: [] as string[], symbols: [] as string[], updatedAt: null },
  universe: [
    { instrumentKey: "IDX|NIFTY", symbol: "NIFTY", name: "Nifty 50", kind: "INDEX" },
    { instrumentKey: "IDX|BANKNIFTY", symbol: "BANKNIFTY", name: "Nifty Bank", kind: "INDEX" },
    { instrumentKey: "EQ|TCS", symbol: "TCS", name: "Tata Consultancy Services", kind: "STOCK" },
    { instrumentKey: "EQ|INFY", symbol: "INFY", name: "Infosys", kind: "STOCK" },
    { instrumentKey: "EQ|RELIANCE", symbol: "RELIANCE", name: "Reliance Industries", kind: "STOCK" },
  ],
  dispatch: vi.fn(),
  settings: {
    preferredMarkets: ["NIFTY"] as string[],
    minConfidence: 70,
    maxRisk: "MODERATE",
    notifications: { readyOpportunity: true, statusChanged: false, confidenceDropped: true, highEventRisk: false },
  },
}));
vi.mock("../../src/api/opportunityApi", () => ({
  useGetPreferencesQuery: () => ({ data: undefined }),
  useUpdatePreferencesMutation: () => [mocks.update, { isLoading: false, isError: false }],
}));
vi.mock("../../src/api/onboardingApi", () => ({
  useGetOnboardingStrategiesQuery: () => ({ data: [], isLoading: false, isError: false }),
  useCompleteSettingsMutation: () => [mocks.complete, { isLoading: false, isError: false }],
}));
vi.mock("../../src/app/hooks", () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: (pick: (s: unknown) => unknown) => pick({ localSettings: mocks.settings }),
}));
vi.mock("../../src/api/radarApi", () => ({
  useGetRadarUniverseQuery: () => ({ data: mocks.universe, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("../../src/features/radar/useRadarSelection", () => ({
  useRadarSelection: () => ({ selection: mocks.selection, save: mocks.saveSelection, saving: false }),
}));
vi.mock("../../src/features/theme/ThemeProvider", () => ({ useAppTheme: () => ({ dark: true }) }));
vi.mock("../../src/pages/onboarding/OnboardingShell", () => ({ OnboardingShell: ({ children }: { children: unknown }) => children }));

import { SettingsOnboardingPage } from "../../src/pages/onboarding/SettingsOnboardingPage";

const renderPage = () =>
  render(
    <MemoryRouter>
      <SettingsOnboardingPage />
    </MemoryRouter>
  );

const summary = () => within(screen.getByRole("heading", { name: "Your setup" }).parentElement as HTMLElement);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.update.mockReturnValue({ unwrap: () => Promise.resolve() });
  mocks.complete.mockReturnValue({ unwrap: () => Promise.resolve() });
  mocks.saveSelection.mockResolvedValue(undefined);
  mocks.settings.preferredMarkets = ["NIFTY"];
});

describe("SettingsOnboardingPage", () => {
  it("shows the stepped sections and a live summary of the choices", async () => {
    renderPage();
    for (const [step, name] of [
      [/1\. Style/, "Your trading style"],
      [/2\. Risk/, "Risk profile"],
      [/3\. Capital/, "How much money do you trade with?"],
      [/4\. Markets/, "Markets & filters"],
      [/5\. Alerts/, "Alerts"],
    ] as const) {
      await userEvent.click(screen.getByRole("button", { name: step }));
      expect(screen.getByRole("heading", { name })).toBeTruthy();
    }
    await userEvent.click(screen.getByRole("button", { name: /1\. Style/ }));
    expect(summary().getByText("Not chosen yet")).toBeTruthy();
    expect(summary().getByText("2 of 4 on")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /Swing Trader/ }));
    expect(summary().getByText("Swing Trader")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Swing Trader/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("asks the capital: typed or picked, shown in words, saved with the rest; too little is refused", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /3\. Capital/ }));
    const box = screen.getByRole("textbox", { name: "Trading capital" });
    await userEvent.type(box, "500");
    expect(screen.getByText("Enter at least ₹1,000.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Continue/ })).toBeDisabled();
    await userEvent.type(box, "000");
    expect(box).toHaveValue("5,00,000");
    expect(summary().getByText("₹5 lakh")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /5\. Alerts/ }));
    await userEvent.click(screen.getByRole("button", { name: /Save & finish setup/ }));
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ accountCapital: 500_000 }));
  });

  it("alerts are switches that toggle the setting", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /5\. Alerts/ }));
    const sw = screen.getByRole("switch", { name: /Status changed/ });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    await userEvent.click(sw);
    expect(mocks.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: "statusChanged" }));
  });

  it("saves every preference, completes setup and shows the done screen", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /Intraday Trader/ }));
    await userEvent.click(screen.getByRole("button", { name: /2\. Risk/ }));
    await userEvent.click(screen.getByRole("button", { name: /Prioritize capital protection/ }));
    await userEvent.click(screen.getByRole("button", { name: /5\. Alerts/ }));
    await userEvent.click(screen.getByRole("button", { name: /Save & finish setup/ }));

    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ traderType: "INTRADAY_TRADER", riskLevel: "CONSERVATIVE", preferredMarkets: ["NIFTY"], minConfidence: 70, maxRisk: "MODERATE" })
    );
    expect(mocks.complete).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "You're all set!" })).toBeTruthy();
  });

  it("with Stocks selected, choose particular stocks - saved with the index markets so they still show", async () => {
    mocks.settings.preferredMarkets = ["NIFTY", "STOCKS"];
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /4\. Markets/ }));
    expect(screen.getByRole("radio", { name: /All stocks \(3\)/ }).getAttribute("aria-checked")).toBe("true");

    await userEvent.click(screen.getByRole("radio", { name: /Choose stocks/ }));
    expect(screen.getByRole("button", { name: /Continue/ })).toBeDisabled();
    expect(screen.getAllByText(/Pick at least one stock/).length).toBeGreaterThan(0);

    await userEvent.type(screen.getByRole("searchbox", { name: "Search stocks" }), "tcs");
    await userEvent.click(await screen.findByRole("button", { name: /TCS/, pressed: false }));
    expect(screen.getByRole("button", { name: "Remove TCS" })).toBeTruthy();
    expect(summary().getByText("NIFTY, Stocks (1 picked)")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /5\. Alerts/ }));
    await userEvent.click(screen.getByRole("button", { name: /Save & finish setup/ }));
    expect(mocks.saveSelection).toHaveBeenCalledWith({ mode: "CUSTOM", instrumentKeys: ["EQ|TCS", "IDX|NIFTY"] });
    expect(mocks.complete).toHaveBeenCalled();
  });

  it("without Stocks, an old custom stock list goes back to all - it would otherwise hide the chosen indices", async () => {
    mocks.selection = { ...mocks.selection, mode: "CUSTOM", instrumentKeys: ["EQ|TCS"] };
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /4\. Markets/ }));
    expect(screen.queryByRole("radio", { name: /Choose stocks/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /5\. Alerts/ }));
    await userEvent.click(screen.getByRole("button", { name: /Save & finish setup/ }));
    expect(mocks.saveSelection).toHaveBeenCalledWith({ mode: "ALL", instrumentKeys: [] });
    mocks.selection = { ...mocks.selection, mode: "ALL", instrumentKeys: [] };
  });
});

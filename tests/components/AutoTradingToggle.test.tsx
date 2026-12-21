import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const { update, current } = vi.hoisted(() => ({
  update: vi.fn(),
  current: { data: { overrides: {} } as { overrides: { autoPilotEnabled?: boolean } } | undefined, isError: false },
}));
vi.mock("../../src/api/tradeAlertsApi", () => ({
  useGetTradeAlertPrefsQuery: () => ({ ...current, isFetching: false, refetch: vi.fn() }),
  useUpdateTradeAlertPrefsMutation: () => [update, { isLoading: false, isError: false }],
}));
import { AutoTradingSidebarSwitch, AutoTradingToggle } from "../../src/components/AutoTradingToggle";
beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  current.data = { overrides: {} };
  current.isError = false;
  update.mockReturnValue({ unwrap: () => Promise.resolve({}) });
});
describe("auto trading dashboard toggle", () => {
  it("defaults to disabled and saves explicit opt-in", async () => {
    render(<AutoTradingToggle />);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    await userEvent.click(screen.getByRole("switch"));
    expect(update).toHaveBeenCalledWith({ autoPilotEnabled: true });
  });
  it("keeps a previously enabled user enabled and can disable", async () => {
    current.data = { overrides: { autoPilotEnabled: true } };
    render(<AutoTradingToggle />);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("switch"));
    expect(update).toHaveBeenCalledWith({ autoPilotEnabled: false });
  });
  it("blocks changes when settings cannot be loaded", () => {
    current.data = undefined;
    current.isError = true;
    render(<AutoTradingToggle />);
    expect(screen.getByRole("switch")).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load");
  });

  describe("email restriction", () => {
    it("hides enable auto trading button and entire block for email drishti@gmail.com", () => {
      const { container } = render(<AutoTradingToggle userEmail="drishti@gmail.com" />);
      expect(container).toBeEmptyDOMElement();
      expect(screen.queryByRole("switch")).not.toBeInTheDocument();
      expect(screen.queryByText("Enable auto trading")).not.toBeInTheDocument();
      expect(screen.queryByText("Auto trading · Paper")).not.toBeInTheDocument();
    });

    it("hides enable auto trading button and entire block for drishti with case and whitespace variations", () => {
      const { container } = render(<AutoTradingToggle userEmail="  DRISHTI@GMAIL.COM  " />);
      expect(container).toBeEmptyDOMElement();
      expect(screen.queryByRole("switch")).not.toBeInTheDocument();
      expect(screen.queryByText("Enable auto trading")).not.toBeInTheDocument();
      expect(screen.queryByText("Auto trading · Paper")).not.toBeInTheDocument();
    });

    it("hides enable auto trading button and entire block when drishti is stored in localStorage user", () => {
      localStorage.setItem("tradebuddy_user", JSON.stringify({ email: "drishti@gmail.com" }));
      try {
        const { container } = render(<AutoTradingToggle />);
        expect(container).toBeEmptyDOMElement();
        expect(screen.queryByRole("switch")).not.toBeInTheDocument();
        expect(screen.queryByText("Enable auto trading")).not.toBeInTheDocument();
        expect(screen.queryByText("Auto trading · Paper")).not.toBeInTheDocument();
      } finally {
        localStorage.removeItem("tradebuddy_user");
      }
    });

    it("shows enable auto trading button and block for other users", () => {
      render(<AutoTradingToggle userEmail="other@example.com" />);
      expect(screen.getByRole("switch")).toBeInTheDocument();
      expect(screen.getByText("Enable auto trading")).toBeInTheDocument();
      expect(screen.getByText("Auto trading · Paper")).toBeInTheDocument();
    });
  });
});

describe("auto trading sidebar switch", () => {
  it("enables auto trading from the sidebar", async () => {
    render(<AutoTradingSidebarSwitch dark={false} />);
    const button = screen.getByRole("switch", { name: "Auto trading" });
    expect(button).toHaveAttribute("aria-checked", "false");
    expect(button).toHaveTextContent("Enable");
    await userEvent.click(button);
    expect(update).toHaveBeenCalledWith({ autoPilotEnabled: true });
  });
  it("shows On and turns it off when already enabled", async () => {
    current.data = { overrides: { autoPilotEnabled: true } };
    render(<AutoTradingSidebarSwitch dark />);
    const button = screen.getByRole("switch", { name: "Auto trading" });
    expect(button).toHaveTextContent("On");
    await userEvent.click(button);
    expect(update).toHaveBeenCalledWith({ autoPilotEnabled: false });
  });
  it("is disabled with an error when settings cannot be loaded", () => {
    current.data = undefined;
    current.isError = true;
    render(<AutoTradingSidebarSwitch dark={false} />);
    expect(screen.getByRole("switch")).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load");
  });
  it("is hidden for drishti@gmail.com like the dashboard card", () => {
    const { container } = render(<AutoTradingSidebarSwitch dark={false} userEmail="drishti@gmail.com" />);
    expect(container).toBeEmptyDOMElement();
  });
});

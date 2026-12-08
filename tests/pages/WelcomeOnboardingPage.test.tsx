import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({ start: vi.fn(), navigate: vi.fn() }));
vi.mock("../../src/api/onboardingApi", () => ({
  useGetOnboardingStateQuery: () => ({ data: { subscriptionRequired: false } }),
  useStartOnboardingMutation: () => [mocks.start, { isLoading: false, isError: false }],
}));
vi.mock("../../src/features/theme/ThemeProvider", () => ({ useAppTheme: () => ({ dark: true, toggleTheme: vi.fn() }) }));
vi.mock("../../src/pages/onboarding/OnboardingShell", () => ({ OnboardingShell: ({ children }: { children: unknown }) => children }));
vi.mock("react-router-dom", async (original) => ({ ...(await original<typeof import("react-router-dom")>()), useNavigate: () => mocks.navigate }));

import { WelcomeOnboardingPage } from "../../src/pages/onboarding/WelcomeOnboardingPage";
import { TERMS_VERSION } from "../../src/features/legal/legal";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.start.mockReturnValue({ unwrap: () => Promise.resolve({ onboardingStep: "SETTINGS" }) });
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <WelcomeOnboardingPage />
    </MemoryRouter>
  );

describe("WelcomeOnboardingPage", () => {
  it("explains what TradeBuddy is and isn't, and has no Skip button", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Welcome to TradeBuddy" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "TradeBuddy is not" })).toBeTruthy();
    expect(screen.getByText(/never places orders or holds your money/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /skip/i })).toBeNull();
  });

  it("links the Terms of Use and Privacy Policy", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Terms of Use" }).getAttribute("href")).toBe("/terms");
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
  });

  it("starts only after the terms are accepted, and sends the accepted version", async () => {
    renderPage();
    const button = screen.getByRole("button", { name: /Get started/ });
    expect(button).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);

    expect(mocks.start).toHaveBeenCalledWith({ termsVersion: TERMS_VERSION });
    expect(mocks.navigate).toHaveBeenCalledWith("/onboarding/settings", {
      replace: true,
      state: { onboardingStarted: true },
    });
  });
});

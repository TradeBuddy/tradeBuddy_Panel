import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  pinStatus: { pinSet: false, pinSetAt: null as string | null, pinLength: 4, lockedUntil: null as string | null },
  onboarding: { onboardingStep: "SECURITY_PIN", subscriptionRequired: true, subscriptionActive: false },
  refetchOnboarding: vi.fn(),
  setPin: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("../../src/api/authApi", () => ({
  useGetPinStatusQuery: () => ({ data: mocks.pinStatus, isLoading: false, isError: false, refetch: vi.fn() }),
  useSetPinMutation: () => [mocks.setPin, { isLoading: false }],
}));

vi.mock("../../src/api/onboardingApi", () => ({
  useGetOnboardingStateQuery: () => ({ data: mocks.onboarding, refetch: mocks.refetchOnboarding }),
}));

vi.mock("../../src/features/theme/ThemeProvider", () => ({ useAppTheme: () => ({ dark: true, toggleTheme: vi.fn() }) }));
vi.mock("../../src/pages/onboarding/OnboardingShell", () => ({
  OnboardingShell: ({ children }: { children: unknown }) => children,
}));
vi.mock("react-router-dom", async (original) => ({
  ...(await original<typeof import("react-router-dom")>()),
  useNavigate: () => mocks.navigate,
}));

import { PinOnboardingPage } from "../../src/pages/onboarding/PinOnboardingPage";

const renderPage = () =>
  render(
    <MemoryRouter>
      <PinOnboardingPage />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pinStatus = { pinSet: false, pinSetAt: null, pinLength: 4, lockedUntil: null };
  mocks.onboarding = { onboardingStep: "SECURITY_PIN", subscriptionRequired: true, subscriptionActive: false };
  mocks.setPin.mockReturnValue({ unwrap: () => Promise.resolve({ ...mocks.pinStatus, pinSet: true }) });
  mocks.refetchOnboarding.mockResolvedValue({ data: { onboardingStep: "SUBSCRIPTION" } });
});

describe("PinOnboardingPage", () => {
  it("saves the 4-digit PIN and advances directly to the Choose plan step", async () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Set your sign-in PIN" })).toBeTruthy();

    await userEvent.type(screen.getByLabelText("Create sign-in PIN"), "4829");
    await userEvent.type(screen.getByLabelText("Confirm sign-in PIN"), "4829");

    expect(screen.getByText(/PINs match/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Save PIN & continue/ }));

    expect(mocks.setPin).toHaveBeenCalledWith({ pin: "4829" });
    expect(mocks.navigate).toHaveBeenCalledWith("/onboarding/subscription", {
      replace: true,
      state: { onboardingStarted: true },
    });
  });

  it("blocks sequential or mismatched PINs before submitting", async () => {
    renderPage();

    await userEvent.type(screen.getByLabelText("Create sign-in PIN"), "1234");
    expect(screen.getByText(/Avoid sequential digits/)).toBeTruthy();

    await userEvent.type(screen.getByLabelText("Confirm sign-in PIN"), "5920");
    expect(screen.getByRole("button", { name: /Save PIN & continue/ })).toBeDisabled();
    expect(mocks.setPin).not.toHaveBeenCalled();
  });

  it("advances to Settings when subscriptions are not enforced", async () => {
    mocks.pinStatus = { pinSet: true, pinSetAt: "2026-12-08T10:00:00.000Z", pinLength: 4, lockedUntil: null };
    mocks.onboarding = { onboardingStep: "SECURITY_PIN", subscriptionRequired: false, subscriptionActive: true };
    mocks.refetchOnboarding.mockResolvedValue({ data: { onboardingStep: "SETTINGS" } });

    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /Continue to preferences/ }));

    expect(mocks.navigate).toHaveBeenCalledWith("/onboarding/settings", {
      replace: true,
      state: { onboardingStarted: true },
    });
  });
});

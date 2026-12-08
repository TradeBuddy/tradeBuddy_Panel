import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  pinStatus: { pinSet: false, pinSetAt: null as string | null, pinLength: 4, lockedUntil: null as string | null },
  statusLoading: false,
  statusError: false,
  refetch: vi.fn(),
  setPin: vi.fn(),
  reset: vi.fn(),
}));

vi.mock("../../src/api/authApi", () => ({
  useGetPinStatusQuery: () => ({
    data: mocks.pinStatus,
    isLoading: mocks.statusLoading,
    isError: mocks.statusError,
    refetch: mocks.refetch,
  }),
  useSetPinMutation: () => [mocks.setPin, { isLoading: false, reset: mocks.reset }],
}));

import { PinSettingsDialog, SignInPinForm } from "../../src/components/PinSettingsDialog";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pinStatus = { pinSet: false, pinSetAt: null, pinLength: 4, lockedUntil: null };
  mocks.statusLoading = false;
  mocks.statusError = false;
  mocks.setPin.mockReturnValue({ unwrap: () => Promise.resolve({ ...mocks.pinStatus, pinSet: true }) });
});

describe("SignInPinForm & PinSettingsDialog", () => {
  it("allows setting a 4-digit PIN when none is set and strips non-digits", async () => {
    render(<SignInPinForm dark={true} />);

    expect(screen.getByText("Not set")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("4-digit PIN"), "48ab29");
    await userEvent.type(screen.getByLabelText("Confirm PIN"), "4829");
    await userEvent.click(screen.getByRole("button", { name: "Set PIN" }));

    expect(mocks.setPin).toHaveBeenCalledWith({ pin: "4829" });
    expect(await screen.findByText(/Sign-in PIN is now active/)).toBeTruthy();
  });

  it("shows validation error when PIN confirmation mismatches", async () => {
    render(<SignInPinForm dark={false} />);

    await userEvent.type(screen.getByLabelText("4-digit PIN"), "4829");
    await userEvent.type(screen.getByLabelText("Confirm PIN"), "9284");
    await userEvent.click(screen.getByRole("button", { name: "Set PIN" }));

    expect(mocks.setPin).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("PINs do not match");
  });

  it("requires current PIN when changing an active PIN", async () => {
    mocks.pinStatus = { pinSet: true, pinSetAt: "2026-12-01T10:00:00.000Z", pinLength: 4, lockedUntil: null };
    render(<PinSettingsDialog open={true} onClose={vi.fn()} userName="Anshul" userEmail="a@b.com" dark={true} />);

    expect(screen.getByRole("heading", { name: "Change sign-in PIN" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Current PIN"), "4829");
    await userEvent.type(screen.getByLabelText("New PIN"), "5931");
    await userEvent.type(screen.getByLabelText("Confirm PIN"), "5931");
    await userEvent.click(screen.getByRole("button", { name: "Update PIN" }));

    expect(mocks.setPin).toHaveBeenCalledWith({ pin: "5931", currentPin: "4829" });
  });
});

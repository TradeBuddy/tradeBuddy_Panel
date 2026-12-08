import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const register = vi.fn();
const verify = vi.fn();
const resend = vi.fn();
const dispatch = vi.fn();
const resolve = (data: unknown) => ({ unwrap: () => Promise.resolve(data) });
const reject = (error: unknown) => ({ unwrap: () => Promise.reject(error) });

vi.mock("../../src/api/authApi", () => ({
  useLoginMutation: () => [vi.fn(), { isLoading: false, reset: vi.fn() }],
  useCompletePinLoginMutation: () => [vi.fn(), { isLoading: false, reset: vi.fn() }],
  useRegisterMutation: () => [register, { isLoading: false, reset: vi.fn() }],
  useVerifyRegistrationMutation: () => [verify, { isLoading: false }],
  useResendRegistrationCodeMutation: () => [resend, { isLoading: false }],
}));
vi.mock("../../src/app/hooks", () => ({ useAppDispatch: () => dispatch }));

const { LoginPage } = await import("../../src/pages/LoginPage");
const { OtpInput } = await import("../../src/components/OtpInput");
const { localDigits, phoneProblem, toE164, formatPhone } = await import("../../src/features/auth/phone");
const { clock } = await import("../../src/features/auth/RegisterVerifyStep");

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}
const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="*" element={<><LoginPage /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  );

const T0 = new Date("2026-12-08T10:00:00Z").getTime();
const challenge = (over: Record<string, unknown> = {}) => ({
  verificationId: "verif_abcdefghijklmnopqrstuv",
  phone: "+91 ******3210",
  channel: "whatsapp",
  codeLength: 6,
  codeExpiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  resendAvailableAt: new Date(Date.now() + 30_000).toISOString(),
  resendsLeft: 4,
  ...over,
});
const session = { token: "jwt", user: { id: "u1", email: "neha@example.com", name: "Neha", role: "USER", hasAcknowledgedRisk: false } };
const digitBoxes = () => screen.getAllByRole("textbox", { name: /^Digit \d of 6$/ });

/** Fills the register form and submits; returns the user-event instance. */
async function startSignUp(mobile = "98765 43210", user = userEvent.setup()) {
  renderLogin();
  await user.click(screen.getByRole("tab", { name: "Register" }));
  await user.type(screen.getByPlaceholderText("Alex Morgan"), "Neha");
  await user.type(screen.getByPlaceholderText("you@example.com"), "neha@example.com");
  await user.type(screen.getByLabelText(/Mobile number/), mobile);
  await user.type(screen.getByLabelText(/^\*?\s*Password$/), "Str0ng-passphrase!");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  register.mockResolvedValue({ data: challenge() });
});
afterEach(() => vi.useRealTimers());

describe("registration with a WhatsApp-verified mobile number", () => {
  it("asks for the mobile number and won't send a code for an invalid one", async () => {
    const user = await startSignUp("12345");
    expect(register).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a valid 10-digit Indian mobile number")).toBeInTheDocument();
    expect(screen.getByLabelText(/Mobile number/)).toHaveAttribute("aria-invalid", "true");

    await user.clear(screen.getByLabelText(/Mobile number/));
    await user.type(screen.getByLabelText(/Mobile number/), "098765-43210");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(register).toHaveBeenCalledWith({ email: "neha@example.com", password: "Str0ng-passphrase!", name: "Neha", phone: "+919876543210" });
  });

  it("sends the chosen country code", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(screen.getByRole("tab", { name: "Register" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Country code" }), "+971");
    await user.type(screen.getByPlaceholderText("you@example.com"), "ae@example.com");
    await user.type(screen.getByLabelText(/Mobile number/), "50 123 4567");
    await user.type(screen.getByLabelText(/^\*?\s*Password$/), "Str0ng-passphrase!");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ phone: "+971501234567", name: undefined }));
  });

  it("after Continue, shows the code screen; a full code verifies by itself and opens onboarding", async () => {
    verify.mockReturnValue(resolve(session));
    const user = await startSignUp();
    expect(screen.getByRole("heading", { name: "Check your WhatsApp" })).toBeInTheDocument();
    expect(screen.getByText("+91 98765 43210")).toBeInTheDocument();
    expect(screen.getByText(/Code expires in/)).toBeInTheDocument();
    expect(digitBoxes()[0]).toHaveFocus();

    await user.keyboard("482913");
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledWith({ verificationId: "verif_abcdefghijklmnopqrstuv", code: "482913" });
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: session }));
    expect(screen.getByTestId("where").textContent).toBe("/onboarding/welcome");
  });

  it("explains a wrong code with the attempts left and clears the boxes", async () => {
    verify.mockReturnValueOnce(reject({ status: 400, code: "OTP_INVALID", message: "That code isn't right. 4 attempts left.", details: { attemptsLeft: 4 } }));
    const user = await startSignUp();
    await user.keyboard("111111");
    expect(await screen.findByRole("alert")).toHaveTextContent("That code isn't right. 4 attempts left.");
    expect(digitBoxes().map((b) => (b as HTMLInputElement).value).join("")).toBe("");
    expect(digitBoxes()[0]).not.toBeDisabled();
  });

  it("locks the boxes once the code is spent (too many tries) until a new one is sent", async () => {
    verify.mockReturnValueOnce(reject({ status: 429, code: "OTP_ATTEMPTS_EXCEEDED", message: "Too many incorrect attempts. Ask for a new code." }));
    const user = await startSignUp();
    await user.keyboard("111111");
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many incorrect attempts");
    expect(digitBoxes()[0]).toBeDisabled();
    expect(screen.getByRole("button", { name: "Verify & create account" })).toBeDisabled();
  });

  it("counts the code down, then marks it expired; resend unlocks after 30s and sends a new code", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(T0);
    register.mockResolvedValue({ data: challenge({ codeExpiresAt: new Date(T0 + 45_000).toISOString(), resendAvailableAt: new Date(T0 + 30_000).toISOString() }) });
    resend.mockReturnValue(resolve(challenge({ codeExpiresAt: new Date(T0 + 46_000 + 300_000).toISOString(), resendAvailableAt: new Date(T0 + 76_000).toISOString(), resendsLeft: 3 })));
    const user = await startSignUp("9876543210", userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));

    expect(screen.getByText(/You can resend the code in/)).toHaveTextContent("0:30");
    expect(screen.queryByRole("button", { name: /Resend code/ })).toBeNull();
    await act(async () => {
      vi.setSystemTime(T0 + 46_000);
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText("This code has expired", { selector: "#otp-expiry" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This code has expired. Ask for a new one below.");
    expect(digitBoxes()[0]).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Resend code on WhatsApp" }));
    expect(resend).toHaveBeenCalledWith({ verificationId: "verif_abcdefghijklmnopqrstuv" });
    expect(await screen.findByRole("status")).toHaveTextContent("We've sent a new code to WhatsApp. Only the newest code works.");
    expect(screen.getByText(/Code expires in/).textContent).toMatch(/(5:00|4:5\d)$/); // the new code's 5 minutes
    expect(screen.getByText("3 resends left")).toBeInTheDocument();
    expect(digitBoxes()[0]).not.toBeDisabled();
  });

  it("when resend is refused for the wait, shows the server's message and restarts the countdown", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(T0);
    register.mockResolvedValue({ data: challenge({ resendAvailableAt: new Date(T0).toISOString() }) });
    resend.mockReturnValue(reject({ status: 429, code: "OTP_RESEND_COOLDOWN", message: "Please wait 12s before asking for a new code.", details: { retryAfterSeconds: 12 } }));
    const user = await startSignUp("9876543210", userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));
    await user.click(screen.getByRole("button", { name: "Resend code on WhatsApp" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please wait 12s");
    expect(screen.getByText(/You can resend the code in/)).toHaveTextContent("0:12");
  });

  it("offers Start again when no more codes can be sent, and when the sign-up has lapsed - keeping what was typed", async () => {
    register.mockResolvedValue({ data: challenge({ resendAvailableAt: null, resendsLeft: 0 }) });
    verify.mockReturnValueOnce(reject({ status: 410, code: "REGISTRATION_EXPIRED", message: "This sign-up has expired. Please fill in your details again." }));
    const user = await startSignUp();
    expect(screen.getByText(/No more codes can be sent for this sign-up/)).toBeInTheDocument();

    await user.keyboard("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent("This sign-up has expired");
    await user.click(screen.getByRole("button", { name: "Start again" }));
    expect(screen.getByPlaceholderText("you@example.com")).toHaveValue("neha@example.com");
    expect(screen.getByLabelText(/Mobile number/)).toHaveValue("98765 43210");
  });

  it("says plainly when the server sent nothing because WhatsApp isn't configured", async () => {
    register.mockResolvedValue({ data: challenge({ delivery: "server-log" }) });
    await startSignUp();
    expect(screen.getByRole("note")).toHaveTextContent("WhatsApp isn't switched on for this server (WHATSAPP_WEB_ENABLED), so no message was sent.");
  });

  it("shows no such note when the code went out on WhatsApp", async () => {
    register.mockResolvedValue({ data: challenge({ delivery: "whatsapp" }) });
    await startSignUp();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("Change number goes back to the form", async () => {
    const user = await startSignUp();
    await user.click(screen.getByRole("button", { name: "Change number" }));
    expect(screen.getByRole("button", { name: "Continue" })).toBeInTheDocument();
  });
});

describe("OtpInput", () => {
  function Harness({ onChange }: { onChange: (v: string) => void }) {
    const [value, setValue] = useState("");
    return <OtpInput value={value} onChange={(v) => { setValue(v); onChange(v); }} />;
  }

  it("fills every box from a paste and moves back with Backspace", async () => {
    const changes: string[] = [];
    const user = userEvent.setup();
    render(<Harness onChange={(v) => changes.push(v)} />);
    const boxes = digitBoxes();
    fireEvent.paste(boxes[0], { clipboardData: { getData: () => "Code: 48-29 13" } });
    expect(boxes.map((b) => (b as HTMLInputElement).value).join("")).toBe("482913");
    await user.click(boxes[5]);
    await user.keyboard("{Backspace}{Backspace}");
    expect(changes.at(-1)).toBe("4829");
    await user.keyboard("7");
    expect(changes.at(-1)).toBe("48297");
  });

  it("takes an autofilled code in the first box", () => {
    const changes: string[] = [];
    render(<Harness onChange={(v) => changes.push(v)} />);
    fireEvent.change(digitBoxes()[0], { target: { value: "135790" } });
    expect(changes.at(-1)).toBe("135790");
  });
});

describe("phone helpers", () => {
  it("tidies what was typed into E.164", () => {
    expect(toE164("+91", "98765 43210")).toBe("+919876543210");
    expect(toE164("+91", "+91 98765-43210")).toBe("+919876543210");
    expect(toE164("+91", "919876543210")).toBe("+919876543210");
    expect(toE164("+91", "09876543210")).toBe("+919876543210");
    expect(localDigits("+44", "0044 7911 123456")).toBe("7911123456");
  });

  it("explains what's wrong with a number", () => {
    expect(phoneProblem("+91", "")).toBe("Enter your mobile number");
    expect(phoneProblem("+91", "5876543210")).toBe("Enter a valid 10-digit Indian mobile number");
    expect(phoneProblem("+91", "98765 4321")).toBe("Enter a valid 10-digit Indian mobile number");
    expect(phoneProblem("+91", "9876543210")).toBeNull();
    expect(phoneProblem("+44", "7911 123456")).toBeNull();
    expect(phoneProblem("+44", "123")).toBe("Enter a valid mobile number");
    expect(phoneProblem("+91", "+44 7911 123456")).toBe("Pick the country code from the list and type the rest of the number");
  });

  it("formats for display and the countdown clock", () => {
    expect(formatPhone("+91", "9876543210")).toBe("+91 98765 43210");
    expect(formatPhone("+1", "415 555 2671")).toBe("+1 4155552671");
    expect(clock(272_000)).toBe("4:32");
    expect(clock(-5)).toBe("0:00");
  });
});

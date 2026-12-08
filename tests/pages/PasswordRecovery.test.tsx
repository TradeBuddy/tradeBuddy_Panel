import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const forgotPassword = vi.fn();
const checkResetLink = vi.fn();
const resetPassword = vi.fn();
const changePassword = vi.fn();
const dispatch = vi.fn();
const resolve = (data: unknown) => ({ unwrap: () => Promise.resolve(data) });
const reject = (error: unknown) => ({ unwrap: () => Promise.reject(error) });

vi.mock("../../src/api/authApi", () => ({
  useLoginMutation: () => [vi.fn(), { isLoading: false }],
  useCompletePinLoginMutation: () => [vi.fn(), { isLoading: false }],
  useRegisterMutation: () => [vi.fn(), { isLoading: false }],
  useForgotPasswordMutation: () => [forgotPassword, { isLoading: false }],
  useCheckResetLinkMutation: () => [checkResetLink, { isLoading: false }],
  useResetPasswordMutation: () => [resetPassword, { isLoading: false }],
  useChangePasswordMutation: () => [changePassword, { isLoading: false, reset: vi.fn() }],
}));
vi.mock("../../src/app/hooks", () => ({ useAppDispatch: () => dispatch }));

const { LoginPage } = await import("../../src/pages/LoginPage");
const { ForgotPasswordPage, RESEND_AFTER_SECONDS } = await import("../../src/pages/ForgotPasswordPage");
const { ResetPasswordPage, tokenFromHash } = await import("../../src/pages/ResetPasswordPage");
const { ChangePasswordDialog } = await import("../../src/components/ChangePasswordDialog");
const { AUTH_NOTICE_KEY } = await import("../../src/api/baseApi");

/** Shows where the app went, and the router state it carried. */
function Where() {
  const location = useLocation();
  return <span data-testid="where">{`${location.pathname}${location.hash}|${JSON.stringify(location.state ?? null)}`}</span>;
}
const at = (path: string, element: React.ReactNode, state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: path.split("#")[0], hash: path.includes("#") ? `#${path.split("#")[1]}` : "", state }]}>
      <Routes>
        <Route path="/login" element={<><LoginPage /><Where /></>} />
        <Route path="/forgot-password" element={<><ForgotPasswordPage /><Where /></>} />
        <Route path="/reset-password" element={<><ResetPasswordPage /><Where /></>} />
        <Route path="*" element={<>{element}<Where /></>} />
      </Routes>
    </MemoryRouter>,
  );
const where = () => screen.getByTestId("where").textContent;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  forgotPassword.mockReturnValue(resolve(null));
});

describe("sign-in screen", () => {
  it("offers Forgot password? when signing in (not when registering), carrying the typed email", async () => {
    const user = userEvent.setup();
    at("/login", null);
    await user.type(screen.getByPlaceholderText("you@example.com"), "alice@example.com");
    await user.click(screen.getByRole("link", { name: "Forgot password?" }));
    expect(where()).toBe('/forgot-password|{"email":"alice@example.com"}');
    expect(screen.getByLabelText("Email address")).toHaveValue("alice@example.com");
  });

  it("hides the link in register mode", async () => {
    at("/login", null);
    await userEvent.click(screen.getByRole("tab", { name: /register/i }));
    expect(screen.queryByRole("link", { name: "Forgot password?" })).toBeNull();
  });

  it("explains a sign-out caused by a password change, once", () => {
    sessionStorage.setItem(AUTH_NOTICE_KEY, "Your password was changed - please sign in again");
    const { unmount } = at("/login", null);
    expect(screen.getByRole("status")).toHaveTextContent("Your password was changed - please sign in again");
    unmount();
    at("/login", null);
    expect(screen.queryByText(/password was changed/)).toBeNull();
  });
});

describe("forgot password", () => {
  it("sends the link and shows the same confirmation whoever asks, with a timed resend", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    at("/forgot-password", null);
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your email address.");
    expect(forgotPassword).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Email address"), "  alice@example.com ");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(forgotPassword).toHaveBeenCalledWith({ email: "alice@example.com" });
    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText(/If an account exists for/)).toHaveTextContent("alice@example.com");
    const resend = screen.getByRole("button", { name: `Resend link in ${RESEND_AFTER_SECONDS}s` });
    expect(resend).toBeDisabled();

    for (let i = 0; i < RESEND_AFTER_SECONDS; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000); // the countdown ticks once a second
      });
    }
    await user.click(screen.getByRole("button", { name: "Resend link" }));
    expect(forgotPassword).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(screen.getByRole("heading", { name: "Forgot your password?" })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("shows the server's reason or a rate-limit message", async () => {
    const user = userEvent.setup();
    forgotPassword.mockReturnValueOnce(reject({ status: 503, message: "Password reset by email isn't available right now. Please contact support." }));
    forgotPassword.mockReturnValueOnce(reject({ status: 429, message: "Too many requests - try again in 600s" }));
    at("/forgot-password", null, { email: "alice@example.com" });
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't available right now");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });
});

describe("reset password", () => {
  const TOKEN = "tok_abcdefghijklmnopqrstuvwxyz0123456789ABCD";

  it("reads the token from the link's fragment and removes it from the address", async () => {
    expect(tokenFromHash(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromHash("")).toBeNull();
    checkResetLink.mockReturnValue(resolve({ valid: true, email: "al***@example.com" }));
    at(`/reset-password#token=${TOKEN}`, null);
    expect(await screen.findByRole("heading", { name: "Choose a new password" })).toBeInTheDocument();
    expect(checkResetLink).toHaveBeenCalledWith({ token: TOKEN });
    expect(screen.getByText("al***@example.com")).toBeInTheDocument();
    expect(where()).toBe("/reset-password|null"); // no #token left behind
  });

  it("sets the new password with strength guidance and checks, then signs out this browser", async () => {
    const user = userEvent.setup();
    localStorage.setItem("tradebuddy_token", "old.session.token");
    checkResetLink.mockReturnValue(resolve({ valid: true, email: "al***@example.com" }));
    resetPassword.mockReturnValue(resolve(null));
    at(`/reset-password#token=${TOKEN}`, null);
    const field = await screen.findByLabelText("New password");
    expect(screen.getByRole("meter", { name: "Password strength" })).toBeInTheDocument();

    await user.type(field, "short");
    await user.click(screen.getByRole("button", { name: "Set new password" }));
    expect(screen.getByRole("alert")).toHaveTextContent("at least 8 characters");
    await user.clear(field);
    await user.type(field, "Kqzmvtrw7!pl");
    await user.type(screen.getByLabelText("Confirm new password"), "Kqzmvtrw7!pX");
    await user.click(screen.getByRole("button", { name: "Set new password" }));
    expect(screen.getByRole("alert")).toHaveTextContent("don't match");
    expect(resetPassword).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Confirm new password"));
    await user.type(screen.getByLabelText("Confirm new password"), "Kqzmvtrw7!pl");
    await user.click(screen.getByRole("button", { name: "Set new password" }));
    expect(resetPassword).toHaveBeenCalledWith({ token: TOKEN, password: "Kqzmvtrw7!pl" });
    expect(await screen.findByRole("heading", { name: "Password updated" })).toBeInTheDocument();
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "auth/loggedOut" }));

    await user.click(screen.getByRole("link", { name: "Sign in" }));
    expect(screen.getByRole("status")).toHaveTextContent("Your password has been reset. Sign in with your new password.");
  });

  it("an expired, used or missing link offers a new one", async () => {
    checkResetLink.mockReturnValue(resolve({ valid: false }));
    const { unmount } = at(`/reset-password#token=${TOKEN}`, null);
    expect(await screen.findByRole("heading", { name: "This link can't be used" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Send a new link" })).toHaveAttribute("href", "/forgot-password");
    unmount();

    at("/reset-password", null);
    expect(screen.getByRole("heading", { name: "This link can't be used" })).toBeInTheDocument();
    expect(checkResetLink).toHaveBeenCalledTimes(1);
  });

  it("a link used up while the page was open switches to the expired state", async () => {
    const user = userEvent.setup();
    checkResetLink.mockReturnValue(resolve({ valid: true, email: "al***@example.com" }));
    resetPassword.mockReturnValue(reject({ status: 400, message: "This reset link has expired or has already been used. Ask for a new one." }));
    at(`/reset-password#token=${TOKEN}`, null);
    await user.type(await screen.findByLabelText("New password"), "Kqzmvtrw7!pl");
    await user.type(screen.getByLabelText("Confirm new password"), "Kqzmvtrw7!pl");
    await user.click(screen.getByRole("button", { name: "Set new password" }));
    expect(await screen.findByRole("heading", { name: "This link can't be used" })).toBeInTheDocument();
  });
});

describe("change password dialog", () => {
  it("links to recovery with the account's email, closing the dialog", async () => {
    const onClose = vi.fn();
    at("/anywhere", <ChangePasswordDialog open onClose={onClose} userName="Alice" userEmail="alice@example.com" dark={false} />);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Forgot your current password?" }));
    expect(onClose).toHaveBeenCalled();
    expect(where()).toBe('/forgot-password|{"email":"alice@example.com"}');
  });

  it("keeps this session signed in by storing the token the server re-issues", async () => {
    const user = userEvent.setup();
    const session = { token: "new.session.token", user: { id: "u1", email: "alice@example.com", name: "Alice", role: "USER", hasAcknowledgedRisk: true } };
    changePassword.mockReturnValue(resolve(session));
    at("/anywhere", <ChangePasswordDialog open onClose={() => undefined} userName="Alice" userEmail="alice@example.com" dark={false} />);
    await user.type(document.getElementById("cp-current")!, "old-password-1");
    await user.type(document.getElementById("cp-new")!, "Kqzmvtrw7!pl");
    await user.type(document.getElementById("cp-confirm")!, "Kqzmvtrw7!pl");
    await user.click(screen.getByRole("button", { name: "Update Password" }));
    expect(changePassword).toHaveBeenCalledWith({ currentPassword: "old-password-1", newPassword: "Kqzmvtrw7!pl" });
    expect(dispatch).toHaveBeenCalledWith({ type: "auth/credentialsReceived", payload: session });
    expect(await screen.findByText(/other device that was signed in has been signed out/)).toBeInTheDocument();
  });
});

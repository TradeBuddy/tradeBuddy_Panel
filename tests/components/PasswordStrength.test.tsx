import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { PasswordStrength } from "../../src/components/PasswordStrength";
import { evaluatePassword } from "../../src/features/auth/passwordStrength";

vi.mock("../../src/api/authApi", () => ({
  useLoginMutation: () => [vi.fn(), { isLoading: false }],
  useCompletePinLoginMutation: () => [vi.fn(), { isLoading: false }],
  useRegisterMutation: () => [vi.fn(), { isLoading: false }],
  useChangePasswordMutation: () => [vi.fn(), { isLoading: false, reset: vi.fn() }],
}));
vi.mock("../../src/app/hooks", () => ({ useAppDispatch: () => vi.fn() }));

const { LoginPage } = await import("../../src/pages/LoginPage");
const { ChangePasswordDialog } = await import("../../src/components/ChangePasswordDialog");

describe("evaluatePassword", () => {
  it("scores by length and character variety", () => {
    expect(evaluatePassword("").level).toBe(0);
    expect(evaluatePassword("Ab1!xyz").label).toBe("Too short");
    expect(evaluatePassword("kqzmvtrw").label).toBe("Weak");
    expect(evaluatePassword("Kqzmvtrw").label).toBe("Weak");
    expect(evaluatePassword("Kqzmvtr7").label).toBe("Fair");
    expect(evaluatePassword("Kqzmvt7!").label).toBe("Good");
    expect(evaluatePassword("Kqzmvtrw7!pl").label).toBe("Strong");
    expect(evaluatePassword("kqzmvtrwplsnhgxj").label).toBe("Fair"); // long passphrase, one character class
  });

  it("only the 8-character minimum is required, matching the server", () => {
    const short = evaluatePassword("Ab1!");
    expect(short.acceptable).toBe(false);
    expect(short.rules.filter((r) => r.required).map((r) => r.id)).toEqual(["length"]);
    const plain = evaluatePassword("kqzmvtrw");
    expect(plain.acceptable).toBe(true);
    expect(plain.rules.find((r) => r.id === "case")!.met).toBe(false);
  });

  it("marks common, sequential, repetitive and personal passwords weak, with a reason", () => {
    expect(evaluatePassword("Password123!")).toMatchObject({ level: 1, warning: expect.stringMatching(/commonly used/) });
    expect(evaluatePassword("12345678")).toMatchObject({ level: 1, warning: expect.stringMatching(/commonly used/) });
    expect(evaluatePassword("abcdefghij")).toMatchObject({ level: 1, warning: expect.stringMatching(/runs/) });
    expect(evaluatePassword("abababab")).toMatchObject({ level: 1, warning: expect.stringMatching(/repeating/) });
    expect(evaluatePassword("Anshul@2026!", { userInputs: ["", "anshul.j@example.com"] })).toMatchObject({
      level: 1,
      warning: expect.stringMatching(/name or email/),
    });
    expect(evaluatePassword("Kqzmvtrw7!pl", { userInputs: ["Al", null] }).warning).toBeNull(); // short pieces ignored
  });

  it("a password change must differ from the current password", () => {
    const same = evaluatePassword("Kqzmvtrw7!pl", { differentFrom: "Kqzmvtrw7!pl" });
    expect(same.acceptable).toBe(false);
    expect(same.rules.find((r) => r.id === "different")).toMatchObject({ required: true, met: false });
    expect(evaluatePassword("Kqzmvtrw7!pX", { differentFrom: "Kqzmvtrw7!pl" }).acceptable).toBe(true);
  });
});

describe("PasswordStrength", () => {
  it("shows the requirements before typing and updates the meter as the password changes", () => {
    const { rerender } = render(<PasswordStrength id="s" password="" />);
    const meter = screen.getByRole("meter", { name: "Password strength" });
    expect(meter).toHaveAttribute("aria-valuetext", "Not entered");
    const list = screen.getByRole("list", { name: "Password requirements" });
    expect(within(list).getByText(/^8\+ characters/)).toBeInTheDocument();
    expect(within(list).getByText("(required)")).toBeInTheDocument();
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);

    rerender(<PasswordStrength id="s" password="Kqzm" />);
    expect(meter).toHaveAttribute("aria-valuetext", "Too short");
    expect(screen.getByText("Too short")).toBeInTheDocument();

    rerender(<PasswordStrength id="s" password="Kqzmvtrw7!pl" />);
    expect(meter).toHaveAttribute("aria-valuenow", "4");
    expect(screen.getByText("Strong")).toBeInTheDocument();
    expect(within(list).getAllByText(/– done/)).toHaveLength(5);
  });

  it("shows the warning for a guessable password", () => {
    render(<PasswordStrength id="s" password="password1" />);
    expect(screen.getByText(/commonly used password/)).toBeInTheDocument();
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuetext", "Weak");
  });
});

describe("password strength on the forms", () => {
  it("registration shows it under the password field; sign-in does not", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("meter", { name: "Password strength" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /create account|sign up|register/i }));
    const field = document.getElementById("login-password")!;
    expect(field).toHaveAttribute("aria-describedby", "register-password-strength");
    await user.type(field, "Kqzmvt7!");
    expect(screen.getByRole("meter", { name: "Password strength" })).toHaveAttribute("aria-valuetext", "Good");
  });

  it("change password checks the new password against the current one", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ChangePasswordDialog open onClose={() => undefined} userName="Trader" userEmail="t@example.com" dark={false} /></MemoryRouter>);
    expect(screen.queryByText(/Not your current password/)).not.toBeInTheDocument();

    await user.type(document.getElementById("cp-current")!, "Kqzmvtrw7!pl");
    await user.type(document.getElementById("cp-new")!, "Kqzmvtrw7!pl");
    const rule = screen.getByText(/Not your current password/).closest("li")!;
    expect(rule).toHaveTextContent("– not yet");
    expect(document.getElementById("cp-new")).toHaveAttribute("aria-describedby", "cp-new-strength");
    expect(screen.getByRole("meter", { name: "Password strength" })).toHaveAttribute("aria-valuetext", "Strong");
  });
});

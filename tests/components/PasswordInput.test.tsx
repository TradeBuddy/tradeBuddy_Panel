import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { PasswordInput } from "../../src/components/PasswordInput";

function Field(props: { toggleLabel?: string; disabled?: boolean }) {
  const [value, setValue] = useState("");
  return <PasswordInput id="pw" aria-label="Password" value={value} onChange={(e) => setValue(e.target.value)} {...props} />;
}

describe("PasswordInput", () => {
  it("starts hidden, shows and hides the typed password with the eye button", async () => {
    const user = userEvent.setup();
    render(<Field />);
    const input = screen.getByLabelText("Password");
    await user.type(input, "s3cret!");
    expect(input).toHaveAttribute("type", "password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveAttribute("aria-controls", "pw");

    await user.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("s3cret!");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveValue("s3cret!");
  });

  it("the eye button never submits the form, uses the field's own label and is disabled with the field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    const { rerender } = render(<form onSubmit={(e) => onSubmit(e.nativeEvent)}><Field toggleLabel="new password" /></form>);
    await user.click(screen.getByRole("button", { name: "Show new password" }));
    expect(onSubmit).not.toHaveBeenCalled();
    rerender(<form><Field toggleLabel="new password" disabled /></form>);
    expect(screen.getByRole("button", { name: /new password/ })).toBeDisabled();
  });

  it("is hidden again after the field unmounts and comes back (a reopened dialog)", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Field />);
    await user.click(screen.getByRole("button", { name: "Show password" }));
    unmount();
    render(<Field />);
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });
});

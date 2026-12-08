import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { LogoutConfirmDialog } from "../../src/components/LogoutConfirmDialog";

/** A Logout icon wired the way Navbar and TopHeaderBar wire it. */
function Harness({ onLogout }: { onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label="Logout" onClick={() => setOpen(true)}>icon</button>
      <LogoutConfirmDialog open={open} onClose={() => setOpen(false)} onConfirm={onLogout} userName="Neha" userEmail="neha@example.com" dark={false} />
    </>
  );
}

describe("logout confirmation", () => {
  it("clicking the Logout icon asks first instead of logging out", async () => {
    const onLogout = vi.fn();
    const user = userEvent.setup();
    render(<Harness onLogout={onLogout} />);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    const dialog = screen.getByRole("alertdialog", { name: "Are you sure you want to log out?" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(screen.getByRole("alertdialog")).getByRole("button", { name: /^Logout$/ })).toBeInTheDocument();
    expect(onLogout).not.toHaveBeenCalled();
  });

  it("Cancel closes it and keeps the user signed in; it is focused so a stray Enter does the same", async () => {
    const onLogout = vi.fn();
    const user = userEvent.setup();
    render(<Harness onLogout={onLogout} />);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("alertdialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Logout" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onLogout).not.toHaveBeenCalled();
  });

  it("Escape and a click outside also cancel", async () => {
    const onLogout = vi.fn();
    const user = userEvent.setup();
    render(<Harness onLogout={onLogout} />);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Logout" }));
    await user.click(screen.getByRole("alertdialog").parentElement!);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onLogout).not.toHaveBeenCalled();
  });

  it("Logout logs out once and closes the popup", async () => {
    const onLogout = vi.fn();
    const user = userEvent.setup();
    render(<Harness onLogout={onLogout} />);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: /^Logout$/ }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

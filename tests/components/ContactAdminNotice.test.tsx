import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const liveData = { off: true, isLoading: false, centralExpired: false, live: false, source: null };
vi.mock("../../src/features/market/useLiveData", () => ({ useLiveData: () => liveData }));
vi.mock("../../src/app/hooks", () => ({ useAppSelector: (pick: (s: unknown) => unknown) => pick({ auth: { isAuthenticated: true } }) }));

import { LiveDataOfflinePrompt, useRegisterLiveDataGate } from "../../src/components/ContactAdminNotice";

function Gate() {
  useRegisterLiveDataGate();
  return null;
}

function renderPrompt(path = "/", withGate = false) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      {withGate && <Gate />}
      <LiveDataOfflinePrompt />
    </MemoryRouter>
  );
}

beforeEach(() => {
  sessionStorage.clear();
  Object.assign(liveData, { off: true, isLoading: false, centralExpired: false });
});

describe("LiveDataOfflinePrompt", () => {
  it("tells the user to contact the admin when live data goes off", () => {
    renderPrompt();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(screen.getByText(/contact your admin/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /connect upstox/i })).toBeNull();
  });

  it("says 'paused' when the central token expired", () => {
    liveData.centralExpired = true;
    renderPrompt();
    expect(screen.getByText("Live data is paused")).toBeTruthy();
  });

  it("stays hidden while live data is on", () => {
    liveData.off = false;
    renderPrompt();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("stays out of the way on a page whose LiveDataGate already shows the message", () => {
    renderPrompt("/radar", true);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("stays hidden for the session once dismissed", async () => {
    const { unmount } = renderPrompt();
    await userEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    unmount();

    renderPrompt();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

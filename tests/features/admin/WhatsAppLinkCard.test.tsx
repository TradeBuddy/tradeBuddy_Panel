import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

let status: Record<string, unknown> | undefined;
const queryOptions = vi.fn();
const refetch = vi.fn();
const restart = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));
const relink = vi.fn(() => ({ unwrap: () => Promise.resolve({}) }));

vi.mock("../../../src/api/whatsappAdminApi", () => ({
  useGetWhatsAppStatusQuery: (_: unknown, options: unknown) => {
    queryOptions(options);
    return { data: status, isError: false, refetch };
  },
  useRestartWhatsAppMutation: () => [restart, { isLoading: false }],
  useRelinkWhatsAppMutation: () => [relink, { isLoading: false }],
}));

const { WhatsAppLinkCard, headlineFor } = await import("../../../src/features/admin/WhatsAppLinkCard");

const base = { enabled: true, account: null, qrDataUrl: null, error: null, since: "2026-12-08T10:00:00Z" };
const renderCard = () => render(<WhatsAppLinkCard dark={false} surfaceClass="" />);
const lastInterval = () => (queryOptions.mock.calls.at(-1)?.[0] as { pollingInterval: number }).pollingInterval;

beforeEach(() => {
  vi.clearAllMocks();
  status = undefined;
});

describe("WhatsAppLinkCard", () => {
  it("explains how to switch it on when WHATSAPP_WEB_ENABLED is off, with no buttons", () => {
    status = { ...base, enabled: false, state: "DISABLED" };
    renderCard();
    expect(screen.getByRole("heading")).toHaveTextContent("Off - sign-up codes are not sent on WhatsApp");
    expect(screen.getByText("WHATSAPP_WEB_ENABLED=true")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(lastInterval()).toBe(30_000);
  });

  it("shows the QR code with linking steps and polls quickly while waiting for a scan", () => {
    status = { ...base, state: "QR", qrDataUrl: "data:image/png;base64,AAAA" };
    renderCard();
    expect(screen.getByRole("heading")).toHaveTextContent("Scan the QR code");
    expect(screen.getByRole("img", { name: "WhatsApp link QR code" })).toHaveAttribute("src", "data:image/png;base64,AAAA");
    expect(screen.getByText(/Settings → Linked devices → Link a device/)).toBeInTheDocument();
    expect(screen.getByText(/Use a dedicated number/)).toBeInTheDocument();
    expect(lastInterval()).toBe(3_000);
  });

  it("shows the connected number and name, and polls slowly", () => {
    status = { ...base, state: "READY", account: { number: "+919876543210", name: "TradeBuddy" } };
    renderCard();
    expect(screen.getByRole("heading")).toHaveTextContent("Connected - codes are sent from +91 98765 43210");
    expect(screen.getByText(/It shows as "TradeBuddy"/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
    expect(lastInterval()).toBe(30_000);
  });

  it("shows the error after a disconnect and reconnects on request", async () => {
    status = { ...base, state: "DISCONNECTED", error: "Phone logged out" };
    renderCard();
    expect(screen.getByRole("heading")).toHaveTextContent("Not connected - reconnecting automatically");
    expect(screen.getByRole("alert")).toHaveTextContent("Phone logged out");
    expect(screen.queryByRole("button", { name: /Use another number/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Reconnect/ }));
    expect(restart).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it("asks before unlinking the number, and can be cancelled", async () => {
    status = { ...base, state: "READY", account: { number: "+919876543210", name: null } };
    renderCard();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Use another number/ }));
    expect(screen.getByText("Unlink this number?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(relink).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /Use another number/ }));
    await user.click(screen.getByRole("button", { name: "Unlink" }));
    expect(relink).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText("Unlink this number?")).toBeNull());
  });

  it("offers to start over with a new QR code while it isn't linked - no confirmation, nothing to lose", async () => {
    status = { ...base, state: "STARTING" };
    renderCard();
    expect(screen.getByText(/No QR code after a minute\? Press Start over/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Start over \(new QR\)/ }));
    expect(relink).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it("a linked number has no Start over button - switching it goes through the confirmed Unlink", () => {
    status = { ...base, state: "READY", account: { number: "+919876543210", name: null } };
    renderCard();
    expect(screen.queryByRole("button", { name: /Start over/ })).toBeNull();
  });

  it("labels every state", () => {
    const of = (state: string) => headlineFor({ ...base, state } as Parameters<typeof headlineFor>[0]);
    expect(headlineFor(undefined)).toBe("Checking…");
    expect(of("STARTING")).toBe("Starting WhatsApp…");
    expect(of("AUTHENTICATING")).toBe("Linking…");
    expect(of("FAILED")).toBe("Not connected - reconnecting automatically");
    expect(of("READY")).toBe("Connected - codes are sent from the linked account");
    expect(within(document.body).queryByRole("heading")).toBeNull();
  });
});

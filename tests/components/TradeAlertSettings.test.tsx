import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TradeAlertPrefsDto, TradeAlertPrefsResponse } from "../../src/api/types";

const { update, testChannels, current } = vi.hoisted(() => ({
  update: vi.fn(),
  testChannels: vi.fn(),
  current: { data: undefined as unknown as TradeAlertPrefsResponse },
}));
vi.mock("../../src/api/tradeAlertsApi", () => ({
  useGetTradeAlertPrefsQuery: () => ({ data: current.data, isLoading: false, isError: false }),
  useUpdateTradeAlertPrefsMutation: () => [update, { isLoading: false }] as const,
  useTestTradeAlertChannelsMutation: () => [testChannels, { isLoading: false }] as const,
}));

import { TradeAlertSettings } from "../../src/components/TradeAlertSettings";

const PREFS: TradeAlertPrefsDto = {
  popupMinSeverity: "HIGH", cooldownMinutes: 15, scoreDropPoints: 15, protectArmFraction: 0.5, giveBackPercent: 35, adverseMovePercent: 1.5, ivChangePercent: 25, maxSpreadPercent: 15,
  staleAfterSeconds: 90, bigMovePercent: 25, sensitivity: "MEDIUM", confidenceDropPoints: 15, maxAcceptableLoss: null, minRemainingRewardRisk: 0.25, includeAlternatives: true,
  predictionPersistSeconds: 120, channels: { popup: true, browser: false }, legTargetPercent: 50, legStopPercent: 50, expiryReminderHours: [48, 24, 4, 1],
};
const withChannels = (channels: Partial<TradeAlertPrefsDto["channels"]>): TradeAlertPrefsResponse => ({ prefs: { ...PREFS, channels: { ...PREFS.channels, ...channels } }, defaults: PREFS, riskLevel: "MODERATE", overrides: {} });

beforeEach(() => {
  vi.clearAllMocks();
  current.data = withChannels({});
});

describe("alerts outside the app (QA workbook N-12 / N-13)", () => {
  it("saves a Telegram chat id, a webhook URL and the lowest severity to send; the test waits for a save", async () => {
    update.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    render(<TradeAlertSettings />);
    const test = screen.getByRole("button", { name: "Send test alert" });
    expect(test).toBeDisabled(); // nothing saved yet
    await userEvent.type(screen.getByLabelText("Telegram chat id"), "123456789");
    await userEvent.type(screen.getByLabelText("Webhook URL"), "https://hooks.example.com/tb");
    await userEvent.selectOptions(screen.getByLabelText("Send outside the app from"), "CRITICAL");
    expect(screen.getByText("Save first - the test goes to the saved channels.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save alert settings" }));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ channels: { popup: true, browser: false, telegramChatId: "123456789", webhookUrl: "https://hooks.example.com/tb", externalMinSeverity: "CRITICAL" } }));
  });

  it("clearing a channel sends null, so it stops", async () => {
    update.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    current.data = withChannels({ telegramChatId: "123456789" });
    render(<TradeAlertSettings />);
    await userEvent.clear(screen.getByLabelText("Telegram chat id"));
    await userEvent.click(screen.getByRole("button", { name: "Save alert settings" }));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ channels: expect.objectContaining({ telegramChatId: null, webhookUrl: null }) }));
  });

  it("a test alert reports each channel separately, with the failure reason", async () => {
    current.data = withChannels({ telegramChatId: "123456789", webhookUrl: "https://hooks.example.com/tb" });
    testChannels.mockReturnValue({
      unwrap: () => Promise.resolve({
        note: "",
        results: [
          { alertId: "test-1", channel: "TELEGRAM", status: "SENT", attempts: 1, error: null, delayMs: 200 },
          { alertId: "test-1", channel: "WEBHOOK", status: "FAILED", attempts: 3, error: "HTTP 500", delayMs: 4200 },
        ],
      }),
    });
    render(<TradeAlertSettings />);
    await userEvent.click(screen.getByRole("button", { name: "Send test alert" }));
    expect(await screen.findByText("Telegram: sent · Webhook: failed after 3 tries (HTTP 500)")).toBeInTheDocument();
  });

  it("says what is missing when the server cannot send anywhere", async () => {
    current.data = withChannels({ telegramChatId: "123456789" });
    testChannels.mockReturnValue({ unwrap: () => Promise.resolve({ results: [], note: "No external channel is set. (Telegram also needs TELEGRAM_BOT_TOKEN on the server.)" }) });
    render(<TradeAlertSettings />);
    await userEvent.click(screen.getByRole("button", { name: "Send test alert" }));
    expect(await screen.findByText(/Telegram also needs TELEGRAM_BOT_TOKEN on the server/)).toBeInTheDocument();
  });
});

describe("alert sound (this device)", () => {
  it("is on by default; switching it off is remembered at once, without saving", async () => {
    localStorage.clear();
    render(<TradeAlertSettings />);
    const box = screen.getByRole("checkbox", { name: "Play a sound for new alerts (this device)" });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(box).not.toBeChecked();
    expect(localStorage.getItem("tradebuddy.actionSound")).toBe("off");
    expect(screen.getByRole("button", { name: "Play urgent alarm" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play regular alert" })).toBeInTheDocument();
  });

  it("plays loud by default; the volume choice is remembered on this device", async () => {
    localStorage.clear();
    render(<TradeAlertSettings />);
    const volume = screen.getByRole("combobox", { name: "Alert sound volume" });
    expect(volume).toHaveValue("loud");
    await userEvent.selectOptions(volume, "max");
    expect(localStorage.getItem("tradebuddy.alertVolume")).toBe("max");
  });

  it("each kind of alert has its own tune - the recorded warning and digital by default, any tune can be picked", async () => {
    localStorage.clear();
    render(<TradeAlertSettings />);
    const urgent = screen.getByRole("combobox", { name: "Urgent alarm tune" });
    const notice = screen.getByRole("combobox", { name: "Regular alert tune" });
    expect(urgent).toHaveValue("tithuh");
    expect(notice).toHaveValue("digital");
    expect(within(urgent).getAllByRole("option").map((option) => option.textContent)).toEqual(["Tithuh warning", "Alarm", "Siren", "Digital", "Bell", "Chime", "Ding-dong", "Marimba"]);
    await userEvent.selectOptions(urgent, "siren");
    await userEvent.selectOptions(notice, "dingDong");
    expect(localStorage.getItem("tradebuddy.alertTune.urgent")).toBe("siren");
    expect(localStorage.getItem("tradebuddy.alertTune.notice")).toBe("dingDong");
  });
});

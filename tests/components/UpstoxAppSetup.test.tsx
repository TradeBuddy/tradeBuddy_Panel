import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UpstoxAppStatusDto } from "../../src/api/types";

const save = vi.fn();
const remove = vi.fn();
let status: UpstoxAppStatusDto | undefined;

vi.mock("../../src/api/connectionApi", () => ({
  useGetUpstoxAppQuery: () => ({ data: status }),
  useSaveUpstoxAppMutation: () => [save, { isLoading: false, error: undefined }] as const,
  useRemoveUpstoxAppMutation: () => [remove, { isLoading: false }] as const,
}));

import { UpstoxAppSetup } from "../../src/components/UpstoxAppSetup";

const NOT_SET: UpstoxAppStatusDto = {
  configured: false,
  apiKey: null,
  updatedAt: null,
  redirectUri: "https://tradebuddy.example/backend/api/v1/connection/callback",
  webhookUrl: "https://tradebuddy.example/backend/api/v1/connection/upstox/webhook",
};

beforeEach(() => {
  vi.clearAllMocks();
  save.mockReturnValue({ unwrap: () => Promise.resolve(NOT_SET) });
  status = NOT_SET;
});

describe("UpstoxAppSetup", () => {
  it("shows the exact redirect and webhook URLs to register, then saves the trimmed key and secret", async () => {
    render(<UpstoxAppSetup />);

    expect(screen.getByText(NOT_SET.redirectUri)).toBeTruthy();
    expect(screen.getByText(NOT_SET.webhookUrl!)).toBeTruthy();

    await userEvent.type(screen.getByLabelText("API Key"), "  my-app-key-123 ");
    await userEvent.type(screen.getByLabelText("API Secret"), "s3cr3t");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(save).toHaveBeenCalledWith({ apiKey: "my-app-key-123", apiSecret: "s3cr3t" });
  });

  it("once saved, shows the key (never a secret) with change and remove", async () => {
    status = { ...NOT_SET, configured: true, apiKey: "my-app-key-123", updatedAt: "2026-11-18T05:00:00.000Z" };
    render(<UpstoxAppSetup />);

    expect(screen.getByText("my-app-key-123")).toBeTruthy();
    expect(screen.queryByLabelText("API Secret")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(remove).toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByLabelText("API Secret")).toBeTruthy();
  });
});

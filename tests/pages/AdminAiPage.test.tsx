import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const save = vi.fn();
let ai: Record<string, unknown>;
const mutation = (fn: (...a: unknown[]) => unknown = vi.fn()) => [(...a: unknown[]) => ({ unwrap: () => Promise.resolve(fn(...a)) }), { isLoading: false, reset: vi.fn() }];
vi.mock("../../src/api/aiAdminApi", () => ({
  useGetAiAdminQuery: () => ({ data: ai, refetch: vi.fn() }),
  useSaveAiAdminMutation: () => mutation(save),
  useRemoveAiKeyMutation: () => mutation(),
  useTestAiMutation: () => mutation(),
}));
const { AdminAiPage } = await import("../../src/pages/AdminAiPage");
const { AiReviewNote } = await import("../../src/components/AiReviewNote");

beforeEach(() => {
  save.mockReset();
  ai = { configured: true, source: "ADMIN", keyHint: "WXYZ", keyUnreadable: false, model: "gpt-4o", mode: "SHOW", refreshMinutes: 15, maxReviewsPerHour: 60, reviewsLastHour: 3, pausedUntil: null, lastError: null, recent: [] };
});

describe("AdminAiPage", () => {
  it("shows only the end of the saved key and leaves it out of a save when untouched", async () => {
    render(<AdminAiPage />);
    expect(screen.getByText(/ending in WXYZ/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Can hold back/));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ model: "gpt-4o", mode: "DECIDE", refreshMinutes: 15, maxReviewsPerHour: 60 }));
  });
  it("sends a new key and clears the box", async () => {
    render(<AdminAiPage />);
    const box = screen.getByPlaceholderText(/keep the saved key/) as HTMLInputElement;
    fireEvent.change(box, { target: { value: " sk-new-key-1234567890 " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(save.mock.calls[0][0]).toMatchObject({ apiKey: "sk-new-key-1234567890" }));
    await waitFor(() => expect(box.value).toBe(""));
  });
});

it("AiReviewNote shows the verdict with its reason, and nothing without one", () => {
  const { container, rerender } = render(<AiReviewNote />);
  expect(container.textContent).toBe("");
  rerender(<AiReviewNote review={{ verdict: "WATCH", reason: "Results are due today.", reviewedAt: "", applied: true }} />);
  expect(container.textContent).toContain("AI check: wait - Results are due today.");
});

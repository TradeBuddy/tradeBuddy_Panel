import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../src/features/theme/ThemeProvider", () => ({ useAppTheme: () => ({ dark: false, toggleTheme: vi.fn() }) }));
vi.mock("../../src/api/baseApi", () => ({ getToken: () => null }));

import { PrivacyPage, TermsPage } from "../../src/pages/legal/LegalPages";
import { TERMS_VERSION } from "../../src/features/legal/legal";

const at = (ui: JSX.Element) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("Terms of Use", () => {
  it("states education-and-research only, no advice, no real trades, with the version", () => {
    at(<TermsPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Terms of Use" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Education and research only - no investment advice/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /We never trade or hold funds for you/ })).toBeTruthy();
    expect(screen.getByText(new RegExp(`Version ${TERMS_VERSION}`))).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toBeTruthy();
  });
});

describe("Privacy Policy", () => {
  it("names each data processor and the user's rights", () => {
    at(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeTruthy();
    for (const processor of ["Razorpay", "OpenAI", "Telegram"]) {
      expect(screen.getAllByText(processor).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("heading", { name: /Your rights/ })).toBeTruthy();
    expect(screen.getByText(/never sell your data/)).toBeTruthy();
  });
});

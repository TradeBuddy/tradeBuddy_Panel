import "@testing-library/jest-dom/vitest";

// Components read the theme through useAppTheme, which throws outside <ThemeProvider>. Tests render components on
// their own, so outside a provider they get the light theme instead (inside one, the real context is used).
vi.mock("../src/features/theme/ThemeProvider", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/features/theme/ThemeProvider")>();
  return {
    ...actual,
    useAppTheme: () => {
      try {
        return actual.useAppTheme();
      } catch {
        return { theme: "light" as const, dark: false, setTheme: () => undefined, toggleTheme: () => undefined };
      }
    },
  };
});

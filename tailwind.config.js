/** @type {import('tailwindcss').Config} */
export default {
  // ThemeProvider applies `.dark` to <html>. Tailwind 3.4's supported class
  // strategy keeps dark:* utilities tied to the app theme instead of the OS
  // prefers-color-scheme setting.
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        surface: "rgb(var(--tw-surface) / <alpha-value>)",
        "surface-alt": "rgb(var(--tw-surface-alt) / <alpha-value>)",
        "surface-sunken": "rgb(var(--tw-surface-sunken) / <alpha-value>)",
        border: "rgb(var(--tw-border) / <alpha-value>)",
        "border-strong": "rgb(var(--tw-border-strong) / <alpha-value>)",
        ink: "rgb(var(--tw-ink) / <alpha-value>)",
        "ink-muted": "rgb(var(--tw-ink-muted) / <alpha-value>)",
        "ink-faint": "rgb(var(--tw-ink-faint) / <alpha-value>)",
        primary: {
          DEFAULT: "rgb(var(--tw-primary) / <alpha-value>)",
          dark: "rgb(var(--tw-primary-dark) / <alpha-value>)",
          soft: "rgb(var(--tw-primary-soft) / <alpha-value>)",
        },
        profit: {
          DEFAULT: "rgb(var(--tw-profit) / <alpha-value>)",
          soft: "rgb(var(--tw-profit-soft) / <alpha-value>)",
        },
        loss: {
          DEFAULT: "rgb(var(--tw-loss) / <alpha-value>)",
          soft: "rgb(var(--tw-loss-soft) / <alpha-value>)",
        },
        warn: {
          DEFAULT: "rgb(var(--tw-warn) / <alpha-value>)",
          soft: "rgb(var(--tw-warn-soft) / <alpha-value>)",
        },
      },
      fontFamily: {
        // sans: ["var(--font-sans)", "Onest", "sans-serif"],
        // display: ["var(--font-display)", "Sora", "sans-serif"],
        sans: ["var(--app-font)", "Montserrat", "Arial", "Helvetica", "sans-serif"],
        display: ["var(--app-font)", "Montserrat", "Arial", "Helvetica", "sans-serif"],
      },
      fontSize: {
        "2xs": ["0.75rem", { lineHeight: "1.1rem" }],
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "6px",
        lg: "8px",
        xl: "12px",
        "2xl": "16px",
        "3xl": "20px",
        full: "9999px",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(16, 24, 40, 0.05)",
        DEFAULT: "0 1px 3px rgba(16, 24, 40, 0.08)",
        md: "0 10px 30px rgba(16, 24, 40, 0.08)",
        lg: "0 20px 40px rgba(16, 24, 40, 0.12)",
      },
      backgroundImage: {
        "hero-gradient": "linear-gradient(135deg, #ffffff 55%, #eaf1ff 100%)",
        "hero-glow": "linear-gradient(to left, rgba(37,99,235,0.07), transparent)",
      },
      borderWidth: {
        3: "3px",
      },
    },
  },
  plugins: [],
};

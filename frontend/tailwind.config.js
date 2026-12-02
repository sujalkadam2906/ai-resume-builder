/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        forma: {
          navy: "#0F172A",
          "deep-navy": "#090D16",
          ivory: "#F8FAFC",
          "ivory-subtle": "#F1F5F9",
          white: "#FFFFFF",
          muted: "#64748B",
          border: "#E2E8F0",
          "border-dark": "#232F46",
          emerald: "#10B981",
          "emerald-light": "#D1FAE5",
          "emerald-hover": "#059669",
          indigo: "#6366F1",
          "indigo-hover": "#4F46E5",
          gold: "#818CF8",
          "gold-light": "#EEF2FF",
          "gold-dark": "#4F46E5",
        },
        background: {
          DEFAULT: "var(--bg-primary)",
          subtle: "var(--bg-subtle)",
        },
        surface: {
          DEFAULT: "var(--surface-bg)",
          elevated: "var(--surface-elevated)",
          border: "var(--surface-border)",
        },
        brand: {
          primary: "var(--brand-primary)",
          hover: "var(--brand-hover)",
          secondary: "var(--brand-secondary)",
          accent: "var(--brand-accent)",
          gold: "var(--brand-accent)",
        },
        text: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
      },
      fontFamily: {
        serif: ["Newsreader", "Playfair Display", "Georgia", "serif"],
        sans: ["Plus Jakarta Sans", "Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      boxShadow: {
        subtle: "0 1px 2px rgba(2, 6, 23, 0.12)",
        card: "0 8px 24px -4px rgba(2, 6, 23, 0.18), 0 2px 6px -1px rgba(2, 6, 23, 0.10)",
        elevated: "0 20px 35px -10px rgba(2, 6, 23, 0.35), 0 8px 16px -6px rgba(2, 6, 23, 0.2)",
        glow: "0 0 24px -4px rgba(99, 102, 241, 0.28)",
      },
      borderRadius: {
        forma: "0.625rem",
      },
    },
  },
  plugins: [],
}

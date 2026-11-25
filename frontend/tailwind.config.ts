import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--bg)",
        foreground: "var(--text-primary)",
        sidebar: {
          DEFAULT: "var(--surface-secondary)",
          hover: "var(--soft-green)",
          active: "var(--soft-green)",
        },
        card: {
          DEFAULT: "var(--surface)",
          hover: "var(--surface-secondary)",
          border: "var(--border)",
        },
        surface: {
          DEFAULT: "var(--surface)",
          secondary: "var(--surface-secondary)",
          subtle: "var(--bg)",
        },
        primary: {
          DEFAULT: "var(--primary)",
          hover: "var(--primary-hover)",
          foreground: "var(--primary-foreground)",
          glow: "rgba(50, 111, 101, 0.2)",
        },
        "soft-green": {
          DEFAULT: "var(--soft-green)",
          foreground: "var(--soft-green-text)",
        },
        "soft-blue": {
          DEFAULT: "var(--soft-blue)",
          foreground: "var(--soft-blue-text)",
        },
        accent: {
          green: "var(--soft-green)",
          blue: "var(--soft-blue)",
          blueAccent: "var(--blue-accent)",
          gold: "#8A5E08",
          cyan: "var(--primary)",
          purple: "#6A5CA8",
          rose: "#A32645",
          emerald: "#28594F",
        },
        text: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        border: {
          DEFAULT: "var(--border)",
          subtle: "var(--border)",
          active: "var(--primary)",
        },
      },
      fontFamily: {
        sans: ["var(--font-be-vietnam-pro)", "Be Vietnam Pro", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        display: ["var(--font-be-vietnam-pro)", "Be Vietnam Pro", "sans-serif"],
      },
      boxShadow: {
        glow: "0 4px 16px -4px rgba(50, 111, 101, 0.18)",
        "glow-gold": "0 4px 16px -4px rgba(138, 94, 8, 0.16)",
        "glow-cyan": "0 4px 16px -4px rgba(36, 79, 104, 0.18)",
        card: "0 10px 30px -12px rgba(47, 53, 50, 0.08)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;

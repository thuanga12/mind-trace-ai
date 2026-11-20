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
        background: "#0B0916",
        foreground: "#F7F5FF",
        sidebar: {
          DEFAULT: "#090813",
          hover: "#141126",
          active: "#1E1838",
        },
        card: {
          DEFAULT: "#171329",
          hover: "#1F1A37",
          border: "#302848",
        },
        surface: {
          secondary: "#211B38",
          subtle: "#120E22",
        },
        primary: {
          DEFAULT: "#6457E8",
          hover: "#786DF0",
          glow: "rgba(100, 87, 232, 0.35)",
        },
        accent: {
          gold: "#FFCB24",
          goldGlow: "rgba(255, 203, 36, 0.3)",
          cyan: "#49C8DC",
          cyanGlow: "rgba(73, 200, 220, 0.3)",
          purple: "#9D4EDD",
          rose: "#FF4D8D",
          emerald: "#10B981",
        },
        text: {
          primary: "#F7F5FF",
          secondary: "#A6A0BF",
          muted: "#716A8E",
        },
        border: {
          DEFAULT: "#302848",
          subtle: "rgba(48, 40, 72, 0.6)",
          active: "#6457E8",
        },
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 25px -5px rgba(100, 87, 232, 0.25)",
        "glow-gold": "0 0 25px -5px rgba(255, 203, 36, 0.25)",
        "glow-cyan": "0 0 25px -5px rgba(73, 200, 220, 0.25)",
        card: "0 8px 32px 0 rgba(0, 0, 0, 0.37)",
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "astra-gradient": "linear-gradient(135deg, #6457E8 0%, #8B5CF6 50%, #FFCB24 100%)",
        "purple-card-gradient": "linear-gradient(180deg, rgba(33, 27, 56, 0.8) 0%, rgba(23, 19, 41, 0.95) 100%)",
        "gold-card-gradient": "linear-gradient(135deg, rgba(255, 203, 36, 0.15) 0%, rgba(100, 87, 232, 0.1) 100%)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;


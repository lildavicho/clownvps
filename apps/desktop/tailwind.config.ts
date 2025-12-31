import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "hsl(var(--bg))",
        panel: "hsl(var(--panel))",
        "panel-2": "hsl(var(--panel-2))",
        border: "hsl(var(--border))",
        "border-hover": "hsl(var(--border-hover))",
        text: "hsl(var(--text))",
        "text-secondary": "hsl(var(--text-secondary))",
        muted: "hsl(var(--muted))",
        accent: "hsl(var(--accent))",
        "accent-hover": "hsl(var(--accent-hover))",
        "accent-light": "hsl(var(--accent-light))",
        "accent-2": "hsl(var(--accent-2))",
        "accent-2-hover": "hsl(var(--accent-2-hover))",
        success: "hsl(var(--success))",
        "success-light": "hsl(var(--success-light))",
        warning: "hsl(var(--warning))",
        "warning-light": "hsl(var(--warning-light))",
        danger: "hsl(var(--danger))",
        "danger-light": "hsl(var(--danger-light))",
        info: "hsl(var(--info))",
        "info-light": "hsl(var(--info-light))",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.25rem",
      },
      animation: {
        "spin-slow": "spin 2s linear infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;

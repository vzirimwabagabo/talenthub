import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1B2D32",
        brand: {
          50: "#F0F6F7",
          100: "#DCEAEC",
          200: "#B8D5D9",
          500: "#336E78",
          600: "#26565F",
          700: "#1E464E",
          800: "#17373D",
          900: "#112A2F",
        },
        peach: {
          50: "#FDF3EF",
          100: "#FADFD6",
          200: "#F5C1AF",
          400: "#F2A388",
          500: "#E88D6F",
          600: "#D47252",
          700: "#A44B2F",
        },
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        display: ["system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        soft: "0 10px 28px -18px rgba(23, 55, 61, 0.22)",
      },
    },
  },
  plugins: [],
} satisfies Config;

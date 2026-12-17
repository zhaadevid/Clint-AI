/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        ink: {
          900: "#0b1020",
          800: "#121a33",
          700: "#1c2747",
          600: "#2b3a66",
        },
        brand: {
          50: "#eef5ff",
          100: "#dbe8ff",
          200: "#bfd5ff",
          300: "#94b6ff",
          400: "#6088ff",
          500: "#3b5ef5",
          600: "#2741db",
          700: "#1f33ad",
        },
        accent: {
          DEFAULT: "#0ea5a4",
          light: "#5eead4",
          dark: "#0f766e",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.06), 0 8px 24px -12px rgba(15, 23, 42, 0.12)",
        soft: "0 1px 2px rgba(15, 23, 42, 0.04)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
    },
  },
  plugins: [],
};
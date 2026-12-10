import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/*
 * Theme: Tailwind's cool slate neutrals and blue primary for content, with
 * the app chrome (sidebar, mobile header, planning class headers) in "ink",
 * a deep indigo-navy taken from indigo dye. Status colours (emerald, amber,
 * red) are reserved for machine and job state.
 */
const ink = {
  50: "#eef0f8",
  100: "#d5daee",
  200: "#b4bddb",
  300: "#8f9bc8",
  400: "#6674ad",
  500: "#46549a",
  600: "#344183",
  700: "#27346a",
  800: "#1a2550",
  900: "#111a3a",
  950: "#0a1026",
};

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        ink,
      },
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "Inter",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      // The components use several Tailwind v4 class names (shadow-xs,
      // shadow-2xs, blur-xs, rounded-xs, outline-hidden). This project runs
      // Tailwind 3.4, which does not generate them, so they are defined here
      // with Tailwind v4's own values.
      boxShadow: {
        "2xs": "0 1px rgb(0 0 0 / 0.05)",
        xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
      },
      blur: {
        xs: "4px",
      },
      borderRadius: {
        xs: "2px",
      },
    },
  },
  plugins: [
    plugin(({ addUtilities }) => {
      addUtilities({
        ".outline-hidden": {
          outline: "2px solid transparent",
          "outline-offset": "2px",
        },
      });
    }),
  ],
};
export default config;

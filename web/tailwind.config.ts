import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/*
 * "Warm paper" light theme.
 *
 * The app styles everything with Tailwind's slate (neutrals) and blue (primary)
 * scales, so the theme is applied by remapping those scales here instead of
 * editing hundreds of components. gray is mapped to the same neutrals so the
 * few gray-* uses match.
 *
 *   slate-50  #f6f5f4  page canvas          slate-200 #e5e2de  hairline borders
 *   slate-500 #6f6b65  muted text (AA)      slate-900 #1c1a17  primary text
 *   blue-600  #006ad0  primary action, AA on white and on the canvas
 *
 * Status colours (emerald / amber / red) are untouched: keep them for machine
 * and job state only.
 */
const warmNeutral = {
  50: "#f6f5f4",
  100: "#efedea",
  200: "#e5e2de",
  300: "#d3cfc9",
  400: "#a19d97",
  500: "#6f6b65",
  600: "#57534e",
  700: "#44403c",
  800: "#2e2b28",
  900: "#1c1a17",
  950: "#12110f",
};

const primaryBlue = {
  50: "#f2f8fe",
  100: "#e6f3fe",
  200: "#c6e2fc",
  300: "#94c8f8",
  400: "#4fa3ee",
  500: "#0075de",
  600: "#006ad0",
  700: "#0058ad",
  800: "#00478c",
  900: "#003a72",
  950: "#00254a",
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
        slate: warmNeutral,
        gray: warmNeutral,
        blue: primaryBlue,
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
      // Tailwind 3.4, which does not generate them, so they are defined here.
      boxShadow: {
        "2xs": "0 1px 0 0 rgb(28 26 23 / 0.04)",
        xs: "0 1px 2px 0 rgb(28 26 23 / 0.05)",
        sm: "0 1px 2px 0 rgb(28 26 23 / 0.06), 0 1px 1px -1px rgb(28 26 23 / 0.04)",
        DEFAULT:
          "0 1px 3px 0 rgb(28 26 23 / 0.07), 0 1px 2px -1px rgb(28 26 23 / 0.05)",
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

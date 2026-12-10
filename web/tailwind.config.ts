import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/*
 * Theme colours come from CSS variables defined in app/palettes.css, so a
 * palette can be switched without touching components:
 *   slate/gray -> neutrals, blue -> accent, ink and indigo -> deep accent
 *   (chrome and secondary actions),
 *   white -> near-white surface.
 * Status colours (emerald, amber, red) stay Tailwind defaults and are reserved
 * for machine and job state.
 */
const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const fromVars = (prefix: string) =>
  Object.fromEntries(
    steps.map((s) => [s, `rgb(var(--${prefix}-${s}) / <alpha-value>)`]),
  );
const neutral = fromVars("n");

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
        white: "rgb(var(--surface) / <alpha-value>)",
        slate: neutral,
        gray: neutral,
        blue: fromVars("a"),
        ink: fromVars("ink"),
        // Secondary actions (outward, import) and some status badges: a deeper
        // shade of the accent, so they match every palette.
        indigo: fromVars("ink"),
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

import type { CSSProperties } from 'react';

/**
 * One hue per area of the app, like swatches on a dye card. Used for sidebar
 * icons and the active item, dashboard tiles, and the spectrum band.
 * These are fixed hues; the palette in app/palettes.css drives everything else.
 *   solid:  icon and fill colour on light surfaces (AA on white for icons/large text)
 *   soft:   tinted background on light surfaces
 *   onDark: icon and indicator colour on the dark sidebar
 */
export interface ModuleHue {
  solid: string;
  soft: string;
  onDark: string;
}

export const HUES = {
  lagoon: { solid: '#0e7490', soft: '#cffafe', onDark: '#22d3ee' },
  sky: { solid: '#0369a1', soft: '#e0f2fe', onDark: '#38bdf8' },
  indigo: { solid: '#4f46e5', soft: '#e0e7ff', onDark: '#818cf8' },
  violet: { solid: '#7c3aed', soft: '#ede9fe', onDark: '#a78bfa' },
  fuchsia: { solid: '#a21caf', soft: '#fae8ff', onDark: '#e879f9' },
  rose: { solid: '#e11d48', soft: '#ffe4e6', onDark: '#fb7185' },
  orange: { solid: '#c2410c', soft: '#ffedd5', onDark: '#fb923c' },
  teal: { solid: '#0f766e', soft: '#ccfbf1', onDark: '#2dd4bf' },
  lime: { solid: '#4d7c0f', soft: '#ecfccb', onDark: '#a3e635' },
} satisfies Record<string, ModuleHue>;

export type HueName = keyof typeof HUES;

/** The dye spectrum: the signature band at the top of the sidebar. */
export const SPECTRUM =
  'linear-gradient(90deg, #22d3ee, #38bdf8, #818cf8, #a78bfa, #e879f9, #fb7185, #fb923c, #facc15)';

/** Round swatch used for the logo mark and the Colors tile. */
export const SPECTRUM_SWATCH =
  'conic-gradient(from 200deg, #22d3ee, #38bdf8, #818cf8, #a78bfa, #e879f9, #fb7185, #fb923c, #facc15, #a3e635, #22d3ee)';

/** CSS variables for a hue, for use with Tailwind arbitrary values like bg-[var(--hue-soft)]. */
export function hueVars(name: HueName): CSSProperties {
  const h = HUES[name];
  return { '--hue': h.solid, '--hue-soft': h.soft, '--hue-dark': h.onDark } as CSSProperties;
}

/** Hues used to tell machine classes apart. Rose is left out: it reads as an error. */
const CLASS_HUES: HueName[] = ['sky', 'violet', 'orange', 'teal', 'fuchsia', 'lime', 'indigo', 'lagoon'];

/** A stable hue for a name (for example a machine class), so it keeps its colour everywhere. */
export function hueForKey(key: string): ModuleHue {
  let sum = 0;
  for (const ch of key.toUpperCase()) sum = (sum * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[CLASS_HUES[sum % CLASS_HUES.length]];
}

/** The spectrum running top to bottom, for the page-title swatch. */
const SPECTRUM_VERTICAL =
  'linear-gradient(180deg, #22d3ee, #818cf8, #e879f9, #fb7185, #fb923c, #facc15)';

/**
 * Module colour for each route. A master's pages use the same colour as its
 * dashboard tile; operational areas use their sidebar group's colour.
 * Longest matching prefix wins.
 */
const ROUTE_HUES: { prefix: string; hue: HueName; spectrum?: boolean }[] = [
  { prefix: '/dashboard', hue: 'lagoon', spectrum: true },
  { prefix: '/inward', hue: 'sky' },
  { prefix: '/outward', hue: 'sky' },
  { prefix: '/lab', hue: 'violet' },
  { prefix: '/recipes', hue: 'violet' },
  { prefix: '/programs', hue: 'indigo' },
  { prefix: '/planning', hue: 'indigo' },
  { prefix: '/breakdowns', hue: 'rose' },
  { prefix: '/customers', hue: 'sky' },
  { prefix: '/weavers', hue: 'violet' },
  { prefix: '/qualities', hue: 'indigo' },
  { prefix: '/colors', hue: 'rose', spectrum: true },
  { prefix: '/machines', hue: 'orange' },
  { prefix: '/processes', hue: 'teal' },
  { prefix: '/chemicals', hue: 'lime' },
  { prefix: '/users', hue: 'fuchsia' },
];

function routeMatch(path: string) {
  return ROUTE_HUES.filter((r) => path === r.prefix || path.startsWith(r.prefix + '/')).sort(
    (a, b) => b.prefix.length - a.prefix.length,
  )[0];
}

/** Module colour for a route, so the sidebar, dashboard tiles and pages agree. */
export function hueForPath(path: string): HueName {
  return routeMatch(path)?.hue ?? 'lagoon';
}

/**
 * CSS variables for the module a route belongs to. Set on <main> by the
 * dashboard layout; globals.css uses them for page titles, table headers and
 * row hover. --hue-bar is the title swatch (the spectrum on Dashboard and Colors).
 */
export function moduleStyleForPath(pathname: string | null): CSSProperties {
  const path = pathname ?? '';
  const match = routeMatch(path);
  const hue = HUES[match?.hue ?? 'lagoon'];
  return {
    '--hue': hue.solid,
    '--hue-soft': hue.soft,
    '--hue-dark': hue.onDark,
    '--hue-bar': match?.spectrum ? SPECTRUM_VERTICAL : hue.solid,
  } as CSSProperties;
}


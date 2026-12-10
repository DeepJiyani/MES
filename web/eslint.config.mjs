import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// Flat config (ESLint 9 / Next.js 16). Replaces the old .eslintrc.json, which extended
// "next/core-web-vitals" and "next/typescript".
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // New React Compiler-oriented rule in eslint-plugin-react-hooks 6+ (shipped with Next 16).
      // It flags the "set loading state, then fetch" effects used across the list/detail pages,
      // which were valid under the previous config. Kept visible as a warning so they can be
      // migrated gradually instead of rewriting ~60 working effects in one go.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
]);

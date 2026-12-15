// Generates src/app/theme-pull-cord.css: the discrete color-blend steps
// ThemePullCord.tsx's drag interaction uses to live-blend every theme
// token between dark and light as the cord is pulled. A real build-time
// file (imported as a normal stylesheet), not a runtime-computed <style>
// tag — this app has no CSP to fight (unlike the Astro site's own
// equivalent script, scripts/generate-theme-pull-css.mjs at the repo
// root, which this one is adapted from), but generating it once at
// build time is still simpler and cheaper than recomputing 21 steps'
// worth of color-mix math in the browser on every drag frame. Run via
// `pnpm run theme-pull-css`, and automatically on every build via the
// `build` script.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const outFile = path.join(root, 'src/app/theme-pull-cord.css');

/** @typedef {[string, string, string]} TokenPair — [name, darkValue, lightValue] */

/** @type {TokenPair[]} */
// Hand-kept in sync with the @theme block and :root[data-theme='light']
// override in src/app/globals.css.
const TOKENS = [
  ['--color-bg', '#0a0a0b', '#f4f4f5'],
  ['--color-bg-elevated', '#121214', '#ffffff'],
  ['--color-surface', '#18181b', '#fcfcfd'],
  ['--color-border', '#27272a', '#e4e4e7'],
  ['--color-border-strong', '#3f3f46', '#d4d4d8'],
  ['--color-text', '#f4f4f5', '#18181b'],
  ['--color-text-muted', '#a1a1aa', '#52525b'],
  ['--color-neon', '#ffffff', '#18181b'],
  ['--color-neon-soft', '#e4e4e7', '#3f3f46'],
  ['--color-neon-dim', 'rgba(255, 255, 255, 0.1)', 'rgba(0, 0, 0, 0.06)'],
  ['--color-orb-purple', '#ffffff', '#18181b'],
  ['--color-orb-blue', '#d4d4d8', '#71717a'],
  ['--color-success', '#ffffff', '#18181b'],
  ['--color-success-soft', '#e4e4e7', '#3f3f46'],
  ['--color-warn', '#d4d4d8', '#71717a'],
  // --color-danger is deliberately left out — identical in both themes
  // (the one universal exception, see globals.css), so blending it
  // would be a no-op.
];

// Must match the `STEPS` constant in ThemePullCord.tsx.
const STEPS = 20;

/** @param {string} input @returns {[number, number, number, number]} */
function parseColor(input) {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(input);
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 1];
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+))?\s*\)$/i.exec(input);
  if (rgba) {
    return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] !== undefined ? Number(rgba[4]) : 1];
  }
  throw new Error(`generate-theme-pull-css: unrecognized color "${input}"`);
}

/** @param {string} darkStr @param {string} lightStr @param {number} towardLight */
function mix(darkStr, lightStr, towardLight) {
  const d = parseColor(darkStr);
  const l = parseColor(lightStr);
  const r = d[0] + (l[0] - d[0]) * towardLight;
  const g = d[1] + (l[1] - d[1]) * towardLight;
  const b = d[2] + (l[2] - d[2]) * towardLight;
  const a = d[3] + (l[3] - d[3]) * towardLight;
  return `rgba(${r.toFixed(1)}, ${g.toFixed(1)}, ${b.toFixed(1)}, ${a.toFixed(3)})`;
}

/** @param {boolean} startingDark */
function stepRules(startingDark) {
  let css = '';
  for (let i = 0; i <= STEPS; i++) {
    const towardLight = startingDark ? i / STEPS : 1 - i / STEPS;
    const selector = startingDark
      ? `:root:not([data-theme='light'])[data-theme-pull="${i}"]`
      : `:root[data-theme='light'][data-theme-pull="${i}"]`;
    const decls = TOKENS.map(([name, dark, light]) => `${name}:${mix(dark, light, towardLight)};`).join('');
    css += `${selector}{${decls}}\n`;
  }
  return css;
}

const banner = `/* GENERATED FILE — do not hand-edit.
 * Run \`pnpm run theme-pull-css\` (or \`pnpm build\`, which runs it as
 * part of the build script) to regenerate after changing the TOKENS
 * list in scripts/generate-theme-pull-css.mjs, which must itself be
 * kept in sync with src/app/globals.css's @theme block and
 * :root[data-theme='light'] override. See ThemePullCord.tsx. */\n`;

writeFileSync(outFile, banner + stepRules(true) + stepRules(false));
console.log(`[theme-pull-css] wrote ${path.relative(root, outFile)}`);

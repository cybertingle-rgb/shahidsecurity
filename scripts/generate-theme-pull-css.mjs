// Generates src/styles/theme-pull-cord.css: the discrete color-blend
// steps ThemePullCord.astro's drag interaction uses to live-blend every
// theme token between dark and light as the cord is pulled. This has to
// be a real build-time-generated FILE (imported as a normal stylesheet),
// not a dynamically computed <style set:html> tag inside the component
// — Astro's CSP integration hashes inline <style>/<script> tags by
// statically reading their literal source text, which doesn't see the
// runtime string this content used to be built from, so the hash it
// emitted never matched the rendered tag and the browser silently
// dropped the whole block under this site's CSP (no 'unsafe-inline' for
// style-src). An external stylesheet needs no hash at all — style-src
// already allows 'self'. Run via `pnpm run theme-pull-css`, and
// automatically on every build via the `prebuild` script.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const outFile = path.join(root, 'src/styles/theme-pull-cord.css');

/** @typedef {[string, string, string]} TokenPair — [name, darkValue, lightValue] */

/** @type {TokenPair[]} */
// Hand-kept in sync with the @theme block and :root[data-theme='light']
// override in src/styles/global.css. Tokens identical in both themes
// (the accent hues themselves, which don't change with theme) are left
// out, since blending them would be a no-op.
const TOKENS = [
  ['--color-bg', '#0b0a14', '#f5f3fc'],
  ['--color-bg-elevated', '#15131f', '#fbfaff'],
  ['--color-surface', '#1c1929', '#efeafb'],
  ['--color-border', '#2c273c', '#dcd4f2'],
  ['--color-border-strong', '#423a59', '#c3b6e8'],
  ['--color-text', '#f5f3fa', '#221c35'],
  ['--color-text-muted', '#ada6c2', '#5c5570'],
  ['--color-neon-dim', 'rgba(121, 86, 232, 0.16)', 'rgba(121, 86, 232, 0.08)'],
  ['--glass-sheen', 'rgba(255, 255, 255, 0.12)', 'rgba(255, 255, 255, 0.6)'],
  ['--glass-rim-a', 'rgba(201, 187, 250, 0.65)', 'rgba(255, 255, 255, 0.9)'],
  ['--glass-rim-b', 'rgba(232, 121, 185, 0.12)', 'rgba(121, 86, 232, 0.14)'],
  ['--glass-rim-c', 'rgba(131, 216, 245, 0.35)', 'rgba(232, 121, 185, 0.32)'],
  ['--glass-rim-a-hover', 'rgba(201, 187, 250, 0.85)', 'rgba(255, 255, 255, 1)'],
  ['--glass-rim-b-hover', 'rgba(232, 121, 185, 0.2)', 'rgba(121, 86, 232, 0.2)'],
  ['--glass-rim-c-hover', 'rgba(131, 216, 245, 0.5)', 'rgba(232, 121, 185, 0.42)'],
  ['--glass-highlight', 'rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.75)'],
  ['--glass-highlight-hover', 'rgba(255, 255, 255, 0.3)', 'rgba(255, 255, 255, 0.88)'],
  ['--glass-glow-hover', 'rgba(121, 86, 232, 0.32)', 'rgba(121, 86, 232, 0.2)'],
  ['--glass-shadow', 'rgba(5, 4, 14, 0.65)', 'rgba(80, 60, 120, 0.18)'],
  ['--glass-shadow-hover', 'rgba(5, 4, 14, 0.72)', 'rgba(80, 60, 120, 0.26)'],
  ['--color-accent-text', '#c9bbfa', '#5b3fd6'],
  ['--color-accent-text-hover', '#e4d9ff', '#3f2a9e'],
  ['--color-accent-text-warm', '#f6c6e0', '#c23e8a'],
  ['--color-accent-text-warm-hover', '#e879b9', '#9c2a6d'],
];

// Must match the `STEPS` constant in ThemePullCord.astro's <script>.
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
 * Run \`pnpm run theme-pull-css\` (or \`pnpm build\`, which runs it via
 * prebuild) to regenerate after changing the TOKENS list in
 * scripts/generate-theme-pull-css.mjs, which must itself be kept in
 * sync with src/styles/global.css's @theme block and
 * :root[data-theme='light'] override. See ThemePullCord.astro. */\n`;

writeFileSync(outFile, banner + stepRules(true) + stepRules(false));
console.log(`[theme-pull-css] wrote ${path.relative(root, outFile)}`);

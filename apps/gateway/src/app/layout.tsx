import type { ReactNode } from 'react';
import './globals.css';

// Platform consolidation (docs/consolidation/UNIFIED_ARCHITECTURE.md): this
// is the ONE root layout for the whole app now that apps/admin and
// apps/learn have been merged in as app/admin/* and app/learn/* route
// segments instead of separately-deployed Next.js apps proxied to over
// HTTP. Next.js allows exactly one <html>/<body> pair per render tree, so
// it has to live here, not in app/admin/layout.tsx or app/learn/layout.tsx
// (those are nested layouts now — they add their own chrome around
// {children} without re-declaring html/body). The shared globals.css
// (merged from the near-identical apps/admin and apps/learn copies — same
// @theme tokens, apps/learn's had a few extra component classes apps/admin
// never used) is imported once, here, for the same reason.
//
// Still structurally inert for the Astro site's own traffic: every GET to
// a path outside /admin and /learn is served by the catch-all Route
// Handler (src/app/[[...slug]]/route.ts), which returns the Astro build's
// static HTML directly — Route Handlers don't render through layouts at
// all, so this file never wraps that content.
//
// Theme FOUC prevention — same technique, same storage key
// (`shahid-theme`) AND same default-light polarity as the Astro site's
// own BaseLayout.astro head script (`wantsLight = localStorage.getItem(
// 'shahid-theme') !== 'dark'`): this app is served from the same origin
// (platform-consolidation merge, see the comment above), so localStorage
// is already shared with the marketing site. Previously this script
// treated light as the opt-in and dark as the default — the opposite of
// the Astro site, which treats light as the default and dark as the
// opt-in — so a visitor with no stored preference saw light on the
// marketing site and then an unexplained switch to dark the moment they
// crossed into /admin or /learn, with no toggle ever touched. Matching
// the real default here means that jump no longer happens. Plain
// `dangerouslySetInnerHTML` rather than Astro's hashed-inline-script
// dance — this app has no CSP, so there's no hash to compute. Runs
// synchronously, before the body paints, so there's never a flash of
// the wrong theme while React hydrates.
const themeInitScript = `(function(){try{var t=localStorage.getItem('shahid-theme');if(t!=='dark'){document.documentElement.setAttribute('data-theme','light');}}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

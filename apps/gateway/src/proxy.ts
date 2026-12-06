import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Reconciles two conflicting trailing-slash conventions in one app (see
// next.config.mjs's skipTrailingSlashRedirect comment for why a single
// global `trailingSlash` setting can't do this): the Astro site uses
// trailingSlash: 'always', while the merged admin/learn route trees both
// use Next's own default (no trailing slash). This adds the slash only
// for paths the Astro catch-all route handler serves; /admin/* and
// /learn/* are real page routes of this same app now (platform
// consolidation, docs/consolidation/UNIFIED_ARCHITECTURE.md) and must be
// left alone entirely.
const EXEMPT_PREFIXES = ['/admin', '/learn'];
// apps/learn's own internal /admin/* route group (docs/consolidation/
// PLATFORM_AUDIT.md §8) duplicates apps/admin's /dashboard/learn/* —
// confirmed by direct diff to be the same features, not just similarly
// named (same logic, same imports restructured, cosmetic text only). Per
// the decision in docs/consolidation/UNIFIED_ARCHITECTURE.md §4.1,
// /admin/dashboard/learn/* is canonical; this keeps the duplicate
// genuinely unreachable rather than merely unlinked, now that it's a real
// route in this same app rather than a separate deployment behind a
// proxy. Removing this block makes it reachable again with no redeploy
// elsewhere, if that ever turns out to be wrong.
const BLOCKED_PREFIXES = ['/learn/admin'];

// Domain migration (docs/DOMAIN-MIGRATION-REPORT.md): shahidsecurity.com is
// the new canonical domain, parked alongside shahidiqbal.com on the same
// Hostinger website/app — both currently serve identical content. This flag
// is the single cutover switch: flipping it to true (and deploying) makes
// every request to an old-domain hostname 301 to the same path+query on the
// canonical domain, which is also when src/lib/site.ts's domain/url and
// astro.config.mjs's site should be switched in the same deploy — doing the
// canonical-metadata flip without this redirect live (or vice versa) leaves
// the two inconsistent with each other for however long the gap lasts.
// Flipped to true once shahidsecurity.com was confirmed (by the site owner,
// browser-side — see docs/DOMAIN-MIGRATION-REPORT.md) to actually serve the
// real site correctly.
//
// OLD_HOSTS previously got its own entries silently overwritten with
// CANONICAL_HOST during a repo-wide shahidiqbal.com -> shahidsecurity.com
// find-and-replace (the domain-migration email/content sweep) — making
// this a no-op (a host redirecting to itself) for as long as the domain
// ran on Hostinger's native DNS-level forwarding instead of this app, so
// nothing actually exercised the bug. Restored to the real old hostnames
// now that shahidiqbal.com is parked on this app again specifically so
// this redirect can give it working HTTPS, which Hostinger's DNS-only
// forwarding never provided.
const OLD_DOMAIN_REDIRECT_ENABLED = true;
const CANONICAL_HOST = 'shahidsecurity.com';
const OLD_HOSTS = ['shahidiqbal.com', 'www.shahidiqbal.com', 'www.shahidsecurity.com'];
// Next's own default redirect logic exempts a path whose last segment
// contains a dot (treated as a filename, e.g. /favicon.ico, /robots.txt,
// /sitemap-index.xml) — matched here for the same reason: those are real
// files in astro-dist/, not directory-style pages, and must never gain a
// trailing slash.
const HAS_FILE_EXTENSION = /\/[^/]+\.[^/]+$/;

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export default function proxy(request: NextRequest): NextResponse | undefined {
  const { pathname } = request.nextUrl;

  if (OLD_DOMAIN_REDIRECT_ENABLED && OLD_HOSTS.includes(request.nextUrl.hostname)) {
    const target = new URL(request.nextUrl.pathname + request.nextUrl.search, `https://${CANONICAL_HOST}`);
    return NextResponse.redirect(target, 301);
  }

  if (matchesPrefix(pathname, BLOCKED_PREFIXES)) {
    return new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (matchesPrefix(pathname, EXEMPT_PREFIXES)) {
    // These route trees use Next's own no-trailing-slash convention, but
    // every other page on this site (the Astro-served marketing pages)
    // uses a trailing slash — so a visitor who types or clicks
    // "/admin/" out of habit is a near-certainty, not an edge case.
    // skipTrailingSlashRedirect disables Next's own normalization for
    // the whole app, so without this, that trailing-slash request
    // matches no route here and falls straight through to the Astro
    // catch-all's 404 page instead of ever reaching /admin or /learn —
    // confirmed in production (shahidsecurity.com/admin/ served the
    // Astro site's branded 404, not this app). 308 preserves the
    // request method, so a POST to e.g. /admin/api/auth/login/ still
    // arrives as a POST, not downgraded to GET like a 301/302 would.
    if (pathname.length > 1 && pathname.endsWith('/')) {
      const canonical = pathname.slice(0, -1);
      return NextResponse.redirect(new URL(`${canonical}${request.nextUrl.search}`, request.url), 308);
    }
    return NextResponse.next();
  }
  if (pathname.endsWith('/') || HAS_FILE_EXTENSION.test(pathname)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL(`${pathname}/${request.nextUrl.search}`, request.url), 308);
}

export const config = {
  // Matches every path except Next's own internal/static ones — those
  // never need trailing-slash handling and must never be redirected.
  matcher: ['/((?!_next/static|_next/image).*)'],
};

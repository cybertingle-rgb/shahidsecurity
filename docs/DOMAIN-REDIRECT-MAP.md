# Domain Redirect Map — shahidiqbal.com → shahidsecurity.com

How the old-domain redirect actually works, implemented in `apps/gateway/src/proxy.ts` (gated behind `OLD_DOMAIN_REDIRECT_ENABLED`, currently `false` — see `DOMAIN-MIGRATION-REPORT.md`).

## The rule

A **host-based** 301, not a page-by-page list: any request whose `Host` header is one of the old hostnames gets redirected to the identical path and query string on the canonical host. Because the app already serves identical content on both hostnames today (same files, same database, same routing), a host-swap with the path preserved is exactly equivalent to an explicit page-to-page mapping for every current and future URL — without needing a redirect table that has to be kept in sync by hand as pages are added, renamed, or removed.

```
https://shahidiqbal.com/{anything}        → https://shahidsecurity.com/{anything}   (301)
https://www.shahidiqbal.com/{anything}    → https://shahidsecurity.com/{anything}   (301)
https://www.shahidsecurity.com/{anything} → https://shahidsecurity.com/{anything}   (301)
```

Query strings and the exact path (including trailing slash, where Astro's own `trailingSlash: 'always'` rule and the gateway's own per-prefix trailing-slash handling in `proxy.ts` already apply identically on both domains) are preserved automatically, since the redirect only swaps the hostname and reuses `request.nextUrl.pathname + request.nextUrl.search` verbatim.

## Worked examples

| Old URL | New URL | Status |
|---|---|---|
| `https://shahidiqbal.com/` | `https://shahidsecurity.com/` | 301 |
| `https://shahidiqbal.com/services/penetration-testing/` | `https://shahidsecurity.com/services/penetration-testing/` | 301 |
| `https://shahidiqbal.com/about/` | `https://shahidsecurity.com/about/` | 301 |
| `https://shahidiqbal.com/blog/ransomware-2026-trends/` | `https://shahidsecurity.com/blog/ransomware-2026-trends/` | 301 |
| `https://shahidiqbal.com/admin` | `https://shahidsecurity.com/admin` | 301 |
| `https://shahidiqbal.com/admin/dashboard/leads?status=new` | `https://shahidsecurity.com/admin/dashboard/leads?status=new` | 301 |
| `https://shahidiqbal.com/learn/` | `https://shahidsecurity.com/learn/` | 301 |
| `https://www.shahidiqbal.com/pricing/` | `https://shahidsecurity.com/pricing/` | 301 |
| `https://www.shahidsecurity.com/contact/` | `https://shahidsecurity.com/contact/` | 301 |
| `https://shahidiqbal.com/robots.txt` | `https://shahidsecurity.com/robots.txt` | 301 |

## What this rule deliberately does NOT do

- **No redirect loop**: the check only matches the three old hostnames explicitly listed (`OLD_HOSTS`); a request already arriving on the bare `shahidsecurity.com` host never matches, so it falls through to normal routing with no redirect at all.
- **No redirect chain**: the redirect happens in one hop, in the gateway's own request-handling layer (`proxy.ts`), before any of the existing trailing-slash or blocked-prefix logic runs — a request never bounces through an intermediate URL on its way to the final one.
- **No blanket redirect-everything-to-the-homepage**: every path is preserved exactly as requested; nothing is special-cased to land on `/`.
- **No path renaming**: this migration doesn't rename, merge, or remove any URL slug — only the hostname changes, so this map is complete by construction rather than needing a maintained list of exceptions.

## Verifying it once live

`scripts/verify-redirects.mjs` already exists in this repo, though it's purpose-built for the older WordPress-slug `.htaccess` redirect rules, not this domain migration — it's a useful pattern to copy (a small script hitting a list of URLs and asserting the status/`Location` header) rather than something to run as-is for this check. Once the cutover is deployed, confirm a representative set of old URLs (home, a service page, a blog post, `/admin`, `/learn`, `/robots.txt`) each return `301` with a `Location` header pointing at the matching `shahidsecurity.com` path — this session cannot run that check itself (no network access to either domain), so it needs to be run from outside this sandbox, or this session's network access widened to allow it.

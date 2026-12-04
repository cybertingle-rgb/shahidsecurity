# New Domain Architecture — shahidsecurity.com

Companion to `DOMAIN-MIGRATION-REPORT.md`. This describes the target architecture once the cutover flag is flipped — not a new architecture to be built, since it's identical to what already runs today, just under a different primary hostname.

## One app, one domain, no subdomains

```
                         shahidsecurity.com
                                 │
                 ┌───────────────┼───────────────┐
                 │               │               │
            /  (Astro)      /admin/*        /learn/*
         static site built   Next.js app     Next.js app
         at deploy time,     route tree,     route tree,
         served from         merged in       merged in
         apps/gateway's      (src/app/       (src/app/
         astro-dist copy     admin/*)        learn/*)
```

All three route trees are served by the **same single Next.js process** (`apps/gateway`, standalone output), which is the only way to satisfy "no subdomains at all" on Hostinger's one-Node-process-per-domain shared hosting — documented at length in `docs/consolidation/UNIFIED_ARCHITECTURE.md` from the Nov 9, 2026 platform-consolidation migration. This migration does not change that architecture at all; it changes which domain name points at it.

## Domain binding

- `shahidsecurity.com` is a **parked (alias) domain** on the same Hostinger website that already hosts `shahidiqbal.com` — not a separate website, not a separate deployment, not a copy of the database. Both hostnames currently resolve to the exact same files and the exact same database.
- Each has its own DNS zone and its own SSL certificate (both Let's Encrypt, Hostinger-managed), but share one `root_directory` and one running app.

## What "canonical" means here

Nothing about *where the app runs* changes at cutover. What changes is:
1. `apps/gateway/src/proxy.ts`'s `OLD_DOMAIN_REDIRECT_ENABLED` flips to `true` — old hostnames (`shahidiqbal.com`, `www.shahidiqbal.com`, `www.shahidsecurity.com`) get a 301 to the same path on `shahidsecurity.com`.
2. `src/lib/site.ts`'s `domain`/`url` and `astro.config.mjs`'s `site` flip to the new domain — every canonical tag, OG URL, JSON-LD `url` field, and sitemap entry the Astro site generates at build time switches to the new domain.
3. Nothing in `/admin/*` or `/learn/*`'s own code needs a change for this — no hardcoded domain string, no cookie-domain restriction, and CORS is already wildcarded across the public API routes that need it.

## Why no separate admin/learn subdomain was created

The brief for this migration was explicit that the previous Multi-Zones/subdomain architecture (`admin.shahidiqbal.com`, `learn.shahidiqbal.com`, each its own Hostinger-hosted Node.js process reached by proxy) was already deliberately eliminated in the Nov 9 consolidation, specifically because Hostinger's shared hosting runs exactly one Node.js process per domain — three separately-deployed apps always meant three subdomains regardless of how the gateway stitched their responses together. Recreating `admin.shahidsecurity.com`/`learn.shahidsecurity.com` would be reintroducing the exact problem that migration solved. `/admin` and `/learn` are, and remain, URL path prefixes of one app.

## Email

`shahidsecurity.com` currently has no mail service configured (default parked-domain records: null MX, SPF `-all`, DMARC `p=reject` — i.e., "accept no mail for this domain," the safe default). `shahidiqbal.com`'s real mailbox (`info@shahidiqbal.com`, Hostinger-hosted, with working MX/SPF/DKIM/DMARC) is untouched and keeps working regardless of the website cutover. See `DOMAIN-MIGRATION-REPORT.md` §10 for the email decision that's still outstanding.

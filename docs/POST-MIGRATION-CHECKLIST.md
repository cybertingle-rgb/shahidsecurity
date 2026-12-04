# Post-Migration Checklist — shahidiqbal.com → shahidsecurity.com

Work through this in order. Items marked **(you)** need your own access or action — no amount of execution authority in this session resolves them, for the reasons given in `DOMAIN-MIGRATION-REPORT.md` §10.

## Before flipping the cutover switch

- [ ] **(you)** Open `https://shahidsecurity.com` in a real browser. Confirm the homepage loads correctly (this session cannot reach either domain over the network to check itself).
- [ ] **(you)** Confirm `https://shahidsecurity.com/admin` loads the login page and that logging in works.
- [ ] **(you)** Confirm `https://shahidsecurity.com/learn` loads correctly.
- [ ] Confirm SSL for `shahidsecurity.com` shows `active` (requested this session; not independently confirmed — check in hPanel or ask this session to re-check via the Hostinger API).

## The cutover itself (one commit, on `migration/shahidsecurity-domain`)

- [ ] Flip `apps/gateway/src/proxy.ts`'s `OLD_DOMAIN_REDIRECT_ENABLED` to `true`.
- [ ] Update `src/lib/site.ts`'s `domain`/`url` to `shahidsecurity.com`.
- [ ] Update `astro.config.mjs`'s `site` to `https://shahidsecurity.com`.
- [ ] Run `astro check` and the gateway's `tsc --noEmit` — both were clean before these three values were touched; confirm they stay clean.
- [ ] Merge to the production branch (`claude/wizardly-keller-yg0bj7`) and push — this triggers `deploy.yml` for the Astro site. Confirm the gateway app itself also rebuilds with the new code (per `docs/consolidation/DEPLOYMENT_GUIDE.md`, the gateway's deploy is Hostinger's own native build pipeline, separate from this GitHub Actions workflow — a push alone does not necessarily rebuild it; trigger that build explicitly if it doesn't happen automatically).

## Immediately after deploy

- [ ] Verify a representative set of old URLs 301 correctly — see `DOMAIN-REDIRECT-MAP.md`.
- [ ] Confirm no redirect loop on `shahidsecurity.com` itself (should load normally, zero redirects).
- [ ] Re-check `/admin` login and `/learn` on the now-canonical domain.
- [ ] Check `https://shahidsecurity.com/sitemap-index.xml` (or the site's actual sitemap path) lists `shahidsecurity.com` URLs.
- [ ] Check `https://shahidsecurity.com/robots.txt` references the new sitemap URL.
- [ ] Spot-check a few pages' `<link rel="canonical">`, Open Graph `og:url`, and JSON-LD `url` fields now say `shahidsecurity.com`.

## SEO (mostly **(you)**, no access from this session)

- [ ] **(you)** Add `shahidsecurity.com` as a new property in Google Search Console.
- [ ] **(you)** Submit the new sitemap.
- [ ] **(you)** Run Google's Change of Address tool from the old property to the new one — only once the redirects above are confirmed live and working, not before.
- [ ] **(you)** Keep the old Search Console property — don't remove it; it's how you'll watch the redirect get picked up.
- [ ] Install GA4 on the site if desired (not installed at all currently, independent of this migration).

## Email (**(you)** for the decision, then a joint step)

- [ ] **(you)** Decide whether `info@shahidsecurity.com` becomes the new primary address now or later.
- [ ] If now: create the mailbox on Hostinger, test inbound and outbound delivery, **then** update MX/SPF/DKIM/DMARC — in that order, never before the new mailbox is confirmed working.
- [ ] Do not change `shahidiqbal.com`'s MX records until the above is confirmed — mail must keep flowing throughout.
- [ ] Update `src/lib/site.ts`'s `email` field only after the new mailbox is live and tested.

## Google Business Profile and social media (**(you)**, no login access from this session)

- [ ] **(you)** Update the website URL on Google Business Profile.
- [ ] **(you)** Update the website link on Facebook, Instagram, LinkedIn, and X profiles.

## Keep forever (unless you decide otherwise)

- [ ] Keep `shahidiqbal.com` registered and parked/redirecting — do not let it lapse or get deleted. Every old link, bookmark, and backlink on the internet still points there.
- [ ] Keep the old `info@shahidiqbal.com` mailbox active even after a new one exists, for some transition period.

## Rollback, if something goes wrong after the cutover deploy

Revert the single cutover commit (flag + two domain values back to the old ones) and push. `shahidiqbal.com` was never unparked or modified in a way that stops it serving, so the old domain keeps working throughout regardless of this switch's state.

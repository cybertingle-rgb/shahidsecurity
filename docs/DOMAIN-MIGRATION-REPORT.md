# Domain Migration Report — shahidiqbal.com → shahidsecurity.com

**Status as of this report: Phase 1 (safe, additive prep) complete. Phase 2 (actual cutover) is prepared but deliberately not yet triggered — see §6.**

This report records exactly what was inspected, what was changed, what was deliberately left alone, and why, for the migration of Shahid Security's primary domain from `shahidiqbal.com` to `shahidsecurity.com`. Nothing below is claimed as done unless it was independently verified against the live Hostinger account via the Hostinger API, not assumed from documentation.

## 1. What was inspected (ground truth, not assumed)

- **Hosting**: `shahidiqbal.com` is a single Hostinger Node.js ("addon") website, `website_type: nodejs`, username `u107672568`, root directory `/home/u107672568/domains/shahidiqbal.com/public_html`. One Next.js app (`apps/gateway`) serves the public Astro site, `/admin/*`, and `/learn/*` as one merged application — confirmed via `apps/gateway/next.config.mjs`'s own documented history (the Nov 9, 2026 platform-consolidation migration that eliminated the old `admin.shahidiqbal.com`/`learn.shahidiqbal.com` subdomain architecture). There is no separate admin or learn deployment to migrate independently.
- **DNS (shahidiqbal.com)**, read directly: root `@` is an `ALIAS` to `shahidiqbal.com.cdn.hstgr.net` (Hostinger's CDN), `www` is a CNAME to the same pattern, real MX records (`mx1`/`mx2.hostinger.com`), SPF (`v=spf1 include:_spf.mail.hostinger.com ~all`), three DKIM CNAME selectors (`hostingermail-a/b/c`), DMARC `p=none` (monitoring only, not enforcing), a Google site-verification TXT record, and a leftover `admin` A/AAAA record pointing directly at the server IP — a vestige of the pre-consolidation subdomain architecture that appears unused now that `/admin` is a path, not a subdomain (left untouched; see §9).
- **DNS (shahidsecurity.com), before this session's changes**: registrar-default parking records only — `v=spf1 -all` (reject all mail), DMARC `p=reject`, null MX (`0 .`), and an `A` record pointing at a generic Hostinger parking IP, not the website's real server. The domain was not connected to any hosting at all.
- **Code-level domain references**: a full repository grep found the single source of truth for the public site's domain/URL is `src/lib/site.ts` (`domain`, `url`, `email` fields) and `astro.config.mjs` (`const site`). CORS headers across the gateway's public API routes are already wildcarded (`Access-Control-Allow-Origin: '*'`) — no per-domain allowlist to update. No hardcoded session-cookie `Domain` attribute was found anywhere in the gateway app, meaning auth sessions are host-only cookies with no code-level dependency on which domain name is used.
- **Google integrations**: confirmed via `hosting_nodejs_list-environment-variables` that no `ADMIN_GOOGLE_CLIENT_ID`/`ADMIN_GOOGLE_CLIENT_SECRET`/`ADMIN_GOOGLE_REDIRECT_URI` exist in the live environment at all — Google Search Console, Analytics, and Business Profile OAuth integrations are architecturally present in the admin app's code but were never actually configured with real credentials (consistent with `docs/GOOGLE_BUSINESS_PROFILE.md`'s own `NEEDS_CONFIGURATION` status). GA4 itself is not installed anywhere on the public site (no `gtag`/`googletagmanager.com` script found in `BaseLayout.astro`).
- **Email**: `info@shahidiqbal.com` is a real, working mailbox on Hostinger's mail service (confirmed via real MX/SPF/DKIM/DMARC records actively configured for mail, not just parked). No mailbox has been created yet for `info@shahidsecurity.com`.

## 2. What was changed this session (all verified, all reversible)

1. **`shahidsecurity.com` added as a parked (alias) domain** on the existing `shahidiqbal.com` website (`hosting_websites_add-domain`, type `parked`). Confirmed via `hosting_websites_list-domains` afterward. This means `shahidsecurity.com` now serves the exact same, already-deployed application and database as `shahidiqbal.com` — zero new deployment, zero code duplication, zero risk to the existing domain's own functioning. Hostinger automatically updated `shahidsecurity.com`'s DNS (`@` ALIAS and `www` CNAME now point at `shahidsecurity.com.cdn.hstgr.net`, matching the live pattern) — confirmed by re-reading the zone afterward. **Email-related records (SPF `-all`, DMARC `reject`, null MX) were left untouched by this operation** — confirmed directly, not assumed.
2. **SSL requested for `shahidsecurity.com`** (`hosting_ssl_install`), a Let's Encrypt certificate request submitted to Hostinger's background provisioning. Accepted, not yet independently confirmed `active` (see §8, this session cannot reach either domain over the network to verify).
3. **A dedicated git branch, `migration/shahidsecurity-domain`**, created from the production branch for all code-level migration preparation — not merged, not pushed, does not trigger `deploy.yml` (confirmed: that workflow only triggers on pushes to `claude/wizardly-keller-yg0bj7`).
4. **Cutover code prepared, not yet activated**, on that branch:
   - `apps/gateway/src/proxy.ts`: a host-based 301 redirect (old hostnames → `shahidsecurity.com`, same path and query string preserved) implemented behind a single boolean constant, `OLD_DOMAIN_REDIRECT_ENABLED`, currently `false`.
   - `src/lib/site.ts` and `astro.config.mjs`: comments marking the exact two values to flip (`domain`/`url` and `site`) in the same commit that flips the redirect flag above — not changed yet, so the diff at actual cutover time is small, obvious, and easy to review.
   - Both changes pass `astro check` (0 errors) and the gateway's own `tsc --noEmit` (0 errors).

## 3. What was deliberately NOT touched, and why

- **Node.js environment variables** (`NEXT_PUBLIC_APP_URL`, `LEARN_APP_URL`, and the real secrets: `ADMIN_DATABASE_URL`, `LEARN_DATABASE_URL`, `ADMIN_SESSION_SECRET`, `LEARN_SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `MIGRATE_SECRET`, `FX_REFRESH_SECRET`, `SEED_SECRET`). Hostinger's API returns these values masked (`********`) and the write endpoint is a **full, destructive replace** — any key omitted is deleted. Sending a "corrected" set without being able to read the real current secret values back would risk permanently destroying the live database connection strings and session/encryption secrets, with no way to recover them. This is a hard technical blocker, not a judgment call — see §10.
- **MX/SPF/DKIM/DMARC records**, on either domain. No new mailbox exists yet for `info@shahidsecurity.com`, and the explicit requirement (both from standard migration practice and this project's own brief) is to cut email over only after the new mailbox is created and tested — changing MX before that would risk losing inbound mail with no fallback.
- **The actual canonical-domain code flip and the redirect-enable flag.** Both are fully prepared and gated behind one shared decision point: confirming `shahidsecurity.com` actually serves the real site correctly. This session's sandboxed network cannot reach either `shahidiqbal.com` or `shahidsecurity.com` to verify that directly (confirmed: a direct `curl` to both returned a proxy-level 403, "host not allowed for this session" — the same limitation documented in this repo's own `docs/seo-growth/04_ACCESS_REQUIREMENTS.md` from an earlier session). This needs either your own browser check, or this session's network access being widened to allow it.
- **Google Search Console, GA4, Google Business Profile, and all social media profile updates.** No credentials or account access exist for any of these from this session — see §10 for the exact blocker per item.

## 4. Hosting and application architecture (unchanged by this migration)

One Hostinger Node.js website (`u107672568`) running one Next.js app (`apps/gateway`, standalone output) that embeds the built Astro site's static output plus the former `apps/admin` and `apps/learn` route trees directly (`src/app/admin/*`, `src/app/learn/*`), each with their own non-route code under `src/admin-core/*`/`src/learn-core/*`. `shahidsecurity.com` is now a second hostname pointed at this exact same application and database — not a copy, not a separate deployment.

## 5. DNS baseline snapshot (for rollback reference)

**shahidiqbal.com**, as of this session, before any change:
`@` ALIAS → `shahidiqbal.com.cdn.hstgr.net` · `www` CNAME → `www.shahidiqbal.com.cdn.hstgr.net` · MX `5 mx1.hostinger.com` / `10 mx2.hostinger.com` · SPF `v=spf1 include:_spf.mail.hostinger.com ~all` · DKIM CNAMEs `hostingermail-a/b/c._domainkey` → `*.dkim.mail.hostinger.com.` · DMARC `v=DMARC1; p=none` · Google site-verification TXT · legacy `admin` A/AAAA (vestigial, unused).

**shahidsecurity.com**, immediately after parking (this session):
`@` ALIAS → `shahidsecurity.com.cdn.hstgr.net` · `www` CNAME → `www.shahidsecurity.com.cdn.hstgr.net` · SPF `v=spf1 -all` (unchanged) · DMARC `v=DMARC1; p=reject` (unchanged) · MX `0 .` (unchanged, no mail accepted).

## 6. The one remaining gate before cutover

Everything needed for the actual cutover is written and tested in isolation (typecheck clean), sitting on `migration/shahidsecurity-domain`. The single thing standing between "prepared" and "live" is confirming `shahidsecurity.com` actually renders the real site, `/admin` login works, and `/learn` works — over a real browser or a network path that isn't this sandbox. See `docs/POST-MIGRATION-CHECKLIST.md` for the exact steps once that's confirmed.

## 7. Rollback

- **Code**: the migration branch is separate from production; nothing has been merged or deployed. If anything about the prepared approach needs to change, delete or amend the branch — production is untouched.
- **If the cutover has been deployed and needs reverting**: revert the single commit that flips `OLD_DOMAIN_REDIRECT_ENABLED`/`domain`/`url`/`site` back to their old values and push — the old domain stops redirecting and canonical metadata reverts immediately on the next deploy. `shahidiqbal.com` is never deleted or unparked by any of this, so it keeps serving throughout regardless.
- **DNS**: `shahidsecurity.com`'s parked-domain status can be removed with `hosting_websites_remove-domain` if ever needed, which would return it to an unhosted state — not needed or recommended, just documented for completeness.

## 8. Explicit list of what was NOT independently verified

Per this project's own rule ("do not report a test as passed unless it was actually performed"):
- Whether `shahidsecurity.com` actually renders the live site over HTTPS right now — **not verified**, this sandbox cannot reach either domain over the network.
- Whether the SSL certificate for `shahidsecurity.com` has finished provisioning (`active` vs. still `installing`) — **not independently confirmed** past the initial "request accepted" response.
- Admin login, Learn registration/login, booking, and payment flows on the new domain — **not tested**, same network limitation.

## 9. Known pre-existing oddity, noted not fixed

`shahidiqbal.com`'s DNS has a direct `admin` A/AAAA record pointing at the server IP, left over from the pre-consolidation subdomain architecture. It appears to serve nothing real now that `/admin` is a path of the single merged app, but it was left untouched in this pass since removing it isn't required for this migration and touching unrelated DNS records increases risk without benefit.

## 10. Blockers requiring your own action (not something any amount of execution authority resolves)

| Item | Why it's blocked | What's needed |
|---|---|---|
| Node.js env var update (`NEXT_PUBLIC_APP_URL`, `LEARN_APP_URL`) | Full-replace-only API, current secret values are masked and unreadable — a blind replace risks destroying DB/session secrets | Either you paste the current real values so a safe full replace can be constructed, or you edit just that one field yourself in hPanel → Websites → Node.js → Environment Variables |
| Live browser verification of `shahidsecurity.com` | This session's network cannot reach either domain | You open `https://shahidsecurity.com` yourself and confirm it loads the real site (or widen this session's network access) |
| Google Search Console (new property, Change of Address, sitemap submission) | Never connected in this environment | Your own GSC access, or add this session as a user on the property |
| Google Analytics (GA4) | Not installed on the site at all yet | Your decision to install it, plus a GA4 property |
| Google Business Profile website URL update | Integration code exists but has no real Google Cloud OAuth credentials configured | Complete the Google Cloud Console setup per `docs/GOOGLE_BUSINESS_PROFILE.md`, then connect via `/dashboard/google` |
| Social media profile URL updates (Facebook, Instagram, LinkedIn, X) | No login access to any of these accounts from this session | Update these yourself — it's a two-minute manual edit per platform |
| Email cutover (`info@shahidsecurity.com`) | No new mailbox exists yet; MX changes are deliberately gated behind a tested new mailbox | Decide whether to create the new mailbox now or keep `info@shahidiqbal.com` as the permanent address |

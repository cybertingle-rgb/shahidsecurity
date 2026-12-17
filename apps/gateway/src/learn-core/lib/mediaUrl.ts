// Uploaded media (course/product thumbnails) is served by exactly one
// route: /admin/api/media/<id> (src/app/admin/api/media/[id]/route.ts).
//
// Older uploads were saved into the database with a broken absolute URL:
// built as new URL('/api/media/<id>', NEXT_PUBLIC_APP_URL), which dropped
// the /admin prefix, and often on the old shahidiqbal.com host (or an old
// admin./learn. subdomain). Those URLs end up on the Astro catch-all's
// 404, which is why thumbnails showed as broken images.
//
// This rewrites any of those shapes to the one working, same-origin path
// at render time, so existing database rows need no migration. Anything
// that isn't one of our own media URLs (an admin-pasted external image)
// is returned unchanged.
const OWN_MEDIA_URL =
  /^(?:https?:\/\/(?:[a-z0-9-]+\.)*shahid(?:iqbal|security)\.com)?(?:\/admin)?\/api\/media\/([0-9a-f-]{36})\/?(?:[?#].*)?$/i;

export function resolveMediaUrl<T extends string | null | undefined>(url: T): T | string {
  if (!url) return url;
  const match = url.trim().match(OWN_MEDIA_URL);
  return match ? `/admin/api/media/${match[1]}` : url;
}

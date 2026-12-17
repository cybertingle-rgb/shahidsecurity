import Image from 'next/image';
import { getSessionUser } from '@/learn-core/lib/auth/session';
import { getUserRoleNames } from '@/learn-core/lib/rbac';
import { BASE_PATH } from '@/learn-core/lib/basePath';
import PublicHeaderNav from '@/learn-core/components/PublicHeaderNav';

const ADMIN_ROLE_NAMES = new Set(['admin', 'super_admin']);

/**
 * Shared glass header for every public page (home, /courses, course
 * detail) — previously only the homepage had its own ad-hoc header
 * (plain flex row, just a bottom border) and the other public pages had
 * none at all. Reuses .portal-header (the same sticky glass treatment
 * the dashboard shell already uses) instead of a bespoke style, so the
 * public site and the logged-in portal read as one system.
 *
 * Stays a Server Component for the session/role lookup (no client-side
 * fetch needed); the actual nav markup needs interactivity (the mobile
 * hamburger panel), so it's delegated to PublicHeaderNav, a client
 * component that just takes the two booleans this already has to compute
 * anyway.
 */
export default async function PublicHeader() {
  const user = await getSessionUser();
  const isAdmin = user ? [...(await getUserRoleNames(user.id))].some((r) => ADMIN_ROLE_NAMES.has(r)) : false;

  return (
    <header className="portal-header sticky top-0 z-20 flex items-center justify-between px-6 py-4">
      {/* Logo goes to the main Shahid Security site (owner request), and is
          sized to match the main site's header logo instead of a 36px icon. */}
      <a href="https://shahidsecurity.com" className="flex items-center gap-3" aria-label="Shahid Security home">
        <Image
          src={`${BASE_PATH}/logo.png`}
          alt="Shahid Security"
          width={72}
          height={72}
          priority
          className="brand-shield-mono size-16 sm:size-[4.5rem]"
        />
        <span className="hidden font-semibold sm:inline">Learn with Shahid</span>
      </a>
      <PublicHeaderNav isLoggedIn={Boolean(user)} isAdmin={isAdmin} />
    </header>
  );
}

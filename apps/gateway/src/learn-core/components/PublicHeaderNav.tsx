'use client';

import { useState } from 'react';
import Link from '@/learn-core/_compat/link';

// Responsive nav for PublicHeader.tsx — ported from the root Astro site's
// own Header.astro (desktop pill row hidden below `lg`, replaced by a
// hamburger button and a full-screen glass panel). PublicHeader.tsx
// previously had no breakpoint-based collapse at all: every link stayed
// in one flex row on every viewport, with only some items hidden via a
// plain `hidden sm:inline`. On a real phone width that left 3-4 always-
// visible items (Browse Courses, Personal Training, Log in, Register)
// needing more horizontal room than the viewport actually has, which is
// what read as "big gaps" — the flex box stretching/wrapping those items
// unevenly, not a deliberate spacing choice. This component fixes the
// actual cause (no responsive collapse) rather than just tightening gaps
// that were never the real problem.
//
// Simplified from the Astro original in one way: no Web-Animations-API
// sliding highlight pill behind the active desktop link — a plain
// hover/active background on each link instead. The sliding indicator is
// a nice-to-have polish detail, not what was reported broken here.

type NavLink = { label: string; href: string; external?: boolean };

const NAV_LINKS: NavLink[] = [
  { label: 'Home', href: 'https://shahidsecurity.com', external: true },
  { label: 'Browse Courses', href: '/courses' },
  { label: 'Personal Training', href: '/personal-training' },
  { label: 'Learning Roadmap', href: 'https://shahidsecurity.com/learn/roadmap', external: true },
  { label: 'About', href: 'https://shahidsecurity.com/about', external: true },
  { label: 'Contact', href: 'https://shahidsecurity.com/contact', external: true },
];

function NavLinkItem({ link, className, onClick }: { link: NavLink; className: string; onClick?: () => void }) {
  if (link.external) {
    return (
      <a href={link.href} className={className} onClick={onClick}>
        {link.label}
      </a>
    );
  }
  return (
    <Link href={link.href} className={className} onClick={onClick}>
      {link.label}
    </Link>
  );
}

export default function PublicHeaderNav({ isLoggedIn, isAdmin }: { isLoggedIn: boolean; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      {/* Desktop — hidden below lg, same breakpoint as the Astro site's own
          header, so the switch to the hamburger happens at the same
          viewport width site-wide. */}
      <nav className="hidden items-center gap-1 rounded-full border border-white/5 bg-white/[0.03] p-1.5 backdrop-blur-sm lg:flex" aria-label="Primary">
        {NAV_LINKS.map((link) => (
          <NavLinkItem
            key={link.href}
            link={link}
            className="rounded-full px-4 py-2 font-mono text-sm text-text-muted transition-colors hover:bg-white/5 hover:text-text"
          />
        ))}
      </nav>

      <div className="hidden items-center gap-3 lg:flex">
        {isLoggedIn ? (
          <>
            <Link href="/dashboard" className="rounded-full bg-neon px-4 py-1.5 text-sm font-medium">
              Dashboard
            </Link>
            {isAdmin && (
              <Link href="/admin" className="font-mono text-sm text-neon hover:underline">
                Admin panel
              </Link>
            )}
          </>
        ) : (
          <>
            <Link href="/login" className="font-mono text-sm text-text-muted hover:text-text">
              Log in
            </Link>
            <Link href="/register" className="rounded-full bg-neon px-4 py-1.5 text-sm font-medium">
              Register
            </Link>
          </>
        )}
      </div>

      {/* Mobile — hamburger toggle, same icon-swap approach as the Astro
          site's #menu-toggle (two stacked icons, cross-faded/rotated by a
          boolean instead of a CSS class toggle, since this is React). */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="public-mobile-menu"
        aria-label={open ? 'Close menu' : 'Open menu'}
        className="relative flex size-11 items-center justify-center text-text lg:hidden"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={`absolute size-6 transition-all duration-200 ${open ? 'scale-50 opacity-0' : 'scale-100 opacity-100'}`} aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={`absolute size-6 transition-all duration-200 ${open ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      {open && (
        <div
          id="public-mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
          className="fixed inset-x-0 top-full bottom-0 z-20 overflow-y-auto bg-bg lg:hidden"
        >
          <nav className="container-page flex flex-col gap-2.5 py-6" aria-label="Mobile">
            {NAV_LINKS.map((link) => (
              <NavLinkItem key={link.href} link={link} className="public-mobile-nav-link font-mono text-lg" onClick={close} />
            ))}
            <div className="mt-4 flex flex-col gap-3">
              {isLoggedIn ? (
                <>
                  <Link href="/dashboard" onClick={close} className="rounded-full bg-neon px-4 py-3 text-center font-medium">
                    Dashboard
                  </Link>
                  {isAdmin && (
                    <Link href="/admin" onClick={close} className="text-center font-mono text-sm text-neon hover:underline">
                      Admin panel
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link href="/login" onClick={close} className="public-mobile-nav-link text-center font-mono text-lg">
                    Log in
                  </Link>
                  <Link href="/register" onClick={close} className="rounded-full bg-neon px-4 py-3 text-center font-medium">
                    Register
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </>
  );
}

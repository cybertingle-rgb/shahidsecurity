'use client';

// A fixed top-right "pull cord" light switch — the same control and the
// same drag-physics/color-blend mechanism as the root Astro site's own
// src/components/ThemePullCord.astro, ported to React since this app
// has no Astro runtime. Reuses that file's storage key (`shahid-theme`)
// so a visitor's choice carries over between the marketing site and
// this app (same origin since the platform-consolidation merge).
//
// Two things this port gets right that the Astro original initially
// shipped without and had to fix later:
// 1. Only the bead itself is an actual drag/click target, not the
//    whole string's length starting from the very top of the viewport
//    — a full-height invisible hit-box there would sit on top of
//    whatever's in the header at y:0, which on a narrow screen is
//    exactly where a mobile menu toggle usually lives. The first
//    attempt at this (both here and in the Astro original) used
//    clip-path on the whole hit element to shrink the *grabbable* area
//    down to the bead — which also clipped its PAINTING, not just its
//    hit-testing, cutting off the string/mount above that window
//    entirely and making the bead itself vanish the moment a drag
//    translated it past that same fixed region. The actual fix: the
//    hit element is `pointer-events: none`, and only .theme-cord-bead
//    re-enables `pointer-events: auto` — an ancestor's pointer-events:
//    none does not stop a descendant that re-enables it from receiving
//    events, and those events still bubble up to the listeners
//    attached to the hit element below, so this restricts the
//    grabbable area the same way with no rendering side effect at all.
//    Pointer capture (acquired the instant a drag starts) then keeps
//    routing every subsequent move/up event to this control regardless
//    of where the pointer travels next.
// 2. CSS rotate()'s positive angle swings a top-pivoted hanging
//    element's bottom to the *left*, not the right (for a point hanging
//    straight down, x' = -L·sin(θ)) — so the swing angle is driven by
//    the *negative* of the horizontal drag delta, not the delta itself,
//    to track the finger/cursor in the same direction it's actually
//    moving.
import { useEffect, useRef } from 'react';
import '../../app/theme-pull-cord-ui.css';
import '../../app/theme-pull-cord.css';

const STORAGE_KEY = 'shahid-theme';
const MAX_PULL = 220; // px of vertical drag that counts as a "full" pull
const BASE_LENGTH = 112; // matches --cord-string-height below
const COMMIT_THRESHOLD = 0.5; // "stop at the middle" is the deciding line
const STEPS = 20; // must match generate-theme-pull-css.mjs's STEPS
const ARM_ANGLE_LIMIT = 28; // degrees either side

type Theme = 'dark' | 'light';

export default function ThemePullCord() {
  const hitRef = useRef<HTMLButtonElement>(null);
  const swingRef = useRef<HTMLSpanElement>(null);
  const stringRef = useRef<HTMLSpanElement>(null);
  const beadRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const hit = hitRef.current;
    const swing = swingRef.current;
    const string = stringRef.current;
    const bead = beadRef.current;
    if (!hit || !swing || !string || !bead) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = document.documentElement;

    function currentTheme(): Theme {
      return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    }

    function updateLabel(theme: Theme) {
      hit!.setAttribute(
        'aria-label',
        theme === 'light'
          ? 'Light switch, currently light mode. Drag down to switch to dark mode, or press Enter.'
          : 'Light switch, currently dark mode. Drag down to switch to light mode, or press Enter.',
      );
    }
    updateLabel(currentTheme());

    function commit(theme: Theme) {
      root.setAttribute('data-theme', theme);
      root.removeAttribute('data-theme-pull');
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        /* storage blocked — the choice just won't persist across reloads */
      }
      updateLabel(theme);
    }

    // Persistent WAAPI animations, updated in place via setKeyframes —
    // see the Astro original's comment for why: constructing a fresh
    // .animate() call every pointermove/rAF frame measured as real,
    // visible overhead (the spring settle took seconds instead of the
    // expected ~300ms).
    const stringEffect = new KeyframeEffect(string, [{ transform: 'scaleY(1)' }], { duration: 1, fill: 'forwards' });
    const stringAnim = new Animation(stringEffect, document.timeline);
    stringAnim.play();
    const beadEffect = new KeyframeEffect(bead, [{ transform: 'translateY(0px)' }], { duration: 1, fill: 'forwards' });
    const beadAnim = new Animation(beadEffect, document.timeline);
    beadAnim.play();

    let swingEffect: KeyframeEffect | null = null;
    let swingAnim: Animation | null = null;

    function ensureSwingAnim() {
      if (swingAnim) return;
      swingEffect = new KeyframeEffect(swing, [{ transform: 'translateX(-50%) rotate(0deg)' }], {
        duration: 1,
        fill: 'forwards',
      });
      swingAnim = new Animation(swingEffect, document.timeline);
      swingAnim.play();
    }

    function releaseSwingAnim() {
      swingAnim?.cancel();
      swingAnim = null;
      swingEffect = null;
    }

    function paintVisual(pullY: number, angle: number) {
      const scale = 1 + pullY / BASE_LENGTH;
      stringEffect.setKeyframes([{ transform: `scaleY(${scale})` }]);
      beadEffect.setKeyframes([{ transform: `translateY(${pullY}px)` }]);
      swingEffect?.setKeyframes([{ transform: `translateX(-50%) rotate(${angle}deg)` }]);
    }

    function paintColorProgress(pullY: number) {
      const progress = Math.max(0, Math.min(1, pullY / MAX_PULL));
      const step = String(Math.round(progress * STEPS));
      if (root.getAttribute('data-theme-pull') !== step) root.setAttribute('data-theme-pull', step);
    }

    function stopVisualAnims() {
      paintVisual(0, 0);
      releaseSwingAnim();
    }

    let interactionToken = 0;

    function settle(fromPullY: number, fromAngle: number, trackColor: boolean) {
      const token = ++interactionToken;

      if (prefersReducedMotion) {
        stopVisualAnims();
        if (trackColor) root.removeAttribute('data-theme-pull');
        swing!.classList.remove('is-interactive');
        hit!.classList.remove('is-dragging');
        return;
      }

      let pullY = fromPullY;
      let angle = fromAngle;
      let pullV = 0;
      let angleV = 0;
      const STIFFNESS = 0.35;
      const DAMPING = 0.45;
      const REF_FRAME_MS = 1000 / 60;
      const MAX_SUBSTEPS = 8;
      const SETTLE_TIMEOUT_MS = 1200;
      const settleStart = performance.now();
      let lastTime = settleStart;

      function step(now: number) {
        if (token !== interactionToken) return;

        const elapsed = Math.max(0, now - lastTime);
        lastTime = now;
        const substeps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.round(elapsed / REF_FRAME_MS)));
        for (let i = 0; i < substeps; i++) {
          pullV = (pullV - STIFFNESS * pullY) * DAMPING;
          pullY += pullV;
          angleV = (angleV - STIFFNESS * angle) * DAMPING;
          angle += angleV;
        }

        const visiblePull = Math.max(0, pullY);
        paintVisual(visiblePull, angle);
        if (trackColor) paintColorProgress(visiblePull);

        const atRest =
          Math.abs(pullY) < 0.3 && Math.abs(pullV) < 0.05 && Math.abs(angle) < 0.3 && Math.abs(angleV) < 0.05;
        const timedOut = now - settleStart > SETTLE_TIMEOUT_MS;
        if (!atRest && !timedOut) {
          requestAnimationFrame(step);
        } else {
          stopVisualAnims();
          if (trackColor) root.removeAttribute('data-theme-pull');
          swing!.classList.remove('is-interactive');
          hit!.classList.remove('is-dragging');
        }
      }

      requestAnimationFrame(step);
    }

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let pullY = 0;
    let angle = 0;

    function onPointerDown(e: PointerEvent) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      interactionToken++;
      dragging = true;
      pullY = 0;
      angle = 0;
      startX = e.clientX;
      startY = e.clientY;
      try {
        hit!.setPointerCapture(e.pointerId);
      } catch {
        /* pointer capture unsupported — drag still works via the listeners below */
      }
      ensureSwingAnim();
      swing!.classList.add('is-interactive');
      hit!.classList.add('is-dragging');
      e.preventDefault();
    }

    function onPointerMove(e: PointerEvent) {
      if (!dragging) return;
      const dy = e.clientY - startY;
      const dx = e.clientX - startX;
      pullY = Math.max(0, Math.min(MAX_PULL, dy));
      // Negated: see the file-level comment on why a positive drag-right
      // delta must NOT map directly to a positive rotate() angle.
      angle = Math.max(-ARM_ANGLE_LIMIT, Math.min(ARM_ANGLE_LIMIT, -dx / 4));
      paintVisual(pullY, angle);
      paintColorProgress(pullY);
    }

    function endDrag(e: PointerEvent) {
      if (!dragging) return;
      dragging = false;
      try {
        hit!.releasePointerCapture(e.pointerId);
      } catch {
        /* already released */
      }
      const progress = Math.max(0, Math.min(1, pullY / MAX_PULL));
      if (progress >= COMMIT_THRESHOLD) {
        commit(currentTheme() === 'light' ? 'dark' : 'light');
        settle(pullY, angle, false);
      } else {
        settle(pullY, angle, true);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      commit(currentTheme() === 'light' ? 'dark' : 'light');
      ensureSwingAnim();
      swing!.classList.add('is-interactive');
      hit!.classList.add('is-dragging');
      settle(prefersReducedMotion ? 0 : 90, 0, false);
    }

    hit.addEventListener('pointerdown', onPointerDown);
    hit.addEventListener('pointermove', onPointerMove);
    hit.addEventListener('pointerup', endDrag);
    hit.addEventListener('pointercancel', endDrag);
    hit.addEventListener('keydown', onKeyDown);

    return () => {
      hit.removeEventListener('pointerdown', onPointerDown);
      hit.removeEventListener('pointermove', onPointerMove);
      hit.removeEventListener('pointerup', endDrag);
      hit.removeEventListener('pointercancel', endDrag);
      hit.removeEventListener('keydown', onKeyDown);
      stringAnim.cancel();
      beadAnim.cancel();
      swingAnim?.cancel();
    };
  }, []);

  return (
    <div className="theme-cord-root">
      <button
        ref={hitRef}
        type="button"
        className="theme-cord-hit"
        aria-label="Light switch. Drag down to switch between light and dark mode, or press Enter."
      >
        <span className="theme-cord-mount" aria-hidden="true" />
        <span ref={swingRef} className="theme-cord-swing" aria-hidden="true">
          <span ref={stringRef} className="theme-cord-string" />
          <span ref={beadRef} className="theme-cord-bead">
            <svg className="theme-cord-icon theme-cord-icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="m4.93 4.93 1.41 1.41" />
              <path d="m17.66 17.66 1.41 1.41" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="m6.34 17.66-1.41 1.41" />
              <path d="m19.07 4.93-1.41 1.41" />
            </svg>
            <svg className="theme-cord-icon theme-cord-icon-moon" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          </span>
        </span>
      </button>
    </div>
  );
}

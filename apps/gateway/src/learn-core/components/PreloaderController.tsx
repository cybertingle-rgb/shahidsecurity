'use client';

import { useEffect } from 'react';

// The interactive half of Preloader.tsx — same logic as the Astro
// version's inline <script> (src/components/Preloader.astro), translated
// to a useEffect since Next.js Server Components can't ship inline
// scripts the same way. Renders nothing itself; it just reaches into the
// DOM nodes Preloader.tsx already rendered by data-attribute/id, same
// approach as the Astro original.
//
// No session-once-only gating here, unlike the Astro site's own version
// (which needs a sessionStorage flag because every navigation on that
// static multi-page site is a fresh full document load). This app's
// layouts stay mounted across client-side navigation within /admin or
// /learn — React never remounts Preloader.tsx on an in-app route change
// — so this already only plays once per real page load/hard refresh,
// the same behavior that session-gating exists to produce there.
export function PreloaderController() {
  useEffect(() => {
    const preloader = document.getElementById('preloader');
    if (!preloader) return;

    document.body.classList.add('preloader-locked');

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = preloader.querySelector<HTMLCanvasElement>('[data-pl-wave]');
    const ctx = canvas?.getContext('2d') ?? null;

    // ---- Wavy '0'/'1' field: a grid of glyphs whose whole COLUMN
    // oscillates vertically together, with each column phase-shifted
    // from its neighbor — the classic "wavy text" trick, just applied
    // per-column instead of per-letter, which is what reads as a single
    // flowing wave passing through the field rather than independent
    // bobbing dots. ----
    const CELL = 24;
    const AMPLITUDE = 12;
    const SPEED = 0.0016;

    let cols = 0;
    let rows = 0;
    let glyphs: string[][] = [];
    let rafId: number | null = null;

    function buildGrid() {
      if (!canvas || !ctx) return;
      // Capped at 2: a full-screen canvas at an iPhone's 3x density is a
      // ~14MB bitmap redrawn every frame — needless memory on a phone.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(window.innerWidth / CELL) + 2;
      rows = Math.ceil(window.innerHeight / CELL) + 4;
      glyphs = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => (Math.random() < 0.5 ? '0' : '1')),
      );
    }

    function drawWave(time: number) {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.font = `600 15px 'JetBrains Mono', monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let c = 0; c < cols; c++) {
        const phase = c * 0.32;
        const yOffset = Math.sin(time * SPEED + phase) * AMPLITUDE;
        const x = c * CELL;
        const glow = 0.12 + 0.1 * (0.5 + 0.5 * Math.sin(time * SPEED * 1.3 + phase));
        for (let r = 0; r < rows; r++) {
          const y = r * CELL + yOffset - CELL;
          if (Math.random() < 0.0015) {
            glyphs[r]![c] = Math.random() < 0.5 ? '0' : '1';
          }
          ctx.fillStyle = `rgba(57, 230, 145, ${glow.toFixed(3)})`;
          ctx.fillText(glyphs[r]![c]!, x, y);
        }
      }
      rafId = requestAnimationFrame(drawWave);
    }

    function startWave() {
      buildGrid();
      if (prefersReducedMotion || !ctx) return;
      rafId = requestAnimationFrame(drawWave);
    }

    function stopWave() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(buildGrid, 150);
    }
    window.addEventListener('resize', onResize);

    startWave();

    let finished = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let removeTimer: ReturnType<typeof setTimeout> | undefined;
    let safetyTimer: ReturnType<typeof setTimeout> | undefined;

    function hide() {
      stopWave();
      preloader!.classList.add('is-hidden');
      document.body.classList.remove('preloader-locked');
      // Hidden, never removed: #preloader is a React-owned node (rendered by
      // Preloader.tsx in the learn layout). Removing it behind React's back
      // makes React throw ("removeChild ... not a child of this node") the
      // next time it reconciles that part of the tree — e.g. on navigation
      // or an error-boundary reset — which takes the whole page down.
      // Also frees the canvas bitmap.
      removeTimer = setTimeout(() => {
        preloader!.style.display = 'none';
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }, 420);
    }

    function finish() {
      if (finished) return;
      finished = true;
      // Hold just long enough for the brand reveal to be perceptible
      // even on a very fast/cached load, then fade out — never a fixed
      // delay gating readiness itself, only this short exit beat.
      hideTimer = setTimeout(hide, prefersReducedMotion ? 0 : 500);
    }

    if (document.readyState === 'complete') {
      finish();
    } else {
      window.addEventListener('load', finish, { once: true });
    }

    // Safety net: whatever happens with real resource timing, this can
    // never sit open indefinitely.
    safetyTimer = setTimeout(finish, 5000);

    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      const el = document.getElementById('preloader');
      if (el) el.style.display = 'none';
      document.body.classList.remove('preloader-locked');
    }
    window.addEventListener('pageshow', onPageShow);

    return () => {
      stopWave();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('load', finish);
      window.removeEventListener('pageshow', onPageShow);
      clearTimeout(resizeTimer);
      clearTimeout(hideTimer);
      clearTimeout(removeTimer);
      clearTimeout(safetyTimer);
    };
  }, []);

  return null;
}

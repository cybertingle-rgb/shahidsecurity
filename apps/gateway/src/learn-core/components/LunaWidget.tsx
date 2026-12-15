'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LUNA_WELCOME_MESSAGE, LUNA_SUGGESTED_QUESTIONS, type LunaChatMessage } from '@/learn-core/lib/luna';
import { BASE_PATH } from '@/learn-core/lib/basePath';

// The trigger's own art + eye tracking: same asset and the same
// technique as the root Astro site's src/components/LunaWidget.astro
// (see that file's comments for the processing/licensing history and
// the eye-tracking math) — a big peeking panda flush to the bottom-right
// corner, replacing the small corner icon this app used before. Plain
// <picture>/<img>, not next/image — this is a single pre-optimized
// webp+png pair, and next/image's single-source model doesn't map onto
// a manual format fallback; several other components in this app
// already use a plain <img> the same way (CourseCard.tsx,
// ThumbnailUrlField.tsx).
function useLunaEyeTracking(triggerRef: React.RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const trigger = triggerRef.current;
    if (!active || !trigger) return;
    const eyeDots = trigger.querySelectorAll<HTMLElement>('[data-luna-eye]');
    if (!eyeDots.length) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const EYE_RANGE_FRACTION = 0.016;
    const EASE = 0.22;

    let imgCenterX = 0;
    let imgCenterY = 0;
    let eyeRangePx = 0;
    let hasPointer = false;

    function updateGeometry() {
      const rect = trigger!.getBoundingClientRect();
      imgCenterX = rect.left + rect.width / 2;
      imgCenterY = rect.top + rect.height / 2;
      eyeRangePx = rect.width * EYE_RANGE_FRACTION;
    }

    function persistentTranslate(el: Element) {
      const effect = new KeyframeEffect(el, [{ transform: 'translate(0px, 0px)' }], {
        duration: 1,
        fill: 'forwards',
      });
      const anim = new Animation(effect, document.timeline);
      anim.play();
      return (x: number, y: number) =>
        effect.setKeyframes([{ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)` }]);
    }

    const setEyeOffsets = Array.from(eyeDots, (el) => persistentTranslate(el));
    let curX = 0;
    let curY = 0;
    let targetX = 0;
    let targetY = 0;

    let rafId: number | null = null;
    function tick() {
      curX += (targetX - curX) * EASE;
      curY += (targetY - curY) * EASE;
      for (const setOffset of setEyeOffsets) setOffset(curX, curY);
      const settled = Math.abs(targetX - curX) < 0.05 && Math.abs(targetY - curY) < 0.05;
      rafId = settled ? null : requestAnimationFrame(tick);
    }

    function setTarget(clientX: number, clientY: number) {
      const dx = clientX - imgCenterX;
      const dy = clientY - imgCenterY;
      const dist = Math.hypot(dx, dy) || 1;
      targetX = (dx / dist) * eyeRangePx;
      targetY = (dy / dist) * eyeRangePx;
      hasPointer = true;
      if (prefersReducedMotion) {
        curX = targetX;
        curY = targetY;
        for (const setOffset of setEyeOffsets) setOffset(curX, curY);
        return;
      }
      if (rafId === null) rafId = requestAnimationFrame(tick);
    }

    function returnToNeutral() {
      hasPointer = false;
      targetX = 0;
      targetY = 0;
      if (!prefersReducedMotion && rafId === null) rafId = requestAnimationFrame(tick);
    }

    function onPointerMove(e: PointerEvent) {
      setTarget(e.clientX, e.clientY);
    }
    function onPointerLeaveDoc(e: PointerEvent) {
      if (e.relatedTarget === null || e.type === 'pointerup' || e.type === 'pointercancel') {
        returnToNeutral();
      }
    }
    function onVisibilityChange() {
      if (document.hidden && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && hasPointer && rafId === null && !prefersReducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    }

    updateGeometry();
    window.addEventListener('resize', updateGeometry);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerout', onPointerLeaveDoc, { passive: true });
    document.addEventListener('pointerup', onPointerLeaveDoc, { passive: true });
    document.addEventListener('pointercancel', onPointerLeaveDoc, { passive: true });
    window.addEventListener('blur', returnToNeutral);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateGeometry);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerout', onPointerLeaveDoc);
      document.removeEventListener('pointerup', onPointerLeaveDoc);
      document.removeEventListener('pointercancel', onPointerLeaveDoc);
      window.removeEventListener('blur', returnToNeutral);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [triggerRef, active]);
}

// Same-origin: this widget always talks to its own app's /api/luna/chat.
// The Astro marketing site's copy of this widget calls the same endpoint
// cross-origin instead — see src/components/LunaWidget.astro there.
const CHAT_ENDPOINT = `${BASE_PATH}/api/luna/chat`;

export default function LunaWidget() {
  const [open, setOpen] = useState(false);
  const [settled, setSettled] = useState(false);
  const [messages, setMessages] = useState<LunaChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Peeks up from off-screen once on mount, then settles — mirrors the
  // Astro original's class-toggle-against-a-CSS-transition approach
  // (not a fixed-duration animation prop) so a slow connection never
  // leaves the character stuck half-hidden.
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setSettled(true), prefersReducedMotion ? 0 : 500);
    return () => clearTimeout(t);
  }, []);

  useLunaEyeTracking(triggerRef, true);

  function scrollToBottom() {
    requestAnimationFrame(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    });
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const next: LunaChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(next);
    setInput('');
    setError(null);
    setSending(true);
    scrollToBottom();

    try {
      const res = await fetch(CHAT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.');
        return;
      }
      setMessages([...next, { role: 'assistant', content: data.reply }]);
    } catch {
      setError('Could not reach Luna. Check your connection and try again.');
    } finally {
      setSending(false);
      scrollToBottom();
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  return (
    <div className="fixed bottom-0 right-0 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="mr-2 mb-1 flex h-[32rem] w-[22rem] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-2xl border border-border-strong bg-bg-elevated shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)]">
          <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-text">Luna</p>
              <p className="text-xs text-text-muted">Shahid Security AI Assistant</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="text-text-muted hover:text-text">
              ✕
            </button>
          </div>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            <div className="rounded-lg bg-surface px-3 py-2 text-sm text-text">{LUNA_WELCOME_MESSAGE}</div>
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {LUNA_SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="rounded-full border border-border-strong px-3 py-1.5 text-xs text-text-muted transition hover:border-neon hover:text-text"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={
                  m.role === 'user'
                    ? 'ml-auto max-w-[85%] rounded-lg bg-neon px-3 py-2 text-sm text-bg'
                    : 'max-w-[85%] rounded-lg bg-surface px-3 py-2 text-sm text-text'
                }
              >
                {m.content}
              </div>
            ))}
            {sending && <div className="max-w-[85%] rounded-lg bg-surface px-3 py-2 text-sm text-text-muted">Luna is typing…</div>}
            {error && <div className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</div>}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-border p-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Luna anything…"
              className="flex-1 rounded-md border border-border bg-bg px-3 py-2 text-sm text-text focus:border-neon focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-md bg-neon px-3 py-2 text-sm font-medium text-bg disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close Luna chat' : 'Chat with Luna, our AI assistant'}
        className={`luna-peek-trigger${settled ? ' is-settled' : ''}`}
      >
        <span className="luna-peek-bob">
          <picture>
            <source srcSet={`${BASE_PATH}/luna-peek.webp`} type="image/webp" />
            <img src={`${BASE_PATH}/luna-peek.png`} alt="" className="luna-peek-img" draggable={false} />
          </picture>
          <span className="luna-peek-eye luna-peek-eye-a" data-luna-eye aria-hidden="true" />
          <span className="luna-peek-eye luna-peek-eye-b" data-luna-eye aria-hidden="true" />
        </span>
      </button>

      <div className="luna-tooltip" aria-hidden="true">
        {open ? 'Close chat' : 'Meet Luna'}
      </div>
    </div>
  );
}

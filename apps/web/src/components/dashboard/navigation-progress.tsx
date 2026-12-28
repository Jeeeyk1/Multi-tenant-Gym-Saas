'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useStalledTransitionRetry } from '@gym-saas/ui';
import { cn } from '@/lib/utils';

type Phase = 'idle' | 'loading' | 'done';

/** How long the finished bar stays before it resets, in ms. Matches `duration-gentle`. */
const DONE_MS = 300;
/** A navigation that never lands (an error, a cancelled request) doesn't leave the bar running. */
const GIVE_UP_MS = 15_000;

/** A same-tab link to another page of the portal, clicked without modifier keys. */
function isPageLink(e: MouseEvent): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement)) return false;
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return false;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  // Same page with only a different #hash (the skip link, Settings sections): no navigation.
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

/**
 * A thin bar at the top of the window while a page loads after a click, so a slow connection doesn't look like a
 * missed click. Next's router has no navigation events, so it starts on link clicks and ends when the URL changes.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<Phase>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  // Link navigations are transitions too, and can stall the same way as the list filters.
  useStalledTransitionRetry(phase === 'loading');

  useEffect(() => {
    // Capture phase: Next's Link cancels the click's default before it bubbles up to the document.
    function onClick(e: MouseEvent) {
      if (!isPageLink(e)) return;
      clearTimeout(timer.current);
      setPhase('loading');
      timer.current = setTimeout(() => setPhase('idle'), GIVE_UP_MS);
    }
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    setPhase((current) => (current === 'loading' ? 'done' : current));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPhase('idle'), DONE_MS);
  }, [pathname, searchParams]);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5">
        <div
          className={cn(
            'h-full bg-primary motion-reduce:transition-none',
            phase === 'idle' && 'w-0 opacity-0',
            // Creeps towards 80% while the page loads, then fills and fades.
            phase === 'loading' && 'w-4/5 opacity-100 transition-[width] duration-[8000ms] ease-out',
            phase === 'done' && 'w-full opacity-0 transition-[width,opacity] duration-gentle ease-gentle',
          )}
        />
      </div>
      <span role="status" className="sr-only">
        {phase === 'loading' ? 'Loading page' : ''}
      </span>
    </>
  );
}

'use client';

import { useEffect, useState } from 'react';

/** How often a pending transition is nudged. A nudge that comes too early only re-renders the pending UI once more. */
const RETRY_MS = 250;

/**
 * While `pending` is true, re-renders the caller four times a second, so a stalled navigation still lands.
 *
 * Works around a React 19.2 bug (the React inside Next.js 15.5). A navigation is a transition that waits for the
 * page's server response, which streams in pieces. When a piece resolves while React is in the middle of rendering
 * that transition, React drops the wake-up and the transition never commits: the spinner keeps turning and the URL
 * stays the same, although all the data has arrived. Any other state update makes React render the transition again,
 * and then it commits. Remove this once the app is on a React release that keeps those wake-ups.
 */
export function useStalledTransitionRetry(pending: boolean): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => setTick((n) => n + 1), RETRY_MS);
    return () => clearInterval(id);
  }, [pending]);
}

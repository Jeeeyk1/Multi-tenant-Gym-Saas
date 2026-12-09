import { useEffect, useSyncExternalStore } from 'react';

// How many sheets and action toasts are up right now, so a popup can wait for them instead of covering them.
let openCount = 0;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Counts this overlay as open while `open` is true (and until it unmounts). */
export function useTrackOverlay(open: boolean) {
  useEffect(() => {
    if (!open) return;
    openCount += 1;
    notify();
    return () => {
      openCount -= 1;
      notify();
    };
  }, [open]);
}

/** True while any sheet or action toast is on screen. */
export function useOverlayOpen() {
  return useSyncExternalStore(subscribe, () => openCount > 0);
}

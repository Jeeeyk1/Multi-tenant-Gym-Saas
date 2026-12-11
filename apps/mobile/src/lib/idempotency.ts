import { useRef } from 'react';
import { randomUuidV4 } from './client-id';

/**
 * One Idempotency-Key per user action. A retry of the same request (after a timeout or an offline error) reuses the
 * key, so the API replays the first result instead of doing the work twice: a second meal log, a second AI charge,
 * a second staff action. A success, or a request with different input, starts a new key.
 */
export function useIdempotencyKey(): IdempotencyKey {
  // Created once, so it's stable across renders (safe in useCallback dependencies).
  const ref = useRef<IdempotencyKey | null>(null);
  if (!ref.current) ref.current = createIdempotencyKey();
  return ref.current;
}

export interface IdempotencyKey {
  /** The key for this input: the same as last time unless the input changed or the last request succeeded. */
  keyFor(input: unknown): string;
  /** Call after a success, so the next request (even with the same input) is a new action. */
  done(): void;
}

function createIdempotencyKey(): IdempotencyKey {
  let last: { input: string; key: string } | null = null;
  return {
    keyFor(input) {
      const serialised = JSON.stringify(input) ?? '';
      if (!last || last.input !== serialised) last = { input: serialised, key: randomUuidV4() };
      return last.key;
    },
    done() {
      last = null;
    },
  };
}

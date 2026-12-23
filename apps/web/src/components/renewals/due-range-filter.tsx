'use client';

import { useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { RenewalDueRange } from '@gym-saas/contracts';
import { SegmentedControl, Spinner, useStalledTransitionRetry } from '@gym-saas/ui';

export const DUE_RANGES: { value: RenewalDueRange; label: string }[] = [
  { value: RenewalDueRange.ALL, label: 'All' },
  { value: RenewalDueRange.NEXT_7_DAYS, label: '7 days' },
  { value: RenewalDueRange.NEXT_14_DAYS, label: '14 days' },
  { value: RenewalDueRange.EXPIRED, label: 'Expired' },
];

/** The Due tab's range, kept in the URL (?range=). Changing it goes back to page 1. */
export function DueRangeFilter({ value }: { value: RenewalDueRange }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  useStalledTransitionRetry(pending);

  function choose(range: RenewalDueRange) {
    const href = range === RenewalDueRange.ALL ? pathname : `${pathname}?range=${range}`;
    startTransition(() => router.replace(href, { scroll: false }));
  }

  return (
    <div className="flex items-center gap-3">
      <SegmentedControl label="Which memberships" options={DUE_RANGES} value={value} onChange={choose} />
      {pending ? <Spinner className="text-muted" label="Updating results" /> : null}
    </div>
  );
}

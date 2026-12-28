'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { searchOutline } from 'ionicons/icons';
import { Icon, SegmentedControl, Spinner, useStalledTransitionRetry } from '@gym-saas/ui';
import { SEARCH_MAX_LENGTH } from '@/lib/utils';

interface ListToolbarProps {
  searchLabel: string;
  /** Status filter; the first option should be "All" with value "". */
  statuses?: { value: string; label: string }[];
  /** URL parameter for the filter, e.g. "status" or "days". */
  filterParam?: string;
  filterLabel?: string;
}

const DEBOUNCE_MS = 300;

// Same component as apps/admin/src/components/tables/list-toolbar.tsx. It stays per app because it uses
// Next.js navigation, which the shared kit (packages/ui) does not depend on.

/**
 * Search box and status filter for a list page. State lives in the URL (?search=&status=),
 * so filtered lists are shareable and the server page does the querying. Changing a filter goes back to page 1.
 */
export function ListToolbar({ searchLabel, statuses, filterParam = 'status', filterLabel = 'Status filter' }: ListToolbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  useStalledTransitionRetry(pending);
  // Cut like the server page does, so a longer ?search= shows the text the results use.
  const [search, setSearch] = useState((params.get('search') ?? '').trim().slice(0, SEARCH_MAX_LENGTH));
  const first = useRef(true);
  // An unknown value (e.g. a hand-edited ?status= or ?days=) counts as the default "" option, as the server page does.
  const rawFilter = params.get(filterParam) ?? '';
  const filterValue = statuses?.some((s) => s.value === rawFilter) ? rawFilter : '';

  function apply(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    // Drop an unknown filter value instead of carrying it into the next URL.
    if (statuses && !filterValue) next.delete(filterParam);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete('page');
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => apply({ search: search.trim() }), DEBOUNCE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex h-control w-full items-center gap-2 rounded-md border border-border bg-surface px-3 focus-within:ring-2 focus-within:ring-focus-ring sm:w-80">
        <span className="sr-only">{searchLabel}</span>
        <Icon icon={searchOutline} size={16} className="text-icon-muted" />
        {/* 16 px text on phones: iOS zooms into smaller inputs on focus. */}
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder={searchLabel}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-placeholder sm:text-sm"
        />
        {pending ? <Spinner className="text-muted" label="Updating results" /> : null}
      </label>
      {statuses ? (
        <SegmentedControl
          className="max-w-full overflow-x-auto"
          label={filterLabel}
          options={statuses}
          value={filterValue}
          onChange={(value) => apply({ [filterParam]: value })}
        />
      ) : null}
    </div>
  );
}

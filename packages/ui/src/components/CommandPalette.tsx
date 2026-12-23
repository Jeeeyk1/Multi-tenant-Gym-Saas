'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { closeOutline, searchOutline } from 'ionicons/icons';
import { cn } from '../cn';
import { Icon } from './Icon';
import { Spinner } from './Spinner';

export interface CommandItem {
  id: string;
  label: string;
  /** Second line, e.g. a membership number. */
  description?: string;
  /** Section heading, e.g. "Pages" or "Actions". */
  group: string;
  /** An icon from `ionicons/icons`. */
  icon?: string;
  /** Extra words to match, e.g. "people" for Members. */
  keywords?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  /** Filtered here as the user types. */
  items: CommandItem[];
  /**
   * Searches somewhere else, e.g. the server, after a pause in typing. Its results are listed before `items`.
   * Throw to show an error; the other results stay usable.
   */
  onSearch?: (query: string) => Promise<CommandItem[]>;
  /** Shortest query `onSearch` is called for. */
  searchMinLength?: number;
  placeholder?: string;
}

const SEARCH_DELAY_MS = 250;
/** A longer query is cut in the "No results" line, which also wraps a long word instead of running off the edge. */
const QUOTED_QUERY_MAX = 60;

function shortened(query: string): string {
  const chars = Array.from(query); // by code point, so an emoji isn't cut in half
  return chars.length > QUOTED_QUERY_MAX ? `${chars.slice(0, QUOTED_QUERY_MAX).join('')}…` : query;
}

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; items: CommandItem[] }
  | { status: 'error' };

/**
 * ⌘K search: type to filter, arrows to move, Enter to run, Esc to close. Built on the native
 * <dialog>, so focus stays inside and returns to where it was.
 */
export function CommandPalette({
  open,
  onClose,
  items,
  onSearch,
  searchMinLength = 2,
  placeholder = 'Search pages and actions',
}: CommandPaletteProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  // By id, not index, so results arriving from `onSearch` don't move the highlight onto another item. Null follows
  // the first result.
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState<SearchState>({ status: 'idle' });
  const listId = useId();
  const statusId = useId();
  // Read through a ref so a new function on every render doesn't restart the search.
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setQuery('');
      setActiveId(null);
      setSearch({ status: 'idle' });
      el.showModal();
      inputRef.current?.focus();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const trimmed = query.trim();
  const searches = Boolean(onSearch) && trimmed.length >= searchMinLength;

  useEffect(() => {
    const searchFn = onSearchRef.current;
    if (!open || !searchFn || !searches) {
      setSearch({ status: 'idle' });
      return;
    }
    let current = true;
    setSearch({ status: 'loading' });
    const timer = setTimeout(() => {
      searchFn(trimmed).then(
        (found) => current && setSearch({ status: 'done', items: found }),
        () => current && setSearch({ status: 'error' }),
      );
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [open, searches, trimmed]);

  const results = useMemo(() => {
    const q = trimmed.toLowerCase();
    const local = q ? items.filter((i) => `${i.label} ${i.keywords ?? ''} ${i.group}`.toLowerCase().includes(q)) : items;
    return search.status === 'done' ? [...search.items, ...local] : local;
  }, [items, trimmed, search]);

  const activeIndex = Math.max(0, results.findIndex((r) => r.id === activeId));
  const active = results[activeIndex];
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector(`[id="${listId}-${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, listId, activeIndex]);

  function move(to: number) {
    const item = results[Math.min(Math.max(to, 0), results.length - 1)];
    if (item) setActiveId(item.id);
  }

  function run(item: CommandItem | undefined) {
    if (!item) return;
    onClose();
    item.onSelect();
  }

  // Keep group order as given, items in their original order within a group.
  const groups = results.reduce<Record<string, CommandItem[]>>((acc, item) => {
    (acc[item.group] ??= []).push(item);
    return acc;
  }, {});
  let index = -1;

  const searching = search.status === 'loading';
  const status = searching
    ? 'Searching…'
    : search.status === 'error'
      ? 'Search failed. Check your connection and try again.'
      : results.length === 0 && trimmed
        ? `No results for “${shortened(trimmed)}”`
        : '';

  return (
    <dialog
      ref={ref}
      aria-label="Search"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        // Near the top on phones, so the on-screen keyboard doesn't cover the results.
        'mt-4 w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-xl border border-border bg-surface p-0 text-foreground shadow-1 sm:mt-[12vh]',
        'backdrop:bg-scrim/50 backdrop:backdrop-blur-[2px]',
        open && 'animate-pop-in backdrop:animate-fade-in',
      )}
    >
      <div className="flex items-center gap-3 border-b border-border pl-4 pr-2 sm:pr-4">
        <Icon icon={searchOutline} size={16} className="shrink-0 text-icon-muted" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveId(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              move(activeIndex + 1);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              move(activeIndex - 1);
            } else if (e.key === 'Home' && e.ctrlKey) {
              e.preventDefault();
              move(0);
            } else if (e.key === 'End' && e.ctrlKey) {
              e.preventDefault();
              move(results.length - 1);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              run(active);
            } else if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
              // A search field uses the first Escape to clear itself, so the dialog's cancel never fires. Closing
              // here also returns focus to the opener, as the native close does.
              e.preventDefault();
              onClose();
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={active ? optionId(activeIndex) : undefined}
          aria-describedby={statusId}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          className="h-12 min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-placeholder [&::-webkit-search-cancel-button]:hidden"
        />
        {searching ? <Spinner className="text-muted" label="Searching" /> : null}
        <kbd className="hidden rounded-sm border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted sm:inline">Esc</kbd>
        {/* Touch screens have no Esc key. */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="flex h-control w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:hidden"
        >
          <Icon icon={closeOutline} size={20} />
        </button>
      </div>
      <div ref={listRef} className="max-h-[50dvh] overflow-y-auto p-2 sm:max-h-80">
        <p id={statusId} role="status" className={cn('px-3 text-sm text-muted break-words', status ? 'py-3' : 'sr-only')}>
          {status || (trimmed ? `${results.length} ${results.length === 1 ? 'result' : 'results'}` : '')}
        </p>
        <div id={listId} role="listbox" aria-label={placeholder}>
          {Object.entries(groups).map(([group, groupItems], groupIndex) => {
            const headingId = `${listId}-group-${groupIndex}`;
            return (
              <div key={group} role="group" aria-labelledby={headingId}>
                <p id={headingId} className="px-3 pb-1 pt-2 text-eyebrow text-muted">
                  {group}
                </p>
                {groupItems.map((item) => {
                  index += 1;
                  const i = index;
                  const selected = i === activeIndex;
                  return (
                    <div
                      key={item.id}
                      id={optionId(i)}
                      role="option"
                      aria-selected={selected}
                      onMouseMove={() => setActiveId(item.id)}
                      onClick={() => run(item)}
                      className={cn(
                        'flex min-h-control cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm',
                        selected ? 'bg-nav-active text-nav-active-foreground' : 'text-foreground',
                      )}
                    >
                      {item.icon ? <Icon icon={item.icon} size={16} className={cn('shrink-0', !selected && 'text-icon-muted')} /> : null}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{item.label}</span>
                        {item.description ? (
                          <span className={cn('block truncate text-xs', !selected && 'text-muted')}>{item.description}</span>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}

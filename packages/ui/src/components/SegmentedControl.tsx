'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '../cn';

interface SegmentedControlProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group, e.g. "Status filter". */
  label: string;
  className?: string;
}

/**
 * Single-select switch with an indicator that glides to the selected option (bouncy spring).
 *
 * Keyboard follows the WAI-ARIA radio group pattern: the group is one Tab stop (the selected option), and the arrow
 * keys, Home and End move to another option and select it, wrapping at the ends. Selecting by keyboard calls the same
 * `onChange` as a click.
 */
export function SegmentedControl<T extends string>({ options, value, onChange, label, className }: SegmentedControlProps<T>) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = refs.current[value];
    if (el) setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, options]);

  // The Tab stop. If the value matches no option, the first option takes it so the group can still be reached.
  const tabStop = options.some((o) => o.value === value) ? value : options[0]?.value;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || options.length === 0) return;
    // Move from the option that has focus, not the selected value: a URL-driven value can lag behind quick key presses.
    const focused = options.findIndex((o) => refs.current[o.value] === e.target);
    const from = focused === -1 ? Math.max(0, options.findIndex((o) => o.value === value)) : focused;
    const last = options.length - 1;
    let to: number;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        to = from === last ? 0 : from + 1;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        to = from === 0 ? last : from - 1;
        break;
      case 'Home':
        to = 0;
        break;
      case 'End':
        to = last;
        break;
      default:
        return;
    }
    e.preventDefault();
    const next = options[to];
    refs.current[next.value]?.focus();
    if (next.value !== value) onChange(next.value);
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('relative inline-flex rounded-md bg-segment-track p-1', className)}
    >
      {indicator ? (
        <span
          aria-hidden
          className="absolute bottom-1 top-1 rounded-sm bg-surface shadow-sm transition-[left,width] duration-bouncy ease-bouncy"
          style={{ left: indicator.left, width: indicator.width }}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[o.value] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={o.value === tabStop ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              // 44 px tall on phones, where it is tapped.
              'relative z-[1] h-11 shrink-0 whitespace-nowrap rounded-sm px-3 text-sm font-semibold transition-colors sm:h-8',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring',
              selected ? 'text-foreground' : 'text-muted hover:text-foreground',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

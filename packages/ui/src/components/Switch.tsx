'use client';

import { cn } from '../cn';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name if no <label htmlFor> exists. */
  label?: string;
  id?: string;
  describedBy?: string;
  disabled?: boolean;
  className?: string;
}

/** On/off switch: filled primary when on, outlined when off. */
export function Switch({ checked, onChange, label, id, describedBy, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-1 ring-2 ring-inset transition-colors duration-snappy ease-snappy',
        // Larger hit area.
        "before:absolute before:-inset-2 before:content-['']",
        // Outline, not ring: the ring is the off-state border.
        'outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-primary ring-primary' : 'bg-surface ring-muted',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'h-3 w-3 rounded-full transition-[transform,background-color] duration-snappy ease-snappy',
          checked ? 'translate-x-4 bg-primary-foreground' : 'translate-x-0 bg-muted',
        )}
      />
    </button>
  );
}

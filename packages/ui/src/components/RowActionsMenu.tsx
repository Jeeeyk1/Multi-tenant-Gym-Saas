'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../cn';
import { useConfirm, type ConfirmOptions } from './Confirm';
import { Icon } from './Icon';
import { Spinner } from './Spinner';
import { useToast } from './Toast';

export interface RowAction {
  id: string;
  label: string;
  /** An icon from `ionicons/icons`. */
  icon?: string;
  /** Red text, for actions like deactivate or remove. */
  destructive?: boolean;
  disabled?: boolean;
  /** Ask before running. `onSelect` only runs if the user confirms. Needs `ConfirmProvider`. */
  confirm?: ConfirmOptions;
  /**
   * Return a promise to show a spinner on the trigger until it settles. Handle expected errors here; anything
   * thrown shows a generic error toast. Needs `ToastProvider`.
   */
  onSelect: () => void | Promise<unknown>;
}

interface RowActionsMenuProps {
  actions: RowAction[];
  /** Accessible name of the trigger, e.g. "Actions for Jane Doe". */
  label: string;
  className?: string;
}

const MENU_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape', 'Tab']);
const GAP = 6;
const EDGE = 8;

/**
 * The ⋮ button at the end of a table row. Opens a small menu of actions below it (above when there's
 * no room). Rendered in a portal so a table card's `overflow-hidden` doesn't clip it.
 * Arrows move, Enter runs, Esc or a click outside closes.
 */
export function RowActionsMenu({ actions, label, className }: RowActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<CSSProperties>();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const confirm = useConfirm();
  const toast = useToast();

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  // Place the menu once it has rendered and its height is known. This runs before the browser paints, so the
  // menu is never seen in the wrong place, and it stays focusable (a hidden element would ignore focus()).
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    // clientWidth/clientHeight leave out scrollbars, as fixed positioning does. window.innerWidth includes them,
    // which shifts the menu left by the scrollbar's width on Windows.
    const { clientWidth, clientHeight } = document.documentElement;
    const right = Math.max(EDGE, clientWidth - trigger.right);
    const fitsBelow = trigger.bottom + GAP + menu.offsetHeight <= clientHeight - EDGE;
    setStyle(
      fitsBelow
        ? { top: trigger.bottom + GAP, right, transformOrigin: 'top right' }
        : { bottom: clientHeight - trigger.top + GAP, right, transformOrigin: 'bottom right' },
    );
    // The new position isn't applied yet, so stop focus() from scrolling to where the menu sits now. A scroll
    // would close it straight away.
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    }
    // The menu is fixed in place, so it would drift away from its row on scroll.
    const onScrollOrResize = () => close(false);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, close]);

  async function run(action: RowAction) {
    close(true);
    // Ask first, so the spinner only covers the work itself, not the time spent deciding.
    if (action.confirm && !(await confirm(action.confirm))) return;
    try {
      // Inside the try so a synchronous throw gets the toast too.
      const result = action.onSelect();
      if (result instanceof Promise) {
        setBusy(true);
        await result;
      }
    } catch {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // React bubbles portal events through the component tree, so a row's key handlers would see the keys handled
    // here. Other keys pass through, so page shortcuts such as ⌘K still work.
    if (MENU_KEYS.has(e.key)) e.stopPropagation();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (i: number) => items[(i + items.length) % items.length]?.focus();
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        focusAt(index + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        // With no item focused, go to the last one.
        focusAt(index === -1 ? items.length - 1 : index - 1);
        break;
      case 'Home':
        e.preventDefault();
        focusAt(0);
        break;
      case 'End':
        e.preventDefault();
        focusAt(items.length - 1);
        break;
      case 'Escape':
        e.preventDefault();
        close(true);
        break;
      case 'Tab':
        // The menu sits at the end of <body>, so a normal Tab would leave the page. Go back to the trigger.
        e.preventDefault();
        close(true);
        break;
    }
  }

  if (actions.length === 0) return null;
  // A menu with nothing to choose can't take focus, so keyboard users couldn't close it. Don't open it at all.
  const allDisabled = actions.every((a) => a.disabled);
  const unavailable = busy || allDisabled;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        // aria-disabled, not disabled: a disabled button drops keyboard focus while the action runs.
        aria-disabled={unavailable || undefined}
        aria-busy={busy || undefined}
        onClick={(e) => {
          // Keep the click from reaching a clickable row.
          e.stopPropagation();
          if (unavailable) return;
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open && !unavailable) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted',
          'transition-colors duration-snappy ease-snappy hover:bg-hover hover:text-foreground',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring',
          unavailable && 'cursor-default hover:bg-transparent hover:text-muted',
          allDisabled && !busy && 'opacity-50',
          open && 'bg-hover text-foreground',
          className,
        )}
      >
        {busy ? <Spinner label="Working" /> : <KebabGlyph />}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKeyDown}
            // React bubbles portal events through the component tree, so a clickable row would see this click.
            onClick={(e) => e.stopPropagation()}
            style={style}
            // Raised surface: in dark mode the plain surface is the table's own colour, so the menu would blend in.
            className="fixed z-50 min-w-44 animate-pop-in rounded-lg border border-border bg-surface-raised p-1 text-foreground shadow-1"
          >
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => run(action)}
                className={cn(
                  'flex w-full items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm font-medium',
                  'transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none',
                  // In dark mode --hover equals --surface-raised, so use the lighter border colour instead.
                  'dark:hover:bg-border dark:focus-visible:bg-border',
                  'disabled:pointer-events-none disabled:opacity-50',
                  action.destructive ? 'text-destructive-text' : 'text-foreground',
                )}
              >
                {action.icon ? (
                  <Icon icon={action.icon} size={16} className={action.destructive ? undefined : 'text-muted'} />
                ) : null}
                {action.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/** Three vertical dots. Drawn inline so the package doesn't need ionicons. */
function KebabGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="8" cy="3" r="1.5" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="8" cy="13" r="1.5" />
    </svg>
  );
}

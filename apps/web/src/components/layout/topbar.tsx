'use client';

import type { ReactNode, RefObject } from 'react';
import { chevronBackOutline, menuOutline, searchOutline } from 'ionicons/icons';
import { Icon, cn } from '@gym-saas/ui';

interface TopbarProps {
  /** Current page name, shown on small screens where the sidebar is hidden. */
  title: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  menuOpen: boolean;
  menuButtonRef: RefObject<HTMLButtonElement>;
  /** Id of the drawer the menu button opens. */
  menuControls: string;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
  /** What ⌘K searches, e.g. "Search members, pages and actions". */
  searchLabel: string;
  /** The page-wide primary action, e.g. "Check in member". */
  action?: ReactNode;
}

const ICON_BUTTON =
  'flex h-control w-11 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring';

export function Topbar({
  title,
  collapsed,
  onToggleCollapsed,
  menuOpen,
  menuButtonRef,
  menuControls,
  onOpenMenu,
  onOpenSearch,
  searchLabel,
  action,
}: TopbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/75">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={onOpenMenu}
        className={cn(ICON_BUTTON, 'lg:hidden')}
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls={menuControls}
      >
        <Icon icon={menuOutline} size={18} />
      </button>
      <button
        type="button"
        onClick={onToggleCollapsed}
        className={cn(ICON_BUTTON, 'hidden lg:flex')}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-pressed={collapsed}
      >
        <Icon icon={chevronBackOutline} size={16} className={cn('transition-transform duration-gentle ease-gentle', collapsed && 'rotate-180')} />
      </button>
      <p className="min-w-0 truncate font-heading text-body font-bold text-foreground lg:hidden">{title}</p>

      <button
        type="button"
        onClick={onOpenSearch}
        className="ml-auto flex h-control w-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border bg-background text-sm text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:w-60 sm:justify-start md:w-80 sm:px-3.5"
        aria-label={searchLabel}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
      >
        <Icon icon={searchOutline} size={18} className="shrink-0" />
        <span className="hidden truncate sm:inline">{searchLabel}</span>
        <kbd className="ml-auto hidden rounded-sm border border-border bg-surface px-1.5 font-mono text-[11px] sm:inline">⌘K</kbd>
      </button>
      {action}
    </header>
  );
}

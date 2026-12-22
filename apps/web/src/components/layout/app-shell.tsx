'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { personOutline } from 'ionicons/icons';
import { CommandPalette, cn, type CommandItem } from '@gym-saas/ui';
import { searchMembers } from '@/lib/actions/member-search';
import { Sidebar, type SidebarProps } from './sidebar';
import { Topbar } from './topbar';
import { isActiveHref, visibleNavGroups } from './nav-items';
import { useTheme } from './use-theme';

const COLLAPSED_KEY = 'fitops.sidebar.collapsed';
const DRAWER_ID = 'app-menu-drawer';
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

interface AppShellProps extends Omit<SidebarProps, 'collapsed' | 'onNavigate'> {
  /** The page-wide primary action shown in the top bar. */
  action?: ReactNode;
  children: ReactNode;
}

/**
 * Staff web frame: collapsible sidebar (remembered per browser), a drawer on small screens,
 * a top bar, and ⌘K search over the pages the user can open and, for roles that can view members, the gym's members.
 */
export function AppShell({ action, children, ...sidebar }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { dark, toggle } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSED_KEY) === '1');
    } catch {
      /* localStorage unavailable */
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, c ? '0' : '1');
      } catch {
        /* localStorage unavailable */
      }
      return !c;
    });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close the drawer whenever the route changes.
  useEffect(() => setDrawerOpen(false), [pathname]);

  // The drawer acts like the portal's dialogs: focus moves in, Tab stays inside, Esc closes it, and focus
  // goes back to the menu button.
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasDrawerOpen = useRef(false);
  useEffect(() => {
    if (!drawerOpen) {
      if (wasDrawerOpen.current) menuButtonRef.current?.focus();
      wasDrawerOpen.current = false;
      return;
    }
    wasDrawerOpen.current = true;
    const panel = drawerRef.current;
    panel?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const inside = panel.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const groups = visibleNavGroups(sidebar.permissions);
  const title = groups.flatMap((g) => g.items).find((i) => isActiveHref(pathname, i.href))?.label ?? 'FitOps';

  const commands = useMemo<CommandItem[]>(
    () => [
      ...groups.flatMap((g) =>
        g.items.map((i) => ({
          id: i.href,
          label: i.label,
          group: 'Pages',
          icon: i.icon,
          keywords: `${g.label} ${i.keywords ?? ''}`,
          onSelect: () => router.push(i.href),
        })),
      ),
      { id: 'theme', label: dark ? 'Switch to light mode' : 'Switch to dark mode', group: 'Actions', keywords: 'theme appearance', onSelect: toggle },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sidebar.permissions, dark],
  );

  const canFindMembers = sidebar.permissions.includes('members.view');
  const findMembers = useCallback(
    async (query: string): Promise<CommandItem[]> => {
      const members = await searchMembers(query);
      return members.map((m) => ({
        id: `member-${m.id}`,
        label: m.fullName,
        description: m.membershipNumber,
        group: 'Members',
        icon: personOutline,
        onSelect: () => router.push(`/dashboard/members/${m.id}`),
      }));
    },
    [router],
  );
  const searchLabel = canFindMembers ? 'Search members, pages and actions' : 'Search pages and actions';

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-surface focus:px-4 focus:py-3 focus:text-label focus:text-foreground focus:shadow-1 focus:outline-none focus:ring-2 focus:ring-focus-ring"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <div className="hidden lg:flex">
        <Sidebar {...sidebar} collapsed={collapsed} />
      </div>

      {/* Mobile drawer */}
      {/* `invisible` keeps the closed drawer out of the tab order; it switches only after the slide-out. Opening has no
          delay, so focus can move in straight away. */}
      <div
        className={cn(
          'fixed inset-0 z-50 lg:hidden',
          drawerOpen ? 'visible' : 'invisible transition-[visibility] duration-gentle',
        )}
      >
        <div
          className={cn('absolute inset-0 bg-scrim/50 transition-opacity duration-200', drawerOpen ? 'opacity-100' : 'opacity-0')}
          onClick={() => setDrawerOpen(false)}
        />
        <div
          ref={drawerRef}
          id={DRAWER_ID}
          className={cn(
            'absolute inset-y-0 left-0 shadow-1 transition-transform duration-gentle ease-gentle',
            drawerOpen ? 'translate-x-0' : '-translate-x-full',
          )}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <Sidebar {...sidebar} onNavigate={() => setDrawerOpen(false)} />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={title}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          menuOpen={drawerOpen}
          menuButtonRef={menuButtonRef}
          menuControls={DRAWER_ID}
          onOpenMenu={() => setDrawerOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          searchLabel={searchLabel}
          action={action}
        />
        <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
          {children}
        </main>
      </div>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        items={commands}
        onSearch={canFindMembers ? findMembers : undefined}
        placeholder={searchLabel}
      />
    </div>
  );
}

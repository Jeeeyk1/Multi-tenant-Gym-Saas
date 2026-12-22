import Link from 'next/link';
import { cn } from '@/lib/utils';

export type RenewalsTab = 'due' | 'history';

const TABS: { value: RenewalsTab; label: string; href: string }[] = [
  { value: 'due', label: 'Due', href: '/dashboard/renewals' },
  { value: 'history', label: 'History', href: '/dashboard/renewals?tab=history' },
];

/** Due and History as links, so the tab is in the URL and back, forward and refresh keep it. */
export function RenewalsTabs({ current }: { current: RenewalsTab }) {
  return (
    <nav aria-label="Renewals" className="flex gap-1 border-b border-border">
      {TABS.map((tab) => {
        const selected = tab.value === current;
        return (
          <Link
            key={tab.value}
            href={tab.href}
            aria-current={selected ? 'page' : undefined}
            className={cn(
              '-mb-px inline-flex min-h-control items-center border-b-2 px-4 text-sm font-semibold transition-colors',
              'rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
              selected ? 'border-primary text-foreground' : 'border-transparent text-muted hover:text-foreground',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

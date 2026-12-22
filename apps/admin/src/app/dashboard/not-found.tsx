import Link from 'next/link';
import { compassOutline } from 'ionicons/icons';
import { EmptyState, buttonClasses } from '@gym-saas/ui';

/** An unknown URL under /dashboard, shown inside the console so the navigation stays. */
export default function DashboardNotFound() {
  return (
    <div className="max-w-lg p-4 sm:p-8">
      <div className="rounded-xl border border-border bg-surface">
        <EmptyState
          icon={compassOutline}
          title="Page not found"
          message="The link may be old or mistyped."
          action={
            <Link href="/dashboard" className={buttonClasses('secondary', 'sm')}>
              Go to overview
            </Link>
          }
        />
      </div>
    </div>
  );
}

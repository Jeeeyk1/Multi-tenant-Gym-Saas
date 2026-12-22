import Link from 'next/link';
import { businessOutline } from 'ionicons/icons';
import { EmptyState, buttonClasses } from '@gym-saas/ui';

/** An unknown or malformed gym id, shown inside the console so the navigation stays. */
export default function GymNotFound() {
  return (
    <div className="max-w-lg p-4 sm:p-8">
      <div className="rounded-xl border border-border bg-surface">
        <EmptyState
          icon={businessOutline}
          title="Gym not found"
          message="This gym doesn't exist. The link may be old or mistyped."
          action={
            <Link href="/dashboard/gyms" className={buttonClasses('secondary', 'sm')}>
              Back to gyms
            </Link>
          }
        />
      </div>
    </div>
  );
}

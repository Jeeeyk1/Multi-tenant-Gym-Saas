import Link from 'next/link';
import { compassOutline } from 'ionicons/icons';
import { EmptyState, PageContainer, buttonClasses } from '@gym-saas/ui';

/** An unknown URL under /dashboard, shown inside the app shell so the navigation stays. */
export default function DashboardNotFound() {
  return (
    <PageContainer width="form">
      <div className="rounded-xl border border-border bg-surface">
        <EmptyState
          icon={compassOutline}
          title="Page not found"
          message="The link may be old or mistyped."
          action={
            <Link href="/dashboard" className={buttonClasses('secondary', 'sm')}>
              Go to dashboard
            </Link>
          }
        />
      </div>
    </PageContainer>
  );
}

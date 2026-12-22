import Link from 'next/link';
import { personOutline } from 'ionicons/icons';
import { EmptyState, PageContainer, buttonClasses } from '@gym-saas/ui';

/** An unknown id, a malformed one, or another gym's member: all look the same, so nothing leaks. */
export default function MemberNotFound() {
  return (
    <PageContainer width="form">
      <div className="rounded-xl border border-border bg-surface">
        <EmptyState
          icon={personOutline}
          title="Member not found"
          message="This member doesn't exist or isn't part of your gym."
          action={
            <Link href="/dashboard/members" className={buttonClasses('secondary', 'sm')}>
              Back to members
            </Link>
          }
        />
      </div>
    </PageContainer>
  );
}

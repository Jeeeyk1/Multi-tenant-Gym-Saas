import type { Metadata } from 'next';
import Link from 'next/link';
import { compassOutline } from 'ionicons/icons';
import { EmptyState, buttonClasses } from '@gym-saas/ui';
import { FitOpsLockup } from '@/components/brand/fitops-mark';

export const metadata: Metadata = { title: 'Page not found' };

/** Any URL outside the dashboard that matches no page. Unknown dashboard URLs get `dashboard/not-found.tsx`. */
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm text-center">
        <FitOpsLockup size={40} className="mb-8" />
        <div className="rounded-xl border border-border bg-surface">
          <EmptyState
            icon={compassOutline}
            title="Page not found"
            message="The link may be old or mistyped."
            action={
              <Link href="/" className={buttonClasses('primary', 'md')}>
                Go to sign-in
              </Link>
            }
          />
        </div>
      </div>
    </main>
  );
}

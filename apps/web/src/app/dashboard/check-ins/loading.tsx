import { PageContainer, Skeleton } from '@gym-saas/ui';

const HISTORY_ROWS = 8;

/** Shown while Check-ins loads: the header, the in-gym line and history rows in the page's own layout. */
export default function CheckInsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading check-ins">
      <PageContainer className="space-y-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-4 w-28" />
          </div>
          <Skeleton className="h-control w-40 rounded-md" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-12 rounded-xl" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-control rounded-md" />
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {Array.from({ length: HISTORY_ROWS }, (_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3">
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="hidden h-4 w-24 sm:block" />
                <Skeleton className="h-6 w-20 rounded-pill" />
              </div>
            ))}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

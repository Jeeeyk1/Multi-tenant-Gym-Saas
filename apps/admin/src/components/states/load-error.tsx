import { cloudOfflineOutline, warningOutline } from 'ionicons/icons';
import { EmptyState } from '@gym-saas/ui';
import type { LoadFailure } from '@/lib/api';

/** A page's failed load. Only a request that never reached the API says the API may be down. */
export function LoadError({ what, failure }: { what: string; failure: LoadFailure }) {
  const unreachable = failure === 'unreachable';
  return (
    <EmptyState
      icon={unreachable ? cloudOfflineOutline : warningOutline}
      tone="error"
      title={`Couldn't load ${what}`}
      message={
        unreachable
          ? 'The server could not be reached. Check that the API is running, then reload the page.'
          : 'Something went wrong on the server. Reload the page to try again.'
      }
    />
  );
}

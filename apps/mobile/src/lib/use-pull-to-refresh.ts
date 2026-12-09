import { useCallback, useState } from 'react';

/**
 * The pull-to-refresh spinner for a user's pull only. Background refetches (focus, invalidation) stay silent,
 * which `isRefetching` alone can't tell apart.
 */
export function usePullToRefresh(refresh: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refresh().finally(() => setRefreshing(false));
  }, [refresh]);
  return { refreshing, onRefresh };
}

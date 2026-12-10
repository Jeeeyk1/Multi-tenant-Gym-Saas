import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../context/AuthContext';

const SEEN_KEY_PREFIX = 'rest_alerts_off_notice_seen:';

export type RestAlertNotice = 'full' | 'compact';

/**
 * How the rest timer says alerts are off: the full note the first time this member sees it on this device, then a
 * small bell-off button. Null while alerts are on or the flag is still being read.
 */
export function useRestAlertNotice(alertsOff: boolean): RestAlertNotice | null {
  const { user } = useAuth();
  const userId = user?.id;
  const [notice, setNotice] = useState<RestAlertNotice | null>(null);

  useEffect(() => {
    if (!alertsOff || !userId || notice) return;
    let cancelled = false;
    const key = `${SEEN_KEY_PREFIX}${userId}`;
    AsyncStorage.getItem(key)
      .then((seen) => {
        if (cancelled) return;
        if (seen) {
          setNotice('compact');
          return;
        }
        // Stays full for this rest; the next one is compact.
        setNotice('full');
        AsyncStorage.setItem(key, '1').catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setNotice('full');
      });
    return () => {
      cancelled = true;
    };
  }, [alertsOff, userId, notice]);

  return alertsOff ? notice : null;
}

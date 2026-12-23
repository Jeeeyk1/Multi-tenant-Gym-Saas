import React from 'react';
import { View } from 'react-native';
import { Notice } from '../onboarding/controls';
import { useMyMember } from '../../hooks/members';
import { MemberStatus } from '../../constants/enums';

/**
 * For screens where the member adds or changes things (workouts, meals, weigh-ins, PRs, chat): says up front that an
 * expired membership is read-only, so the API's MEMBERSHIP_NOT_ACTIVE doesn't come as a surprise. `members/me`
 * reports the status the membership has now, so a membership past its date shows as expired before the nightly job.
 * Renders nothing while the member loads or when the membership is active. `what` names what's paused, e.g.
 * "Logging meals is".
 */
export function MembershipReadOnlyNote({
  what,
  testID = 'membership-read-only-note',
}: {
  what: string;
  testID?: string;
}) {
  const memberQ = useMyMember();
  if (!memberQ.data || memberQ.data.status === MemberStatus.ACTIVE) return null;
  return (
    <View testID={testID}>
      <Notice tone="info">
        {`Your membership has expired. ${what} paused until you renew it at your gym. You can still see everything you logged.`}
      </Notice>
    </View>
  );
}

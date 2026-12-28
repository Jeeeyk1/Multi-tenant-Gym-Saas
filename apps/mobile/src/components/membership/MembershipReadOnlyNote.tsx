import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Notice } from '../onboarding/controls';
import { useMyMember } from '../../hooks/members';
import { MemberStatus } from '../../constants/enums';

/**
 * For screens where the member adds or changes things (workouts, meals, weigh-ins, PRs, chat): says up front that an
 * expired membership is read-only, so the API's MEMBERSHIP_NOT_ACTIVE doesn't come as a surprise. `members/me`
 * reports the status the membership has now, so a membership past its date shows as expired before the nightly job.
 * Renders nothing while the member loads or when the membership is active. `what` names what's paused, e.g.
 * "Logging meals is"; `still` says what the member can still do.
 */
export function MembershipReadOnlyNote({
  what,
  still = 'You can still see everything you logged.',
  testID = 'membership-read-only-note',
  style,
}: {
  what: string;
  still?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const memberQ = useMyMember();
  if (!memberQ.data || memberQ.data.status === MemberStatus.ACTIVE) return null;
  const message = `Your membership has expired. ${what} paused until you renew it at your gym. ${still}`;
  return (
    // One screen-reader stop with the message only: no live region or announcement, so it's read when reached and
    // not again when the screen re-renders.
    <View testID={testID} style={style} accessible accessibilityLabel={message}>
      <Notice tone="info">{message}</Notice>
    </View>
  );
}

import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import { useMyProfile } from '../../hooks/members';

/**
 * Shown on the member's AI features when health data consent is off: the API then leaves out age, body
 * measurements and injuries (the coach, meal plans and workout plans). Renders nothing with consent, or
 * while the profile is loading. `what` names the feature, e.g. "your coach doesn't" or "this plan doesn't".
 */
export function HealthDataOffNote({
  what,
  style,
  testID = 'health-data-off-note',
}: {
  what: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}) {
  const { theme } = useTheme();
  const profileQ = useMyProfile();
  if (!profileQ.data || profileQ.data.healthDataConsentAt) return null;
  return (
    <Text variant="caption" style={[{ color: theme.colors.textMuted }, style]} testID={testID}>
      Health data is off, so {what} use your body stats, injuries or targets. You can turn it on when you set up
      your fitness plan.
    </Text>
  );
}

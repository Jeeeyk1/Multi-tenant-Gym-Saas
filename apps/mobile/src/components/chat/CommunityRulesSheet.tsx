import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { SPACING } from '../../constants/theme';
import { Text } from '../Text';
import { Button, Sheet } from '../ui';
import type { CommunityRules } from '../../types';

interface CommunityRulesSheetProps {
  visible: boolean;
  rules: CommunityRules | null;
  accepting: boolean;
  onAccept: () => void;
  onClose: () => void;
}

/** The community rules a member accepts before their first post. */
export function CommunityRulesSheet({ visible, rules, accepting, onAccept, onClose }: CommunityRulesSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;

  return (
    <Sheet visible={visible && rules !== null} onClose={onClose} title="Community rules">
      {rules ? (
        <View style={styles.wrap}>
          <Text style={[styles.intro, { color: C.textSecondary }]}>
            Before you post, please agree to keep the chat friendly for everyone.
          </Text>
          {rules.rules.map((rule, i) => (
            <View key={rule} style={styles.row}>
              <Text style={[styles.number, { color: theme.accentText }]}>{i + 1}.</Text>
              <Text style={[styles.rule, { color: C.text }]}>{rule}</Text>
            </View>
          ))}
          <Button label="Accept and continue" onPress={onAccept} status={accepting ? 'loading' : 'idle'} style={styles.button} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.sm },
  intro: { fontSize: 14, marginBottom: SPACING.xs },
  row: { flexDirection: 'row', gap: SPACING.sm },
  number: { fontSize: 14, minWidth: 18 },
  rule: { fontSize: 14, lineHeight: 20, flex: 1 },
  button: { marginTop: SPACING.sm },
});

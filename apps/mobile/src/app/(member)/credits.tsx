import { useMemo } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from '../../components/Text';
import { ScreenHeader } from '../../components/ui';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../constants/theme';

const Z_ANATOMY_URL = 'https://github.com/Z-Anatomy/The-blend';
const BODYPARTS3D_URL = 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/';
const CC_BY_SA_4_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';
const CC_BY_SA_2_1_JP_URL = 'https://creativecommons.org/licenses/by-sa/2.1/jp/';
const FREE_EXERCISE_DB_URL = 'https://github.com/yuhonas/free-exercise-db';

/**
 * Attribution for third-party content shown in the app. The muscle-map clips are adapted from
 * CC BY-SA models, whose license requires this credit, a license link and a note of the changes.
 * free-exercise-db is public domain, so its credit is a courtesy.
 */
export default function CreditsScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);

  const link = (label: string, url: string) => (
    <Text style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(url)}>
      {label}
    </Text>
  );

  return (
    <View style={styles.root}>
      <ScreenHeader title="Credits" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.heading}>3D muscle animations</Text>
          <Text style={styles.body}>
            The muscle animations in workouts are made from {link('Z-Anatomy', Z_ANATOMY_URL)}, licensed{' '}
            {link('CC BY-SA 4.0', CC_BY_SA_4_URL)}. Z-Anatomy is based on{' '}
            {link('BodyParts3D', BODYPARTS3D_URL)} © The Database Center for Life Science, licensed{' '}
            {link('CC BY-SA 2.1 JP', CC_BY_SA_2_1_JP_URL)}.
          </Text>
          <Text style={styles.body}>
            We rendered the models as short animations that highlight one muscle group. The animations are shared
            under {link('CC BY-SA 4.0', CC_BY_SA_4_URL)}.
          </Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.heading}>Exercise library</Text>
          <Text style={styles.body}>
            Exercise names, details and photos come from {link('free-exercise-db', FREE_EXERCISE_DB_URL)}, which is in
            the public domain.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    content: { padding: SPACING.md, gap: SPACING.md },
    card: {
      backgroundColor: C.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: C.border,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    heading: { fontSize: 16, color: C.text, ...FONT.semibold },
    body: { fontSize: 14, lineHeight: 20, color: C.textMuted, ...FONT.regular },
    link: { color: C.text, textDecorationLine: 'underline' },
  });
}

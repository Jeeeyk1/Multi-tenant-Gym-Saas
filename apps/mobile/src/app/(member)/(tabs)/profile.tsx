import { useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Text } from '../../../components/Text';
import QRCode from 'react-native-qrcode-svg';
import { useRouter } from 'expo-router';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import {
  useMyMember,
  useMyProfile,
  useUpdateMyProfile,
} from '../../../hooks/members';
import { useMyBadges } from '../../../hooks/badges';
import type { EquippedBadge, GymMember, MemberBadge, MemberProfile } from '../../../types';
import { BadgeMedal, rareMedalRoom } from '../../../components/badges/BadgeMedal';
import { BadgeStack } from '../../../components/badges/BadgeStack';
import { CATEGORY_LABEL, CATEGORY_ORDER, memberBadgeKey, memberBadgeView } from '../../../components/badges/badge-labels';
import {
  ActivityLevel,
  ALLERGY_NOTE_MAX_LENGTH,
  Allergen,
  DietType,
  ExperienceLevel,
  FitnessGoal,
  PreferredStyle,
  UnitSystem,
} from '../../../constants/enums';
import { cmToFeetInches, feetInchesToCm, formatWeight, parseWeight, toNumber } from '../../../lib/units';
import { FONT, RADIUS, SPACING } from '../../../constants/theme';
import { onAccent } from '../../../theme/accent';
import { PoweredByFitOps } from '../../../components/Logo';
import { APP_VERSION, PRIVACY_URL, TERMS_URL, VERSOLUTIONS_URL } from '../../../constants/brand';
import type { ColorPalette } from '../../../constants/theme';
import { setPreferredView } from '../../../lib/preferred-view';
import { Icon, StatusBarFill } from '../../../components/ui';

// ─── Display label maps ───────────────────────────────────────────────────────

const GOAL_LABELS: Record<FitnessGoal, string> = {
  [FitnessGoal.LOSE_WEIGHT]: 'Lose weight',
  [FitnessGoal.BUILD_MUSCLE]: 'Build muscle',
  [FitnessGoal.GET_FIT]: 'Get fit',
  [FitnessGoal.STAY_HEALTHY]: 'Stay healthy',
  [FitnessGoal.OTHER]: 'Other',
};

const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  [ActivityLevel.SEDENTARY]: 'Mostly sitting',
  [ActivityLevel.LIGHT]: 'Lightly active',
  [ActivityLevel.MODERATE]: 'Moderately active',
  [ActivityLevel.VERY_ACTIVE]: 'Very active',
  [ActivityLevel.ATHLETE]: 'Athlete',
};

const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  [ExperienceLevel.BEGINNER]: 'Beginner',
  [ExperienceLevel.INTERMEDIATE]: 'Intermediate',
  [ExperienceLevel.ADVANCED]: 'Advanced',
};

const STYLE_LABELS: Record<PreferredStyle, string> = {
  [PreferredStyle.WEIGHTS]: 'Weights',
  [PreferredStyle.CARDIO]: 'Cardio',
  [PreferredStyle.MIXED]: 'Mixed',
  [PreferredStyle.HIIT]: 'HIIT',
};

const ALLERGEN_LABELS: Record<Allergen, string> = {
  [Allergen.PEANUTS]: 'Peanuts',
  [Allergen.TREE_NUTS]: 'Tree nuts',
  [Allergen.DAIRY]: 'Dairy',
  [Allergen.EGGS]: 'Eggs',
  [Allergen.FISH]: 'Fish',
  [Allergen.SHELLFISH]: 'Shellfish',
  [Allergen.SOY]: 'Soy',
  [Allergen.GLUTEN]: 'Gluten',
  [Allergen.SESAME]: 'Sesame',
};

const DIET_LABELS: Record<DietType, string> = {
  [DietType.NONE]: 'None',
  [DietType.VEGETARIAN]: 'Vegetarian',
  [DietType.VEGAN]: 'Vegan',
  [DietType.HALAL]: 'Halal',
  [DietType.GLUTEN_FREE]: 'Gluten-free',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "Peanuts, Shellfish, kiwi" — the list, then the member's own note; null with neither. */
function allergySummary(p: MemberProfile): string | null {
  const parts = (p.allergies ?? []).map((a) => ALLERGEN_LABELS[a as Allergen] ?? a);
  if (p.allergyNote) parts.push(p.allergyNote);
  return parts.length > 0 ? parts.join(', ') : null;
}

function getInitials(name: string) {
  return name.split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
}

function fmtEnum(value: string | null | undefined, labels: Record<string, string>): string {
  if (!value) return '—';
  return labels[value] ?? value;
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function StatusBadge({ status }: { status: GymMember['status'] }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const map = {
    ACTIVE:    { label: 'Active',    color: C.success,  bg: C.successBg },
    EXPIRED:   { label: 'Expired',   color: C.error,    bg: C.errorBg },
    SUSPENDED: { label: 'Suspended', color: C.warning,  bg: C.warningBg },
  };
  const s = map[status];
  return (
    <View style={{ backgroundColor: s.bg, paddingHorizontal: SPACING.sm, paddingVertical: 4, borderRadius: RADIUS.full }}>
      <Text style={{ color: s.color, fontSize: 12, ...FONT.semibold }}>{s.label}</Text>
    </View>
  );
}

function Row({ label, value, C }: { label: string; value: string; C: ColorPalette }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
      <Text style={{ color: C.textSecondary, fontSize: 14 }}>{label}</Text>
      <Text style={{ color: C.text, fontSize: 14, ...FONT.medium, flexShrink: 1, textAlign: 'right', marginLeft: SPACING.sm }}>
        {value}
      </Text>
    </View>
  );
}

/** A footer link with its own 44pt target. */
function AboutLink({ label, onPress, color }: { label: string; onPress: () => void; color: string }) {
  return (
    <Pressable onPress={onPress} style={aboutLinkStyles.target} accessibilityRole="link" accessibilityLabel={label}>
      <Text style={[aboutLinkStyles.text, { color }]}>{label}</Text>
    </Pressable>
  );
}

const aboutLinkStyles = StyleSheet.create({
  target: { minHeight: 44, paddingHorizontal: SPACING.sm, justifyContent: 'center' },
  text: { fontSize: 12, ...FONT.regular, textDecorationLine: 'underline' },
});

function NavRow({ icon, label, onPress, C }: { icon: string; label: string; onPress: () => void; C: ColorPalette }) {
  return (
    <Pressable
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: C.surface,
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: C.border,
          paddingHorizontal: SPACING.md,
          paddingVertical: 15,
        },
        pressed && { opacity: 0.75 },
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
        <Icon name={icon as never} size={20} color={C.textSecondary} />
        <Text style={{ fontSize: 15, color: C.text, ...FONT.medium }}>{label}</Text>
      </View>
      <Icon name="chevron-forward" size={16} color={C.textMuted} />
    </Pressable>
  );
}

// ─── Badges ───────────────────────────────────────────────────────────────────

function equippedBadges(badges: MemberBadge[]): EquippedBadge[] {
  const now = new Date();
  return badges
    .filter((b) => b.isEquipped && !(b.expiresAt && new Date(b.expiresAt) < now))
    .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category))
    .map((b) => ({ memberBadgeId: b.id, key: memberBadgeKey(b), awardedAt: b.awardedAt, ...memberBadgeView(b) }));
}

const EQUIPPED_MEDAL_SIZE = 44;

function EquippedSlots({ equipped, hasBadges, onPress }: { equipped: EquippedBadge[]; hasBadges: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  const C = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${equipped.length > 0 ? `Equipped: ${equipped.map((b) => b.name).join(', ')}. ` : ''}See all badges`}
      style={({ pressed }) => pressed && { opacity: 0.85 }}
    >
      <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
        {CATEGORY_ORDER.map((category) => {
          const badge = equipped.find((b) => b.category === category);
          return (
            <View key={category} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              {badge ? (
                <BadgeMedal category={category} tier={badge.tier} color={badge.color} icon={badge.icon} size={EQUIPPED_MEDAL_SIZE} rarity={badge.rarity} alignWithRare />
              ) : (
                <View
                  style={{
                    width: EQUIPPED_MEDAL_SIZE,
                    height: EQUIPPED_MEDAL_SIZE,
                    borderRadius: EQUIPPED_MEDAL_SIZE / 2,
                    borderWidth: 2,
                    borderStyle: 'dashed',
                    borderColor: C.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                    ...rareMedalRoom(EQUIPPED_MEDAL_SIZE),
                  }}
                >
                  <Icon name="add" size={20} color={C.textMuted} />
                </View>
              )}
              <Text style={{ color: badge ? C.text : C.textMuted, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>
                {badge?.name ?? CATEGORY_LABEL[category]}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: SPACING.md }}>
        <Text style={{ color: theme.accentText, fontSize: 14, ...FONT.medium }}>
          {hasBadges ? 'See all badges' : 'See badges you can earn'}
        </Text>
        <Icon name="chevron-forward" size={16} color={theme.accentText} />
      </View>
    </Pressable>
  );
}

// ─── Form sub-components ──────────────────────────────────────────────────────

function NumericInput({ label, unit, value, onChange, C }: {
  label: string; unit?: string; value: string; onChange: (v: string) => void; C: ColorPalette;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: C.textSecondary, fontSize: 14, ...FONT.medium, marginBottom: 2 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.xs }}>
        <TextInput
          style={{
            color: C.text, fontSize: 16, ...FONT.medium, textAlign: 'right',
            minWidth: 60, paddingVertical: 4, paddingHorizontal: SPACING.sm,
            backgroundColor: C.background, borderRadius: RADIUS.control,
            borderWidth: 1, borderColor: C.border,
          }}
          value={value}
          onChangeText={onChange}
          keyboardType="numeric"
          placeholder="—"
          placeholderTextColor={C.textMuted}
        />
        {unit && <Text style={{ color: C.textMuted, fontSize: 13, minWidth: 24 }}>{unit}</Text>}
      </View>
    </View>
  );
}

function ChipPicker<T extends string>({ options, labels, value, onChange, C, primary }: {
  options: readonly T[]; labels: Record<string, string>; value: T | null; onChange: (v: T) => void;
  C: ColorPalette; primary: string;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: SPACING.xs }}>
      <View style={{ flexDirection: 'row', gap: SPACING.xs, paddingRight: SPACING.md }}>
        {options.map((opt) => (
          <Pressable
            key={opt}
            style={{
              paddingHorizontal: SPACING.md, paddingVertical: 8, borderRadius: RADIUS.pill,
              backgroundColor: value === opt ? primary : C.background,
              borderWidth: 1, borderColor: value === opt ? primary : C.border,
            }}
            onPress={() => onChange(opt)}
          >
            <Text style={{ color: value === opt ? onAccent(primary) : C.textSecondary, fontSize: 13, ...FONT.semibold }}>
              {labels[opt]}
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

/** Chips where any number can be on; they wrap instead of scrolling so every option is visible. */
function MultiChipPicker<T extends string>({ options, labels, value, onChange, C, primary }: {
  options: readonly T[]; labels: Record<T, string>; value: readonly T[]; onChange: (v: T[]) => void;
  C: ColorPalette; primary: string;
}) {
  const toggle = (opt: T) => onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs, marginTop: SPACING.xs }}>
      {options.map((opt) => {
        const on = value.includes(opt);
        return (
          <Pressable
            key={opt}
            style={{
              paddingHorizontal: SPACING.md, paddingVertical: 8, borderRadius: RADIUS.pill,
              backgroundColor: on ? primary : C.background,
              borderWidth: 1, borderColor: on ? primary : C.border,
            }}
            onPress={() => toggle(opt)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={labels[opt]}
            testID={`profile-allergen-${opt}`}
          >
            <Text style={{ color: on ? onAccent(primary) : C.textSecondary, fontSize: 13, ...FONT.semibold }}>
              {labels[opt]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function DaysPicker({ value, onChange, C, primary }: {
  value: number | null; onChange: (v: number) => void; C: ColorPalette; primary: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: SPACING.xs, marginTop: SPACING.xs }}>
      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
        <Pressable
          key={d}
          style={{
            paddingHorizontal: SPACING.sm, paddingVertical: 8, borderRadius: RADIUS.pill,
            minWidth: 36, alignItems: 'center',
            backgroundColor: value === d ? primary : C.background,
            borderWidth: 1, borderColor: value === d ? primary : C.border,
          }}
          onPress={() => onChange(d)}
        >
          <Text style={{ color: value === d ? onAccent(primary) : C.textSecondary, fontSize: 13, ...FONT.semibold }}>{d}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function weightLabel(kg: number | string, imperial: boolean): string {
  const n = toNumber(kg);
  if (n === null) return '—';
  return imperial ? `${formatWeight(n, 'lb')} lb` : `${formatWeight(n, 'kg')} kg`;
}

function formatHeight(cm: number | string, imperial: boolean): string {
  const n = toNumber(cm);
  if (n === null) return '—';
  if (!imperial) return `${n} cm`;
  const { feet, inches } = cmToFeetInches(n);
  return `${feet}′ ${inches}″`;
}

// ─── Edit modal ───────────────────────────────────────────────────────────────

// Weight and height are held in the member's own units (lb, ft + in when imperial) and converted on save.
interface ProfileForm {
  age: string; weight: string; targetWeight: string; heightCm: string; heightFt: string; heightIn: string;
  daysPerWeek: number | null; fitnessGoal: FitnessGoal | null;
  activityLevel: ActivityLevel | null; experienceLevel: ExperienceLevel | null;
  preferredStyle: PreferredStyle | null; dietType: DietType | null; injuries: string;
  allergies: Allergen[]; allergyNote: string;
}

function weightForForm(kg: number | string | null | undefined, imperial: boolean): string {
  const n = toNumber(kg);
  if (n === null) return '';
  return formatWeight(n, imperial ? 'lb' : 'kg');
}

function profileToForm(p: MemberProfile | null, imperial: boolean): ProfileForm {
  const cm = toNumber(p?.heightCm);
  const ftIn = cm !== null ? cmToFeetInches(cm) : null;
  return {
    age: p?.age != null ? String(p.age) : '',
    weight: weightForForm(p?.weightKg, imperial),
    targetWeight: weightForForm(p?.targetWeightKg, imperial),
    heightCm: cm !== null ? String(cm) : '',
    heightFt: ftIn ? String(ftIn.feet) : '',
    heightIn: ftIn ? String(ftIn.inches) : '',
    daysPerWeek: p?.daysPerWeek ?? null,
    fitnessGoal: (p?.fitnessGoal as FitnessGoal) ?? null,
    activityLevel: (p?.activityLevel as ActivityLevel) ?? null,
    experienceLevel: (p?.experienceLevel as ExperienceLevel) ?? null,
    preferredStyle: (p?.preferredStyle as PreferredStyle) ?? null,
    dietType: (p?.dietType as DietType) ?? null,
    injuries: p?.injuries ?? '',
    allergies: (p?.allergies ?? []).filter((a): a is Allergen => a in ALLERGEN_LABELS),
    allergyNote: p?.allergyNote ?? '',
  };
}

function EditProfileModal({ visible, initialForm, imperial, onClose }: {
  visible: boolean; initialForm: ProfileForm; imperial: boolean; onClose: () => void;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const [form, setForm] = useState<ProfileForm>(initialForm);
  const [error, setError] = useState<string | null>(null);
  const updateProfile = useUpdateMyProfile();
  const saving = updateProfile.isPending;

  useEffect(() => {
    if (visible) { setForm(initialForm); setError(null); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function set<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // Only send body metrics the member changed, so opening Edit and saving doesn't drift
  // the stored kg/cm through a lb or ft/in round trip.
  const changed = (...keys: (keyof ProfileForm)[]) => keys.some((k) => form[k] !== initialForm[k]);
  const toKg = (v: string) => parseWeight(v, imperial ? 'lb' : 'kg');

  function handleSave() {
    setError(null);
    const heightChanged = imperial ? changed('heightFt', 'heightIn') : changed('heightCm');
    const heightValue = imperial
      ? form.heightFt !== '' ? feetInchesToCm(parseInt(form.heightFt, 10), parseInt(form.heightIn || '0', 10)) : null
      : form.heightCm !== '' ? parseInt(form.heightCm, 10) : null;
    const data: Partial<Omit<MemberProfile, 'id' | 'memberId'>> = {
      ...(form.age !== '' && { age: parseInt(form.age, 10) }),
      ...(form.weight !== '' && changed('weight') && { weightKg: toKg(form.weight) }),
      ...(form.targetWeight !== '' && changed('targetWeight') && { targetWeightKg: toKg(form.targetWeight) }),
      ...(heightValue !== null && heightChanged && { heightCm: heightValue }),
      ...(form.daysPerWeek != null && { daysPerWeek: form.daysPerWeek }),
      ...(form.fitnessGoal != null && { fitnessGoal: form.fitnessGoal }),
      ...(form.activityLevel != null && { activityLevel: form.activityLevel }),
      ...(form.experienceLevel != null && { experienceLevel: form.experienceLevel }),
      ...(form.preferredStyle != null && { preferredStyle: form.preferredStyle }),
      ...(form.dietType != null && { dietType: form.dietType }),
      ...(form.injuries !== '' && { injuries: form.injuries }),
      ...(changed('allergies') && { allergies: form.allergies }),
      ...(changed('allergyNote') && { allergyNote: form.allergyNote.trim() || null }),
    };
    updateProfile.mutate(data, {
      onSuccess: () => onClose(),
      onError: () => setError('Failed to save. Please try again.'),
    });
  }

  const s = useMemo(() => StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: SPACING.md,
      paddingTop: Platform.OS === 'ios' ? SPACING.lg : SPACING.md,
      paddingBottom: SPACING.md,
      borderBottomWidth: 1, borderBottomColor: C.border,
    },
    headerBtn: { minWidth: 60, paddingVertical: 4 },
    title: { color: C.text, fontSize: 17, ...FONT.semibold },
    cancel: { color: C.textSecondary, fontSize: 16 },
    divider: { height: 1, backgroundColor: C.border, marginVertical: 2 },
    formCard: {
      backgroundColor: C.surface, borderRadius: RADIUS.xl,
      borderWidth: 1, borderColor: C.border, padding: SPACING.md, gap: SPACING.sm,
    },
    formSection: {
      color: C.textSecondary, fontSize: 12, ...FONT.semibold,
      marginTop: SPACING.lg, marginBottom: SPACING.xs, paddingHorizontal: 2,
    },
    formLabel: { color: C.textSecondary, fontSize: 14, ...FONT.medium, marginBottom: 2 },
    textArea: {
      color: C.text, fontSize: 14, ...FONT.regular,
      backgroundColor: C.background, borderRadius: RADIUS.control,
      borderWidth: 1, borderColor: C.border,
      padding: SPACING.sm, minHeight: 72, textAlignVertical: 'top', marginTop: SPACING.xs,
    },
    hint: { color: C.textMuted, fontSize: 12, ...FONT.regular, marginTop: SPACING.xs },
    errorBanner: { backgroundColor: C.errorBg, borderRadius: RADIUS.xl, padding: SPACING.md, marginTop: SPACING.md },
    errorText: { color: C.error, fontSize: 14 },
  }), [C]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.header}>
          <Pressable onPress={onClose} style={s.headerBtn}>
            <Text style={s.cancel}>Cancel</Text>
          </Pressable>
          <Text style={s.title}>Edit profile</Text>
          <Pressable onPress={saving ? undefined : handleSave} style={[s.headerBtn, saving && { opacity: 0.5 }]}>
            <Text style={{ color: theme.accentText, fontSize: 16, ...FONT.semibold, textAlign: 'right' }}>
              {saving ? 'Saving…' : 'Save'}
            </Text>
          </Pressable>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.xs }} keyboardShouldPersistTaps="handled">
          {error && <View style={s.errorBanner}><Text style={s.errorText}>{error}</Text></View>}

          <Text style={s.formSection}>Body metrics</Text>
          <View style={s.formCard}>
            <NumericInput label="Age" unit="yrs" value={form.age} onChange={(v) => set('age', v)} C={C} />
            <View style={s.divider} />
            <NumericInput label="Weight" unit={imperial ? 'lb' : 'kg'} value={form.weight} onChange={(v) => set('weight', v)} C={C} />
            <View style={s.divider} />
            <NumericInput label="Target weight" unit={imperial ? 'lb' : 'kg'} value={form.targetWeight} onChange={(v) => set('targetWeight', v)} C={C} />
            <View style={s.divider} />
            {imperial ? (
              <>
                <NumericInput label="Height, feet" unit="ft" value={form.heightFt} onChange={(v) => set('heightFt', v)} C={C} />
                <View style={s.divider} />
                <NumericInput label="Height, inches" unit="in" value={form.heightIn} onChange={(v) => set('heightIn', v)} C={C} />
              </>
            ) : (
              <NumericInput label="Height" unit="cm" value={form.heightCm} onChange={(v) => set('heightCm', v)} C={C} />
            )}
          </View>

          <Text style={s.formSection}>Training</Text>
          <View style={s.formCard}>
            <Text style={s.formLabel}>Fitness goal</Text>
            <ChipPicker options={Object.values(FitnessGoal)} labels={GOAL_LABELS} value={form.fitnessGoal} onChange={(v) => set('fitnessGoal', v)} C={C} primary={theme.primary} />
            <View style={s.divider} />
            <Text style={s.formLabel}>Activity level</Text>
            <ChipPicker options={Object.values(ActivityLevel)} labels={ACTIVITY_LABELS} value={form.activityLevel} onChange={(v) => set('activityLevel', v)} C={C} primary={theme.primary} />
            <View style={s.divider} />
            <Text style={s.formLabel}>Experience level</Text>
            <ChipPicker options={Object.values(ExperienceLevel)} labels={EXPERIENCE_LABELS} value={form.experienceLevel} onChange={(v) => set('experienceLevel', v)} C={C} primary={theme.primary} />
            <View style={s.divider} />
            <Text style={s.formLabel}>Preferred style</Text>
            <ChipPicker options={Object.values(PreferredStyle)} labels={STYLE_LABELS} value={form.preferredStyle} onChange={(v) => set('preferredStyle', v)} C={C} primary={theme.primary} />
            <View style={s.divider} />
            <Text style={s.formLabel}>Days per Week</Text>
            <DaysPicker value={form.daysPerWeek} onChange={(v) => set('daysPerWeek', v)} C={C} primary={theme.primary} />
          </View>

          <Text style={s.formSection}>Nutrition</Text>
          <View style={s.formCard}>
            <Text style={s.formLabel}>Diet type</Text>
            <ChipPicker options={Object.values(DietType)} labels={DIET_LABELS} value={form.dietType} onChange={(v) => set('dietType', v)} C={C} primary={theme.primary} />
          </View>

          <Text style={s.formSection}>Food allergies</Text>
          <View style={s.formCard}>
            <Text style={s.formLabel}>I&apos;m allergic to</Text>
            <MultiChipPicker
              options={Object.values(Allergen)}
              labels={ALLERGEN_LABELS}
              value={form.allergies}
              onChange={(v) => set('allergies', v)}
              C={C}
              primary={theme.primary}
            />
            <View style={s.divider} />
            <Text style={s.formLabel}>Anything else</Text>
            <TextInput
              style={s.textArea}
              value={form.allergyNote}
              onChangeText={(v) => set('allergyNote', v)}
              placeholder="e.g. kiwi, mango"
              placeholderTextColor={C.textMuted}
              maxLength={ALLERGY_NOTE_MAX_LENGTH}
              multiline
              numberOfLines={2}
              accessibilityLabel="Other food allergies"
              testID="profile-allergy-note"
            />
            <Text style={s.hint}>
              Meal plans and your AI coach leave these foods out. Always check ingredients yourself.
            </Text>
          </View>

          <Text style={s.formSection}>Health notes</Text>
          <View style={s.formCard}>
            <Text style={s.formLabel}>Injuries / Limitations</Text>
            <TextInput
              style={s.textArea}
              value={form.injuries}
              onChangeText={(v) => set('injuries', v)}
              placeholder="Any injuries or physical limitations…"
              placeholderTextColor={C.textMuted}
              multiline
              numberOfLines={3}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const router = useRouter();
  // Tab screens hide the header, so keep content clear of the notch / status bar.
  const insets = useSafeAreaInsets();
  const { user, gymInfo, signOut, isStaff } = useAuth();
  const { theme, toggleColorScheme } = useTheme();
  const C = theme.colors;

  const memberQ = useMyMember();
  const profileQ = useMyProfile();
  const badgesQ = useMyBadges();
  const [signingOut, setSigningOut] = useState(false);
  const [editVisible, setEditVisible] = useState(false);

  const member: GymMember | null = memberQ.data ?? null;
  const profile: MemberProfile | null = profileQ.data ?? null;
  const imperial = profile?.unitSystem === UnitSystem.IMPERIAL;
  const badges: MemberBadge[] = badgesQ.data ?? [];
  const equipped = useMemo(() => equippedBadges(badgesQ.data ?? []), [badgesQ.data]);
  const loading = memberQ.isLoading || profileQ.isLoading || badgesQ.isLoading;

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
  }

  const s = useMemo(() => StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    content: { paddingBottom: SPACING.xxl, paddingHorizontal: SPACING.md, gap: SPACING.md },
    centered: { flex: 1, backgroundColor: C.background, alignItems: 'center', justifyContent: 'center' },
    avatarWrap: { alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.lg },
    avatar: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.xs },
    // Its own line height: Text's default 24 pt clips 28 pt type at the top.
    avatarInitials: { color: theme.onPrimary, fontSize: 28, ...FONT.bold },
    fullNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    fullName: { color: C.text, fontSize: 22, ...FONT.bold },
    email: { color: C.textSecondary, fontSize: 14 },
    card: {
      backgroundColor: C.surface, borderRadius: RADIUS.xl,
      borderWidth: 1, borderColor: C.border, padding: SPACING.md, gap: SPACING.sm,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sectionTitle: { color: C.text, fontSize: 16, ...FONT.semibold },
    emptyText: { color: C.textMuted, fontSize: 14, textAlign: 'center', paddingVertical: SPACING.sm },
    qrHint: { color: C.textMuted, fontSize: 13 },
    qrWrap: { alignItems: 'center', padding: SPACING.md, backgroundColor: '#ffffff', borderRadius: RADIUS.md },
    qrToken: { color: C.textMuted, fontSize: 12, textAlign: 'center', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
    appearanceRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      backgroundColor: C.surface, borderRadius: RADIUS.xl,
      borderWidth: 1, borderColor: C.border,
      paddingHorizontal: SPACING.md, paddingVertical: 14,
    },
    appearanceLeft: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    appearanceLabel: { fontSize: 15, color: C.text, ...FONT.medium },
    appearanceValue: { fontSize: 13, color: C.textSecondary, marginTop: 1 },
    signOutBtn: {
      backgroundColor: C.error, borderRadius: RADIUS.button,
      borderWidth: 1, borderColor: C.error,
      paddingVertical: SPACING.md, alignItems: 'center', marginTop: SPACING.sm,
    },
    signOutText: { color: onAccent(C.error), fontSize: 16, ...FONT.semibold },
    switchViewBtn: {
      borderRadius: RADIUS.button, borderWidth: 1, borderColor: C.border,
      paddingVertical: SPACING.md, alignItems: 'center', marginTop: SPACING.sm,
    },
    switchViewText: { color: C.text, fontSize: 16, ...FONT.semibold },
    gymCard: {
      flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
      backgroundColor: C.surface, borderRadius: RADIUS.xl,
      borderWidth: 1, borderColor: C.border,
      padding: SPACING.md,
    },
    gymLogo: { width: 40, height: 40, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    gymInitial: { fontSize: 18, ...FONT.bold },
    gymName: { flex: 1, fontSize: 16, color: C.text, ...FONT.semibold },
    about: { alignItems: 'center', gap: SPACING.xs, marginTop: SPACING.lg },
    aboutText: { fontSize: 12, color: C.textMuted, ...FONT.regular, textAlign: 'center' },
    aboutLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  }), [C, theme.onPrimary]);

  if (loading) {
    return <View style={s.centered}><ActivityIndicator color={theme.accentText} /></View>;
  }

  if (!member) {
    return (
      <View style={s.centered}>
        <Text style={{ color: C.textSecondary, fontSize: 16 }}>Could not load profile</Text>
      </View>
    );
  }

  const expiryDate = new Date(member.expiryDate).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  const hasProfileData = profile && (profile.age != null || profile.weightKg != null || profile.fitnessGoal != null);

  return (
    <>
      <ScrollView style={s.root} contentContainerStyle={[s.content, { paddingTop: insets.top + SPACING.md }]}>
        {/* Gym */}
        {gymInfo?.gymName ? (
          <View style={s.gymCard}>
            {theme.logoUrl ? (
              <Image source={{ uri: theme.logoUrl }} style={s.gymLogo} resizeMode="contain" />
            ) : (
              <View style={[s.gymLogo, { backgroundColor: theme.primary }]}>
                <Text style={[s.gymInitial, { color: theme.onPrimary }]}>{gymInfo.gymName[0].toUpperCase()}</Text>
              </View>
            )}
            <Text style={s.gymName} numberOfLines={1}>{gymInfo.gymName}</Text>
          </View>
        ) : null}

        {/* Avatar */}
        <View style={s.avatarWrap}>
          <View style={[s.avatar, { backgroundColor: theme.primary }]}>
            <Text style={s.avatarInitials}>{getInitials(member.user.fullName)}</Text>
          </View>
          <View style={s.fullNameRow}>
            <Text style={s.fullName}>{member.user.fullName}</Text>
            <BadgeStack badges={equipped} size={22} onPress={() => router.push('/(member)/badges')} />
          </View>
          <Text style={s.email}>{member.user.email}</Text>
          <StatusBadge status={member.status} />
        </View>

        {/* Membership */}
        <Pressable
          onPress={() => router.push('/(member)/membership')}
          style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}
          // Spelled out, so VoiceOver doesn't read the chevron's glyph.
          accessibilityRole="button"
          accessibilityLabel={`Membership, number ${member.membershipNumber}, plan ${member.plan?.name ?? 'none'}, expires ${expiryDate}`}
        >
          <View style={s.cardHeader}>
            <Text style={s.sectionTitle}>Membership</Text>
            <Icon name="chevron-forward" size={20} color={C.textMuted} />
          </View>
          <Row label="Membership #" value={member.membershipNumber} C={C} />
          <Row label="Plan" value={member.plan?.name ?? '—'} C={C} />
          <Row label="Expires" value={expiryDate} C={C} />
        </Pressable>

        {/* Fitness Profile */}
        <View style={s.card}>
          <View style={s.cardHeader}>
            <Text style={s.sectionTitle}>Fitness profile</Text>
            <Pressable onPress={() => setEditVisible(true)} style={{ paddingVertical: 4, paddingHorizontal: SPACING.sm }}>
              <Text style={{ color: theme.accentText, fontSize: 14, ...FONT.medium }}>Edit</Text>
            </Pressable>
          </View>
          {hasProfileData ? (
            <>
              {profile!.fitnessGoal && <Row label="Goal" value={fmtEnum(profile!.fitnessGoal, GOAL_LABELS)} C={C} />}
              {profile!.activityLevel && <Row label="Activity" value={fmtEnum(profile!.activityLevel, ACTIVITY_LABELS)} C={C} />}
              {profile!.experienceLevel && <Row label="Experience" value={fmtEnum(profile!.experienceLevel, EXPERIENCE_LABELS)} C={C} />}
              {profile!.preferredStyle && <Row label="Style" value={fmtEnum(profile!.preferredStyle, STYLE_LABELS)} C={C} />}
              {profile!.dietType && profile!.dietType !== DietType.NONE && <Row label="Diet" value={fmtEnum(profile!.dietType, DIET_LABELS)} C={C} />}
              {profile!.daysPerWeek != null && <Row label="Days / week" value={`${profile!.daysPerWeek} day${profile!.daysPerWeek !== 1 ? 's' : ''}`} C={C} />}
              {profile!.age != null && <Row label="Age" value={`${profile!.age} yrs`} C={C} />}
              {profile!.weightKg != null && <Row label="Weight" value={weightLabel(profile!.weightKg, imperial)} C={C} />}
              {profile!.targetWeightKg != null && <Row label="Target" value={weightLabel(profile!.targetWeightKg, imperial)} C={C} />}
              {profile!.heightCm != null && <Row label="Height" value={formatHeight(profile!.heightCm, imperial)} C={C} />}
              {profile!.injuries && <Row label="Injuries" value={profile!.injuries} C={C} />}
              {allergySummary(profile!) && <Row label="Allergies" value={allergySummary(profile!)!} C={C} />}
            </>
          ) : (
            <Text style={s.emptyText}>Tap Edit to complete your fitness profile</Text>
          )}
        </View>

        {/* Badges */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>Badges</Text>
          <EquippedSlots equipped={equipped} hasBadges={badges.length > 0} onPress={() => router.push('/(member)/badges')} />
        </View>

        {/* QR Code */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>Check-in QR</Text>
          <Text style={s.qrHint}>Show this at the gym to check in</Text>
          <View style={s.qrWrap}>
            <QRCode value={member.qrCodeToken} size={200} backgroundColor="#ffffff" color="#000000" />
          </View>
          <Text style={s.qrToken}>{member.qrCodeToken.slice(0, 8).toUpperCase()}…</Text>
        </View>

        {/* Nav rows */}
        <NavRow icon="sparkles" label="AI coach" onPress={() => router.push('/(member)/ai')} C={C} />
        <NavRow icon="ban-outline" label="Blocked people" onPress={() => router.push('/(member)/blocked-users')} C={C} />

        {/* Appearance toggle */}
        <Pressable
          style={s.appearanceRow}
          onPress={toggleColorScheme}
          accessibilityRole="button"
          accessibilityLabel={`Appearance, ${theme.colorScheme === 'dark' ? 'Dark mode' : 'Light mode'}`}
          accessibilityHint="Switches between dark and light mode"
        >
          <View style={s.appearanceLeft}>
            <Icon
              name={theme.colorScheme === 'dark' ? 'moon-outline' : 'sunny-outline'}
              size={20}
              color={C.textSecondary}
            />
            <View>
              <Text style={s.appearanceLabel}>Appearance</Text>
              <Text style={s.appearanceValue}>
                {theme.colorScheme === 'dark' ? 'Dark mode' : 'Light mode'}
              </Text>
            </View>
          </View>
          <Switch
            value={theme.colorScheme === 'light'}
            onValueChange={toggleColorScheme}
            trackColor={{ false: C.border, true: theme.primary }}
            thumbColor="#fff"
          />
        </Pressable>

        {isStaff && (
          <Pressable
            style={({ pressed }) => [s.switchViewBtn, pressed && { opacity: 0.85 }]}
            onPress={async () => {
              await setPreferredView('staff');
              router.replace('/(staff)/(tabs)/dashboard');
            }}
            accessibilityRole="button"
          >
            <Text style={s.switchViewText}>Switch to staff view</Text>
          </Pressable>
        )}

        {/* Sign out */}
        <Pressable
          style={[s.signOutBtn, signingOut && { opacity: 0.6 }]}
          onPress={signingOut ? undefined : handleSignOut}
        >
          <Text style={s.signOutText}>{signingOut ? 'Signing out…' : 'Sign out'}</Text>
        </Pressable>

        <NavRow icon="trash-outline" label="Delete account" onPress={() => router.push('/(member)/delete-account')} C={C} />

        {/* About */}
        <View style={s.about}>
          <PoweredByFitOps />
          <Text style={s.aboutText}>Version {APP_VERSION}</Text>
          <View style={s.aboutLinks}>
            <AboutLink label="Terms" onPress={() => Linking.openURL(TERMS_URL)} color={C.textMuted} />
            <AboutLink label="Privacy" onPress={() => Linking.openURL(PRIVACY_URL)} color={C.textMuted} />
            <AboutLink label="Credits" onPress={() => router.push('/(member)/credits')} color={C.textMuted} />
            <AboutLink label="VerSolutions" onPress={() => Linking.openURL(VERSOLUTIONS_URL)} color={C.textMuted} />
          </View>
        </View>
      </ScrollView>
      <StatusBarFill />

      {user && (
        <EditProfileModal
          visible={editVisible}
          initialForm={profileToForm(profile, imperial)}
          imperial={imperial}
          onClose={() => setEditVisible(false)}
        />
      )}
    </>
  );
}

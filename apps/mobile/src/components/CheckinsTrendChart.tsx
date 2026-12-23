import React, { useState } from 'react';
import { View, StyleSheet, ActivityIndicator, TouchableOpacity, Dimensions } from 'react-native';
import { Text } from './Text';
import { BarChart } from 'react-native-chart-kit';
import { useCheckinsTrend } from '../hooks/reports';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../constants/theme';

const CARD_HORIZONTAL_PADDING = SPACING.md * 2;
const CHART_WIDTH = Dimensions.get('window').width - SPACING.lg * 2 - CARD_HORIZONTAL_PADDING;

type RangeOption = 7 | 30;

// The Y axis has this many steps, each a whole number of check-ins, and reaches at least 0 to 5.
const Y_SEGMENTS = 5;

/** The top of the Y axis: a multiple of Y_SEGMENTS, so every tick is a whole number and no label repeats. */
function axisMax(counts: number[]): number {
  const step = Math.max(1, Math.ceil(Math.max(0, ...counts) / Y_SEGMENTS));
  return step * Y_SEGMENTS;
}

function formatDayLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function CheckinsTrendChart() {
  const [range, setRange] = useState<RangeOption>(7);
  const trendQ = useCheckinsTrend(range);
  const data = trendQ.data ?? [];

  // 30-day chart is too dense to label every day — show every 5th label.
  const labels = data.map((point, idx) =>
    range === 30 && idx % 5 !== 0 ? '' : formatDayLabel(point.date),
  );
  const counts = data.map((point) => point.count);
  const hasCheckins = counts.some((count) => count > 0);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>CHECK-INS TREND</Text>
        <View style={styles.toggleRow}>
          {([7, 30] as const).map((option) => (
            <TouchableOpacity
              key={option}
              style={[styles.toggleBtn, range === option && { backgroundColor: COLORS.primary }]}
              onPress={() => setRange(option)}
              activeOpacity={0.7}
            >
              <Text style={[styles.toggleText, range === option && styles.toggleTextActive]}>
                {option}d
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {trendQ.isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : trendQ.isError ? (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>Couldn&apos;t load check-ins</Text>
          <TouchableOpacity
            onPress={() => trendQ.refetch()}
            style={styles.retry}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : !hasCheckins ? (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>No check-ins in the last {range} days</Text>
        </View>
      ) : (
        <BarChart
          data={{ labels, datasets: [{ data: counts }] }}
          width={CHART_WIDTH}
          height={180}
          fromZero
          fromNumber={axisMax(counts)}
          segments={Y_SEGMENTS}
          withInnerLines={false}
          showValuesOnTopOfBars={false}
          yAxisLabel=""
          yAxisSuffix=""
          chartConfig={{
            backgroundGradientFrom: COLORS.surface,
            backgroundGradientTo: COLORS.surface,
            decimalPlaces: 0,
            color: () => COLORS.primary,
            labelColor: () => COLORS.textSecondary,
            barPercentage: range === 30 ? 0.5 : 0.6,
            propsForBackgroundLines: { stroke: COLORS.border },
          }}
          style={styles.chart}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  // Wraps, so at the large text sizes the second item drops under the first instead of breaking words.
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: 11,
    color: COLORS.textMuted,
    ...FONT.semibold,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    padding: 2,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  toggleText: { fontSize: 11, color: COLORS.textMuted, ...FONT.medium },
  toggleTextActive: { color: COLORS.onPrimary },
  centered: { height: 180, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 13, color: COLORS.textMuted },
  retry: { minHeight: 44, paddingHorizontal: SPACING.md, justifyContent: 'center' },
  retryText: { fontSize: 13, color: COLORS.primary, ...FONT.semibold },
  chart: { marginLeft: -SPACING.md, borderRadius: RADIUS.md },
});

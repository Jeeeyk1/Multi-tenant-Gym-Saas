'use client';

import { useState, useTransition } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SegmentedControl } from '@gym-saas/ui';
import { getCheckinsTrend } from '@/lib/actions/reports';
import { cn } from '@/lib/utils';
import type { CheckinsTrendPoint } from '@/types/api';

type RangeOption = '7' | '30';

const RANGE_OPTIONS: { value: RangeOption; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
];
const RANGE_DAYS: Record<RangeOption, 7 | 30> = { '7': 7, '30': 30 };

function formatDayLabel(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function CheckinsTrendChart({
  initialData,
}: {
  initialData: CheckinsTrendPoint[];
}) {
  const [range, setRange] = useState<RangeOption>('7');
  const [data, setData] = useState(initialData);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleRangeChange = (next: RangeOption) => {
    if (next === range) return;
    const previous = range;
    setRange(next);
    setError(null);
    startTransition(async () => {
      const result = await getCheckinsTrend(RANGE_DAYS[next]);
      if ('error' in result) {
        setRange(previous);
        setError(result.error);
        return;
      }
      setData(result.points);
    });
  };

  const chartData = data.map((point) => ({ ...point, label: formatDayLabel(point.date) }));
  const caption = `Check-ins per day, last ${range} days`;

  return (
    <section aria-labelledby="trend-heading" className="bg-surface border border-border rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 id="trend-heading" className="text-body font-semibold text-foreground">
          Check-ins per day
        </h2>
        <SegmentedControl options={RANGE_OPTIONS} value={range} onChange={handleRangeChange} label="Chart range" />
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-destructive-text">
          {error}
        </p>
      )}

      {/* Screen readers get the numbers as a table; the drawn chart is hidden from them. */}
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Check-ins</th>
          </tr>
        </thead>
        <tbody>
          {chartData.map((point) => (
            <tr key={point.date}>
              <td>{point.label}</td>
              <td>{point.count}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div aria-hidden="true" className={cn('h-56 transition-opacity', isPending && 'opacity-50')}>
        <ResponsiveContainer width="100%" height="100%">
          {/* No accessibility layer: it makes the SVG a Tab stop with no name, and the table above carries the data. */}
          <BarChart data={chartData} accessibilityLayer={false}>
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: 'hsl(var(--muted))' }}
              axisLine={false}
              tickLine={false}
              interval={range === '30' ? 4 : 0}
            />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted))' }} axisLine={false} tickLine={false} width={28} />
            <Tooltip
              cursor={{ fill: 'hsl(var(--hover))' }}
              contentStyle={{
                fontSize: 12,
                background: 'hsl(var(--surface))',
                border: '1px solid hsl(var(--border))',
                borderRadius: 12,
                boxShadow: 'var(--shadow-1)',
                color: 'hsl(var(--text))',
              }}
              formatter={(value) => [value, 'Check-ins']}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="hsl(var(--chart-primary))">
              {chartData.map((_, i) => (
                <Cell
                  key={i}
                  fill={i === chartData.length - 1 ? 'hsl(var(--chart-highlight))' : 'hsl(var(--chart-primary))'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

'use client';

import { useState } from 'react';
import { Switch } from '@gym-saas/ui';
import { updateGymSchedules } from '@/lib/actions/settings';
import { useToast } from '@/components/ui/toast-provider';
import type { GymSchedule } from '@/types/api';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Shown for an open day that has no times yet. */
const DEFAULT_OPEN_TIME = '06:00';
const DEFAULT_CLOSE_TIME = '22:00';

function defaultSchedules(): GymSchedule[] {
  return DAY_NAMES.map((_, i) => ({
    dayOfWeek: i,
    openTime: DEFAULT_OPEN_TIME,
    closeTime: DEFAULT_CLOSE_TIME,
    isClosed: i === 0, // Sunday closed by default
  }));
}

function mergeWithDefaults(incoming: GymSchedule[]): GymSchedule[] {
  return defaultSchedules().map((def) => {
    const found = incoming.find((s) => s.dayOfWeek === def.dayOfWeek);
    return found ?? def;
  });
}

/**
 * The API's rule (one span within the day, so closing is after opening), checked per day before saving. "HH:MM"
 * times compare correctly as strings.
 */
function scheduleError(rows: GymSchedule[]): string | null {
  for (const row of rows) {
    if (row.isClosed) continue;
    const day = DAY_NAMES[row.dayOfWeek];
    const openTime = row.openTime ?? DEFAULT_OPEN_TIME;
    const closeTime = row.closeTime ?? DEFAULT_CLOSE_TIME;
    if (!openTime || !closeTime) return `${day}: enter an opening and a closing time.`;
    if (closeTime <= openTime) return `${day}: closing time must be after opening time.`;
  }
  return null;
}

interface Props {
  gymId: string;
  schedules: GymSchedule[];
}

export function SchedulesForm({ gymId, schedules: initial }: Props) {
  const [rows, setRows] = useState<GymSchedule[]>(() => mergeWithDefaults(initial));
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  const update = (dayOfWeek: number, patch: Partial<GymSchedule>) => {
    setRows((prev) =>
      prev.map((r) => (r.dayOfWeek === dayOfWeek ? { ...r, ...patch } : r)),
    );
  };

  const fail = (message: string) => {
    setError(message);
    toast.error(message);
  };

  const handleSave = async () => {
    setError(null);
    setSuccess(false);
    const invalid = scheduleError(rows);
    if (invalid) {
      fail(invalid);
      return;
    }
    setSaving(true);
    try {
      const result = await updateGymSchedules(gymId, rows);
      if (result.error) {
        fail(result.error);
        return;
      }
      toast.success('Schedules saved.');
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch {
      fail('Could not save opening hours. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-card border border-border rounded-xl p-6 space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Opening hours</h2>
        <p className="text-xs text-muted-foreground mt-1">Set your gym&apos;s operating hours for each day of the week.</p>
      </div>

      <div className="divide-y divide-border">
        {rows.map((row) => (
          <div key={row.dayOfWeek} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            {/* Day name */}
            <span className="w-24 text-sm font-medium text-foreground flex-shrink-0">
              {DAY_NAMES[row.dayOfWeek]}
            </span>

            <Switch
              checked={!row.isClosed}
              onChange={(open) => update(row.dayOfWeek, { isClosed: !open })}
              label={`Open on ${DAY_NAMES[row.dayOfWeek]}`}
              disabled={saving}
            />

            <span className={`text-xs font-medium w-10 flex-shrink-0 ${row.isClosed ? 'text-muted-foreground' : 'text-foreground'}`}>
              {row.isClosed ? 'Closed' : 'Open'}
            </span>

            {/* Time inputs: on their own line below 640 px */}
            {!row.isClosed && (
              <div className="flex basis-full items-center gap-2 sm:flex-1 sm:basis-auto">
                <input
                  type="time"
                  value={row.openTime ?? DEFAULT_OPEN_TIME}
                  onChange={(e) => update(row.dayOfWeek, { openTime: e.target.value })}
                  className="bg-surface border border-border rounded-md px-2 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring"
                />
                <span className="text-muted-foreground text-xs">to</span>
                <input
                  type="time"
                  value={row.closeTime ?? DEFAULT_CLOSE_TIME}
                  onChange={(e) => update(row.dayOfWeek, { closeTime: e.target.value })}
                  className="bg-surface border border-border rounded-md px-2 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring"
                />
              </div>
            )}

            {row.isClosed && <div className="flex-1" />}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-4 pt-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2.5 text-sm bg-primary text-primary-foreground font-semibold rounded-md hover:bg-primary-hover transition disabled:bg-disabled disabled:text-disabled-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          {saving ? 'Saving…' : 'Save hours'}
        </button>
        {success && <span className="text-sm text-success font-medium">✓ Saved</span>}
        {error && <span className="text-sm text-destructive">{error}</span>}
      </div>
    </section>
  );
}

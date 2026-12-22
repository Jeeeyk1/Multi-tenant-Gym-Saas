'use client';

import { useState } from 'react';
import { Button, Switch, cn } from '@gym-saas/ui';
import { updateGymSchedules } from '@/lib/actions/settings';
import { useToast } from '@/components/ui/toast-provider';
import type { GymSchedule } from '@/types/api';
import { SectionError, SettingsSection } from './settings-section';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Shown for an open day that has no times yet. */
const DEFAULT_OPEN_TIME = '06:00';
const DEFAULT_CLOSE_TIME = '22:00';

const TIME_INPUT =
  'h-control rounded-md border border-border bg-surface px-2 text-sm text-foreground ' +
  'focus:border-transparent focus:outline-none focus:ring-2 focus:ring-focus-ring ' +
  'disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-foreground ' +
  'aria-[invalid=true]:border-destructive';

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
 * The API's rule (one span within the day, so closing is after opening), checked for every open day before saving.
 * "HH:MM" times compare correctly as strings. Keyed by day of week.
 */
function scheduleErrors(rows: GymSchedule[]): Map<number, string> {
  const errors = new Map<number, string>();
  for (const row of rows) {
    if (row.isClosed) continue;
    const openTime = row.openTime ?? DEFAULT_OPEN_TIME;
    const closeTime = row.closeTime ?? DEFAULT_CLOSE_TIME;
    if (!openTime || !closeTime) errors.set(row.dayOfWeek, 'Enter an opening and a closing time.');
    else if (closeTime <= openTime) errors.set(row.dayOfWeek, 'Closing time must be after opening time.');
  }
  return errors;
}

/** "Check the hours for Monday and Wednesday." */
function summary(errors: Map<number, string>): string {
  const days = [...errors.keys()].map((d) => DAY_NAMES[d]);
  return `Check the hours for ${new Intl.ListFormat('en', { type: 'conjunction' }).format(days)}.`;
}

interface Props {
  schedules: GymSchedule[];
}

export function SchedulesForm({ schedules: initial }: Props) {
  const [rows, setRows] = useState<GymSchedule[]>(() => mergeWithDefaults(initial));
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  /** Day errors show once a save was tried, then follow the times as they change. */
  const [triedSave, setTriedSave] = useState(false);
  const dayErrors = triedSave ? scheduleErrors(rows) : null;

  const update = (dayOfWeek: number, patch: Partial<GymSchedule>) => {
    setRows((prev) => prev.map((r) => (r.dayOfWeek === dayOfWeek ? { ...r, ...patch } : r)));
  };

  const fail = (message: string) => {
    setError(message);
    toast.error(message);
  };

  const handleSave = async () => {
    setError(null);
    setTriedSave(true);
    const invalid = scheduleErrors(rows);
    if (invalid.size > 0) {
      fail(summary(invalid));
      return;
    }
    setSaving(true);
    try {
      const result = await updateGymSchedules(rows);
      if (result.error) {
        fail(result.error);
        return;
      }
      toast.success('Opening hours saved.');
    } catch {
      fail('Could not save opening hours. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsSection
      id="hours"
      title="Opening hours"
      description="When your gym is open each day. Check-ins outside these hours are flagged for staff."
      footer={
        <>
          <SectionError message={error} />
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save hours'}
          </Button>
        </>
      }
    >
      <div className="divide-y divide-border">
        {rows.map((row) => {
          const day = DAY_NAMES[row.dayOfWeek];
          const rowError = dayErrors?.get(row.dayOfWeek);
          const errorId = `hours-${row.dayOfWeek}-error`;
          return (
            <div key={row.dayOfWeek} className="py-3">
              {/* Times move to their own line below 640 px. */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="w-24 flex-shrink-0 text-sm font-medium text-foreground">{day}</span>

                <Switch
                  checked={!row.isClosed}
                  onChange={(open) => update(row.dayOfWeek, { isClosed: !open })}
                  label={`Open on ${day}`}
                  disabled={saving}
                />

                <span className={cn('w-12 flex-shrink-0 text-xs font-medium', row.isClosed ? 'text-muted-foreground' : 'text-foreground')}>
                  {row.isClosed ? 'Closed' : 'Open'}
                </span>

                {/* Kept in place but disabled when closed, so the rows stay lined up. */}
                <div className="flex basis-full items-center gap-2 sm:flex-1 sm:basis-auto">
                  <input
                    type="time"
                    aria-label={`${day} opening time`}
                    aria-invalid={rowError ? true : undefined}
                    aria-describedby={rowError ? errorId : undefined}
                    value={row.openTime ?? DEFAULT_OPEN_TIME}
                    onChange={(e) => update(row.dayOfWeek, { openTime: e.target.value })}
                    disabled={saving || row.isClosed}
                    className={TIME_INPUT}
                  />
                  <span className="text-xs text-muted-foreground">to</span>
                  <input
                    type="time"
                    aria-label={`${day} closing time`}
                    aria-invalid={rowError ? true : undefined}
                    aria-describedby={rowError ? errorId : undefined}
                    value={row.closeTime ?? DEFAULT_CLOSE_TIME}
                    onChange={(e) => update(row.dayOfWeek, { closeTime: e.target.value })}
                    disabled={saving || row.isClosed}
                    className={TIME_INPUT}
                  />
                </div>
              </div>
              {rowError ? (
                <p id={errorId} className="mt-1.5 text-xs text-destructive-text">
                  {day}: {rowError}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </SettingsSection>
  );
}

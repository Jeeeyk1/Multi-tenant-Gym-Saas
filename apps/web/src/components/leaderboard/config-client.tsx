'use client';

import { useState } from 'react';
import { Button, Switch } from '@gym-saas/ui';
import { updateLeaderboardConfig } from '@/lib/actions/leaderboard';
import { useToast } from '@/components/ui/toast-provider';
import type { Exercise, LeaderboardConfigItem } from '@/types/api';

const CATEGORY_LABELS: Record<string, string> = {
  CHEST: 'Chest',
  BACK: 'Back',
  LEGS: 'Legs',
  SHOULDERS: 'Shoulders',
  ARMS: 'Arms',
};

interface ExerciseState {
  exerciseId: string;
  name: string;
  category: string;
  isActive: boolean;
  displayOrder: number;
  isGlobal: boolean;
}

function buildState(
  allExercises: Exercise[],
  config: LeaderboardConfigItem[],
): ExerciseState[] {
  const configMap = new Map(config.map((c) => [c.exercise.id, c]));
  return allExercises.map((ex, idx) => {
    const cfg = configMap.get(ex.id);
    return {
      exerciseId: ex.id,
      name: ex.name,
      category: ex.category,
      isActive: cfg?.isActive ?? false,
      displayOrder: cfg?.displayOrder ?? idx,
      isGlobal: ex.gymId === null,
    };
  });
}

export function LeaderboardConfigClient({
  allExercises,
  config,
  gymId,
}: {
  allExercises: Exercise[];
  config: LeaderboardConfigItem[];
  gymId: string;
}) {
  const [exercises, setExercises] = useState<ExerciseState[]>(() => buildState(allExercises, config));
  /** The lifts shown as last saved, to count and discard unsaved changes. */
  const [savedIds, setSavedIds] = useState<Set<string>>(
    () => new Set(config.filter((c) => c.isActive).map((c) => c.exercise.id)),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  function toggle(exerciseId: string) {
    setExercises((prev) => prev.map((e) => (e.exerciseId === exerciseId ? { ...e, isActive: !e.isActive } : e)));
  }

  function discard() {
    setExercises((prev) => prev.map((e) => ({ ...e, isActive: savedIds.has(e.exerciseId) })));
    setError(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);

    const shown = exercises.filter((e) => e.isActive);
    const payload = shown.map((e, idx) => ({ exerciseId: e.exerciseId, isActive: true, displayOrder: idx }));

    const res = await updateLeaderboardConfig(gymId, payload).catch(() => ({ error: 'Could not save leaderboard. Check your connection and try again.' }));
    setSaving(false);
    if (res.error) {
      setError(res.error);
      toast.error(res.error);
    } else {
      toast.success('Leaderboard saved.');
      setSavedIds(new Set(shown.map((e) => e.exerciseId)));
    }
  }

  const byCategory = exercises.reduce<Record<string, ExerciseState[]>>((acc, ex) => {
    (acc[ex.category] ??= []).push(ex);
    return acc;
  }, {});

  const activeCount = exercises.filter((e) => e.isActive).length;
  const changes = exercises.filter((e) => e.isActive !== savedIds.has(e.exerciseId)).length;

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {activeCount} {activeCount === 1 ? 'lift' : 'lifts'} on the leaderboard
      </p>

      {Object.entries(byCategory).map(([category, items]) => (
        <div key={category} className="bg-surface border border-border rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-border bg-background/40">
            <h3 className="text-xs font-semibold text-muted-foreground">
              {CATEGORY_LABELS[category] ?? category}
            </h3>
          </div>
          <div className="divide-y divide-border">
            {items.map((ex) => {
              const switchId = `lift-${ex.exerciseId}`;
              return (
                // The whole row toggles the switch.
                <label
                  key={ex.exerciseId}
                  htmlFor={switchId}
                  className="flex cursor-pointer items-center justify-between px-5 py-3.5 transition-colors hover:bg-hover"
                >
                  <span className="flex items-center gap-3">
                    <span className="text-sm text-foreground font-medium">{ex.name}</span>
                    {!ex.isGlobal && (
                      <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-pill font-semibold">
                        Custom
                      </span>
                    )}
                  </span>
                  <Switch
                    id={switchId}
                    checked={ex.isActive}
                    onChange={() => toggle(ex.exerciseId)}
                    label={`Show ${ex.name} on the leaderboard`}
                    disabled={saving}
                  />
                </label>
              );
            })}
          </div>
        </div>
      ))}

      {/* Appears once something changes, and stays in view while scrolling the list. */}
      {changes > 0 && (
        <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-5 py-3 shadow-1">
          <p className="text-sm text-foreground" role="status">
            {error ? <span className="text-destructive-text">{error}</span> : `${changes} unsaved ${changes === 1 ? 'change' : 'changes'}`}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={discard} disabled={saving}>
              Discard
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

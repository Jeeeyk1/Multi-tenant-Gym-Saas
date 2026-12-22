'use client';

import { useState } from 'react';
import { Switch } from '@gym-saas/ui';
import { updateRoleSetting, type RoleSetting } from '@/lib/actions/role-settings';
import { roleLabel } from '@/lib/roles';
import { useToast } from '@/components/ui/toast-provider';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { SettingsSection } from './settings-section';

/** The owner's switches for what Staff and Trainers may do in this gym. */
export function TeamPermissions({ settings }: { settings: RoleSetting[] | null }) {
  return (
    <SettingsSection
      id="team"
      title="Team permissions"
      description="Every gym runs differently. Choose what your team can do. Each switch saves straight away and applies within 15 minutes."
    >
      {settings === null ? (
        <p className="text-sm text-muted-foreground">Could not load team permissions. Refresh to try again.</p>
      ) : (
        <ul className="divide-y divide-border">
          {settings.map((s) => (
            <SettingRow key={s.key} setting={s} />
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}

function SettingRow({ setting }: { setting: RoleSetting }) {
  const [enabled, setEnabled] = useState(setting.enabled);
  const [pending, setPending] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const id = `role-setting-${setting.key}`;

  async function toggle() {
    const next = !enabled;
    if (!next) {
      const ok = await confirm({
        title: `Turn off "${setting.label}"?`,
        message: `People with the ${roleLabel(setting.role)} role lose this the next time their sign-in refreshes.`,
        confirmLabel: 'Turn off',
        variant: 'destructive',
      });
      if (!ok) return;
    }
    setEnabled(next);
    setPending(true);
    const result = await updateRoleSetting(setting.key, next).catch(() => ({ error: 'Could not save permission. Check your connection and try again.' }));
    setPending(false);
    if (result.error) {
      setEnabled(!next);
      toast.error(result.error);
    } else {
      toast.success('Permission saved.');
    }
  }

  return (
    <li className="flex items-start justify-between gap-6 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {setting.label}
        </label>
        <p id={`${id}-description`} className="text-xs text-muted-foreground mt-0.5">
          {setting.description} Applies to: {roleLabel(setting.role)}.
        </p>
      </div>
      <Switch id={id} checked={enabled} onChange={toggle} describedBy={`${id}-description`} disabled={pending} />
    </li>
  );
}

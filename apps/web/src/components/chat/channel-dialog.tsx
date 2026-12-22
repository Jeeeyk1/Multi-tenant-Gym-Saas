'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Dialog, Switch, TextAreaField, TextField } from '@gym-saas/ui';
import { useToast } from '@/components/ui/toast-provider';
import { createChannel, updateChannel } from '@/lib/actions/channels';
import type { ChannelView } from '@/types/api';

// Same limits as the API (apps/api/src/modules/chat/application/use-cases/channels/channel-input.ts).
const NAME_MIN = 2;
const NAME_MAX = 40;
const DESCRIPTION_MAX = 200;

interface Props {
  gymId: string;
  /** Omit to create a new channel. */
  channel?: ChannelView;
  onClose: () => void;
}

export function ChannelDialog({ gymId, channel, onClose }: Props) {
  const toast = useToast();
  const router = useRouter();
  const isEdit = !!channel;
  const [name, setName] = useState(channel?.name ?? '');
  const [description, setDescription] = useState(channel?.description ?? '');
  const [requiresApproval, setRequiresApproval] = useState(channel?.requiresApproval ?? false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedName = name.trim().replace(/\s+/g, ' ');
    if (trimmedName.length < NAME_MIN || trimmedName.length > NAME_MAX) {
      setError(`Channel name must be ${NAME_MIN} to ${NAME_MAX} characters.`);
      return;
    }
    const trimmedDescription = description.trim() || null;

    setPending(true);
    setError(null);
    try {
      if (isEdit) {
        const result = await updateChannel(gymId, channel.id, {
          name: trimmedName,
          description: trimmedDescription,
          ...(channel.isDefault ? {} : { requiresApproval }),
        });
        if (result.error) return fail(result.error);
        toast.success('Channel saved.');
        router.refresh();
      } else {
        const result = await createChannel(gymId, { name: trimmedName, description: trimmedDescription, requiresApproval });
        if (result.error) return fail(result.error);
        toast.success('Channel created.');
        if (result.channel) router.push(`/dashboard/chat?channel=${result.channel.id}`);
      }
      onClose();
    } catch {
      fail('Could not save the channel. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  function fail(message: string) {
    setError(message);
    toast.error(message);
  }

  return (
    <Dialog open onClose={onClose} dismissible={!pending} title={isEdit ? `Edit ${channel.name}` : 'New channel'}>
      <form method="post" onSubmit={handleSubmit} className="space-y-4">
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX}
          placeholder="e.g. Running club"
          required
          disabled={pending}
        />
        <TextAreaField
          label="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={DESCRIPTION_MAX}
          rows={3}
          hint={`${description.length}/${DESCRIPTION_MAX}`}
          disabled={pending}
        />
        {!channel?.isDefault && (
          <div className="flex items-start justify-between gap-6">
            <div className="min-w-0">
              <label htmlFor="channel-requires-approval" className="text-sm font-medium text-foreground">
                Members need approval to join
              </label>
              <p id="channel-requires-approval-description" className="text-xs text-muted-foreground mt-0.5">
                {isEdit && channel.requiresApproval
                  ? 'Switching this off lets everyone with a pending request in.'
                  : 'Staff approve or decline each request from Join requests.'}
              </p>
            </div>
            <Switch
              id="channel-requires-approval"
              checked={requiresApproval}
              onChange={setRequiresApproval}
              describedBy="channel-requires-approval-description"
              disabled={pending}
            />
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" status={pending ? 'loading' : 'idle'}>
            {isEdit ? 'Save' : 'Create channel'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { checkmarkCircle } from 'ionicons/icons';
import { Button, Dialog, Icon, Switch, TextAreaField, TextField } from '@gym-saas/ui';
import { createAnnouncement, updateAnnouncement } from '@/lib/actions/announcements';
import { useToast } from '@/components/ui/toast-provider';
import { ANNOUNCEMENT_CONTENT_MAX_LENGTH, ANNOUNCEMENT_TITLE_MAX_LENGTH } from '@/lib/form-validation';
import type { StaffAnnouncement } from '@/types/api';

const pad = (n: number) => String(n).padStart(2, '0');

/** datetime-local has no zone, so it shows and edits the instant in the browser's local time. */
function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Converts the input's local value to an ISO instant here in the browser. The server action runs in the server's
 * timezone, so it must never parse the zoneless value itself.
 */
function localInputToIso(fd: FormData, name: string) {
  const value = fd.get(name);
  if (typeof value === 'string' && value) fd.set(name, new Date(value).toISOString());
}

interface Props {
  gymId: string;
  announcement?: StaffAnnouncement;
  onClose: () => void;
}

export function AnnouncementModal({ gymId, announcement, onClose }: Props) {
  const toast = useToast();
  const isEdit = !!announcement;
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const [isPinned, setIsPinned] = useState(announcement?.isPinned ?? false);
  const pinId = useId();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsPending(true);

    const fd = new FormData(e.currentTarget);
    fd.set('isPinned', String(isPinned));
    localInputToIso(fd, 'publishAt');
    localInputToIso(fd, 'expiresAt');

    try {
      const result = isEdit
        ? await updateAnnouncement(gymId, announcement.id, {}, fd)
        : await createAnnouncement(gymId, {}, fd);

      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else {
        toast.success(isEdit ? 'Announcement saved.' : 'Announcement created.');
        setSuccess(true);
        closeTimer.current = setTimeout(onClose, 800);
      }
    } catch {
      const message = 'Could not save announcement. Check your connection and try again.';
      setError(message);
      toast.error(message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title={isEdit ? 'Edit announcement' : 'New announcement'} dismissible={!isPending}>
        {success ? (
          <p role="status" className="flex items-center justify-center gap-2 py-10 font-medium text-success">
            <Icon icon={checkmarkCircle} size={20} />
            Announcement {isEdit ? 'updated' : 'created'}
          </p>
        ) : (
          <form method="post" onSubmit={handleSubmit} className="space-y-4">
            <TextField
              label="Title"
              name="title"
              defaultValue={announcement?.title}
              maxLength={ANNOUNCEMENT_TITLE_MAX_LENGTH}
              placeholder="e.g. Holiday opening hours"
              required
              disabled={isPending}
            />
            <TextAreaField
              label="Content"
              name="content"
              rows={5}
              defaultValue={announcement?.content}
              maxLength={ANNOUNCEMENT_CONTENT_MAX_LENGTH}
              placeholder="Write your announcement here…"
              required
              disabled={isPending}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
              <TextField
                label="Publish at"
                hint="Leave blank to publish now."
                name="publishAt"
                type="datetime-local"
                defaultValue={toDatetimeLocal(announcement?.publishAt)}
                disabled={isPending}
              />
              <TextField
                label="Expires at"
                hint="Optional."
                name="expiresAt"
                type="datetime-local"
                defaultValue={toDatetimeLocal(announcement?.expiresAt)}
                disabled={isPending}
              />
            </div>
            <div className="flex min-h-control items-center justify-between gap-4 rounded-md border border-border px-4 py-2">
              <label htmlFor={pinId} className="min-w-0 text-sm">
                <span className="block font-medium text-foreground">Pin to the top</span>
                <span className="block text-xs text-muted">Shows above the other announcements.</span>
              </label>
              <Switch id={pinId} checked={isPinned} onChange={setIsPinned} disabled={isPending} />
            </div>

            {error && (
              <div role="alert" className="bg-destructive-bg border border-destructive rounded-md px-3 py-2">
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}

            {/* On phones the form scrolls under the keyboard, so the buttons stay in view at the bottom. */}
            <div className="sticky bottom-0 -mx-6 -mb-6 flex justify-end gap-2 border-t border-border bg-surface px-6 py-4 sm:static sm:m-0 sm:border-0 sm:p-0 sm:pt-2">
              <Button variant="secondary" onClick={onClose} disabled={isPending} className="flex-1 sm:flex-none">
                Cancel
              </Button>
              <Button type="submit" status={isPending ? 'loading' : 'idle'} className="flex-1 sm:flex-none">
                {isEdit ? 'Save changes' : 'Publish'}
              </Button>
            </div>
          </form>
        )}
    </Dialog>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Dialog } from '@gym-saas/ui';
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
          <p className="text-center text-success font-medium py-10">
            ✓ Announcement {isEdit ? 'updated' : 'created'} successfully
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Title <span className="text-destructive">*</span>
              </label>
              <input
                name="title"
                type="text"
                defaultValue={announcement?.title}
                maxLength={ANNOUNCEMENT_TITLE_MAX_LENGTH}
                placeholder="Announcement title…"
                required
                disabled={isPending}
                className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Content <span className="text-destructive">*</span>
              </label>
              <textarea
                name="content"
                rows={5}
                defaultValue={announcement?.content}
                maxLength={ANNOUNCEMENT_CONTENT_MAX_LENGTH}
                placeholder="Write your announcement here…"
                required
                disabled={isPending}
                className="w-full bg-surface border border-border rounded-md px-3 py-2.5 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Publish at
                  <span className="text-muted-foreground font-normal normal-case ml-1">(leave blank to publish now)</span>
                </label>
                <input
                  name="publishAt"
                  type="datetime-local"
                  defaultValue={toDatetimeLocal(announcement?.publishAt)}
                  disabled={isPending}
                  className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Expires at
                  <span className="text-muted-foreground font-normal normal-case ml-1">(optional)</span>
                </label>
                <input
                  name="expiresAt"
                  type="datetime-local"
                  defaultValue={toDatetimeLocal(announcement?.expiresAt)}
                  disabled={isPending}
                  className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPinned((v) => !v)}
              disabled={isPending}
              className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl border transition ${
                isPinned
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:border-foreground/20'
              }`}
            >
              <span className="text-base">{isPinned ? '📌' : '📍'}</span>
              <span className="text-sm font-medium">
                {isPinned ? 'Pinned — will appear at the top' : 'Pin this announcement'}
              </span>
            </button>

            {error && (
              <div className="bg-destructive-bg border border-destructive rounded-md px-3 py-2">
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={onClose} disabled={isPending}>
                Cancel
              </Button>
              <Button type="submit" status={isPending ? 'loading' : 'idle'}>
                {isEdit ? 'Save changes' : 'Publish'}
              </Button>
            </div>
          </form>
        )}
    </Dialog>
  );
}

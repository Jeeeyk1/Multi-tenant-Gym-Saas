'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Dialog } from '@gym-saas/ui';
import { awardBadge } from '@/lib/actions/badges';
import { useToast } from '@/components/ui/toast-provider';
import type { GymCustomBadge } from '@/types/api';

interface Props {
  gymId: string;
  memberId: string;
  customBadges: GymCustomBadge[];
}

export function AwardBadgeDialog({ gymId, memberId, customBadges }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setError(null);
    setPending(true);
    try {
      const result = await awardBadge(gymId, memberId, {
        customBadgeId: selectedId,
        proofNotes: proofNotes.trim() || undefined,
      });
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else {
        toast.success('Badge awarded!');
        setOpen(false);
        setSelectedId('');
        setProofNotes('');
        router.refresh();
      }
    } catch {
      const message = 'Could not award badge. Check your connection and try again.';
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  if (customBadges.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No custom badges yet.{' '}
        <Link href="/dashboard/badges" className="text-primary hover:underline">
          Create one →
        </Link>
      </p>
    );
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="text-sm font-medium text-primary hover:underline"
      >
        + Award badge
      </button>

      {open && (
        <Dialog open onClose={() => setOpen(false)} title="Award badge" size="sm" dismissible={!pending}>

            <form method="post" onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Badge
                </label>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  required
                  className="w-full bg-surface py-2 text-sm border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring"
                >
                  <option value="">Select a badge…</option>
                  {customBadges.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Proof / Notes <span className="font-normal normal-case">(optional)</span>
                </label>
                <textarea
                  value={proofNotes}
                  onChange={(e) => setProofNotes(e.target.value)}
                  rows={3}
                  placeholder="Describe what the member achieved…"
                  className="w-full bg-surface border border-border rounded-md px-3 py-2 text-sm text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring resize-none focus:border-focus-ring"
                />
              </div>

              {error && <p className="text-xs text-destructive">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!selectedId} status={pending ? 'loading' : 'idle'}>
                  Award
                </Button>
              </div>
            </form>
        </Dialog>
      )}
    </>
  );
}

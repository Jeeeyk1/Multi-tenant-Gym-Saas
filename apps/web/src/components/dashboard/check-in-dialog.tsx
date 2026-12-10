'use client';

import { addOutline } from 'ionicons/icons';
import { Button, Dialog, Icon, StatusPill, buttonClasses } from '@gym-saas/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadMembers, checkInMember } from '@/lib/actions/checkins';
import { useToast } from '@/components/ui/toast-provider';
import { cn, enumLabel } from '@/lib/utils';
import { MEMBER_STATUS_TONE } from '@/lib/member-status';
import type { MemberListItem } from '@/types/api';

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

interface Props {
  gymId: string;
}

export function CheckInDialog({ gymId }: Props) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<MemberListItem[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [search, setSearch] = useState('');
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  async function handleOpen() {
    setOpen(true);
    setError(null);
    setSearch('');
    setSuccessId(null);
    if (members.length === 0) {
      setLoadingMembers(true);
      try {
        setMembers(await loadMembers(gymId));
      } catch {
        setError('Could not load members. Check your connection and try again.');
      } finally {
        setLoadingMembers(false);
      }
    }
  }

  // The first page holds up to 100 members. A search also asks the server, so bigger gyms find everyone.
  useEffect(() => {
    const q = search.trim();
    if (!open || !q) return;
    let active = true;
    const timer = setTimeout(() => {
      loadMembers(gymId, q)
        .then((found) => {
          if (!active) return;
          setMembers((current) => {
            const known = new Set(current.map((m) => m.id));
            return [...current, ...found.filter((m) => !known.has(m.id))];
          });
        })
        .catch(() => undefined);
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [gymId, open, search]);

  function handleClose() {
    clearTimeout(closeTimer.current);
    setOpen(false);
    setError(null);
    setSuccessId(null);
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return members;
    const q = search.toLowerCase();
    return members.filter(
      (m) =>
        m.user.fullName.toLowerCase().includes(q) ||
        m.membershipNumber.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q),
    );
  }, [members, search]);

  async function handleCheckIn(member: MemberListItem) {
    if (member.status !== 'ACTIVE') {
      setError(`Cannot check in: member status is ${enumLabel(member.status).toLowerCase()}`);
      return;
    }
    setCheckingInId(member.id);
    setError(null);
    try {
      const result = await checkInMember(gymId, member.id);
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else {
        toast.success(`${member.user.fullName} checked in.`);
        setSuccessId(member.id);
        closeTimer.current = setTimeout(handleClose, 900);
      }
    } catch {
      const message = 'Check-in failed. Check your connection and try again.';
      setError(message);
      toast.error(message);
    } finally {
      setCheckingInId(null);
    }
  }

  return (
    <>
      <button
        onClick={handleOpen}
        className={buttonClasses('primary', 'sm')}
        aria-label="Check in member"
      >
        <Icon icon={addOutline} size={18} />
        <span className="hidden sm:inline">Check in member</span>
      </button>

      {open && (
        <Dialog
          open
          onClose={handleClose}
          title="Check in member"
          size="sm"
          dismissible={!checkingInId}
          footer={
            <Button variant="secondary" onClick={handleClose} disabled={!!checkingInId}>
              Cancel
            </Button>
          }
        >
        <div>
          <input
            type="text"
            placeholder="Search name, membership # or email…"
            aria-label="Search members"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
            className="w-full bg-surface py-2 text-sm border border-border rounded-md px-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
          />
        </div>
        {error && (
          <div className="px-3 py-2 bg-destructive-bg border border-destructive rounded-md">
            <p className="text-xs text-destructive">{error}</p>
          </div>
        )}
        <div className="max-h-[50vh] overflow-y-auto -mx-2">
          {loadingMembers ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {search.trim() ? 'No members match your search' : 'No members found'}
            </div>
          ) : (
            filtered.map((member) => {
              const isChecking = checkingInId === member.id;
              const isSuccess = successId === member.id;
              return (
                <button
                  key={member.id}
                  onClick={() => handleCheckIn(member)}
                  disabled={isChecking || !!successId}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition hover:bg-hover disabled:opacity-60',
                    isSuccess && 'bg-success-bg',
                  )}
                >
                  <div className="w-9 h-9 rounded-full bg-background border border-border flex items-center justify-center shrink-0">
                    <span className="text-xs font-semibold text-primary">
                      {getInitials(member.user.fullName)}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {member.user.fullName}
                    </p>
                    <p className="text-xs text-muted-foreground">{member.membershipNumber}</p>
                  </div>
                  <div className="shrink-0">
                    {isChecking ? (
                      <span className="text-xs text-muted-foreground">…</span>
                    ) : isSuccess ? (
                      <span className="text-xs text-success font-medium">✓ Done</span>
                    ) : (
                      <StatusPill tone={MEMBER_STATUS_TONE[member.status] ?? 'neutral'}>
                        {enumLabel(member.status)}
                      </StatusPill>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
        </Dialog>
      )}
    </>
  );
}

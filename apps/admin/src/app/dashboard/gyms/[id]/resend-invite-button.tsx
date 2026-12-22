'use client';

import { useConfirm, useToast } from '@gym-saas/ui';
import { useState } from 'react';
import { clientApi } from '@/lib/client-api';
import { formatApiError } from '@/lib/format-error';

interface ResendInviteResult {
  email: string;
  emailSent: boolean;
}

/** Emails the gym owner a new activation link. The link itself never reaches the admin app. */
export function ResendInviteButton({ gymId }: { gymId: string }) {
  const [pending, setPending] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();

  async function handleResend() {
    const ok = await confirm({
      title: 'Resend the invite email?',
      message: 'The owner gets a new activation link and the previous one stops working.',
      confirmLabel: 'Resend invite',
    });
    if (!ok) return;
    setPending(true);
    try {
      const result = await clientApi.post<ResendInviteResult>(`/api/admin/gyms/${gymId}/resend-invite`);
      if (result.emailSent) toast.success(`Invite email sent to ${result.email}`);
      else toast.error(`The invite email to ${result.email} could not be sent. Try again shortly.`);
    } catch (err: unknown) {
      toast.error(formatApiError(err, 'Couldn’t resend the invite. Try again.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      onClick={handleResend}
      disabled={pending}
      className="text-sm font-semibold px-4 py-2 rounded-lg transition disabled:opacity-50 bg-primary/10 text-primary hover:bg-primary/20"
    >
      {pending ? '…' : 'Resend invite'}
    </button>
  );
}

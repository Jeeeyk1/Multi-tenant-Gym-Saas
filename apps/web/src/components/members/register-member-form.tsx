'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { registerMember } from '@/lib/actions/members';
import {
  EMAIL_MAX_LENGTH,
  MEMBER_NAME_MAX_LENGTH,
  PHONE_HINT,
  PHONE_MAX_LENGTH,
  PHONE_PATTERN,
} from '@/lib/form-validation';
import { formatDate, formatPeso } from '@/lib/utils';
import { useToast } from '@/components/ui/toast-provider';
import type { MembershipPlan } from '@/types/api';

interface Props {
  gymId: string;
  plans: MembershipPlan[];
}

function expiryFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export function RegisterMemberForm({ gymId, plans }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activePlans = plans.filter((p) => p.isActive);
  // Most members join on a plan, so the form starts on the first one.
  const [selectedPlanId, setSelectedPlanId] = useState(activePlans[0]?.id ?? '');
  const selectedPlan = activePlans.find((p) => p.id === selectedPlanId);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const fd = new FormData(e.currentTarget);
      const result = await registerMember(gymId, {}, fd);
      if (result.memberId) {
        // Stay pending while navigating, so it can't submit twice.
        if (result.emailSent) toast.success(`Member registered. Invite email sent to ${String(fd.get('email') ?? '').trim()}.`);
        else toast.warning('Member registered, but the invite email could not be sent.');
        router.push(`/dashboard/members/${result.memberId}`);
        return;
      }
      const message = result.error ?? 'Registration failed. Please try again.';
      setError(message);
      toast.error(message);
    } catch {
      const message = 'Registration failed. Check your connection and try again.';
      setError(message);
      toast.error(message);
    }
    setIsPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Full name */}
      <div>
        <label htmlFor="fullName" className="block text-xs font-medium text-muted-foreground mb-1.5">
          Full name <span className="text-destructive">*</span>
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          maxLength={MEMBER_NAME_MAX_LENGTH}
          placeholder="Jane Doe"
          required
          disabled={isPending}
          className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
        />
      </div>

      {/* Email */}
      <div>
        <label htmlFor="email" className="block text-xs font-medium text-muted-foreground mb-1.5">
          Email <span className="text-destructive">*</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={EMAIL_MAX_LENGTH}
          placeholder="jane@example.com"
          required
          disabled={isPending}
          aria-describedby="email-hint"
          className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
        />
        <p id="email-hint" className="mt-1.5 text-xs text-muted">
          We&apos;ll email them a link to set up the app.
        </p>
      </div>

      {/* Phone */}
      <div>
        <label htmlFor="phone" className="block text-xs font-medium text-muted-foreground mb-1.5">
          Phone <span className="text-muted-foreground font-normal normal-case">(optional)</span>
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          pattern={PHONE_PATTERN}
          maxLength={PHONE_MAX_LENGTH}
          title={PHONE_HINT}
          placeholder="+63 912 345 6789"
          disabled={isPending}
          className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
        />
      </div>

      {/* Plan */}
      <div>
        <label htmlFor="planId" className="block text-xs font-medium text-muted-foreground mb-1.5">
          Membership plan
        </label>
        {activePlans.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active plans. You must set an expiry date manually.</p>
        ) : (
          <select
            id="planId"
            name="planId"
            value={selectedPlanId}
            onChange={(e) => setSelectedPlanId(e.target.value)}
            disabled={isPending}
            className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
          >
            {activePlans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.durationDays}d · {formatPeso(p.price)}
              </option>
            ))}
            <option value="">No plan (enter an expiry date)</option>
          </select>
        )}
        {/* A preview: the API sets the expiry the same way, from today. */}
        {selectedPlan && (
          <p className="mt-1.5 text-xs text-muted">Expires {formatDate(expiryFromToday(selectedPlan.durationDays))}</p>
        )}
      </div>

      {/* Expiry date — shown only when no plan selected */}
      {!selectedPlan && (
        <div>
          <label htmlFor="expiryDate" className="block text-xs font-medium text-muted-foreground mb-1.5">
            Expiry date <span className="text-destructive">*</span>
          </label>
          <input
            id="expiryDate"
            name="expiryDate"
            type="date"
            required
            disabled={isPending}
            className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
          />
        </div>
      )}

      {error && (
        <div className="bg-destructive-bg border border-destructive rounded-md px-3 py-2">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      <div className="flex gap-3 pt-1">
        <button
          type="button"
          onClick={() => router.back()}
          disabled={isPending}
          className="bg-surface px-4 py-2.5 text-sm rounded-md border border-border text-foreground hover:text-foreground hover:border-foreground/30 transition disabled:opacity-50 font-semibold hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="flex-1 bg-primary text-primary-foreground font-semibold py-2.5 rounded-md hover:bg-primary-hover transition disabled:bg-disabled disabled:text-disabled-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          {isPending ? 'Registering…' : 'Register member'}
        </button>
      </div>
    </form>
  );
}

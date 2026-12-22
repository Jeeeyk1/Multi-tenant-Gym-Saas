'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TextField } from '@gym-saas/ui';
import { clientApi } from '@/lib/client-api';
import { formatApiError } from '@/lib/format-error';
import { ResendInviteButton } from '../[id]/resend-invite-button';

interface BillingPlan {
  id: string;
  name: string;
  tier: string;
  priceMonthly: number;
  priceYearly: number | null;
}

interface SignupRequest {
  id: string;
  gymName: string;
  ownerName: string;
  email: string;
  planInterest: string | null;
}

interface CreateGymResult {
  gymId: string;
  emailSent?: boolean;
}

type Field = 'gymName' | 'gymCode' | 'ownerFullName' | 'ownerEmail' | 'planId';
type FieldErrors = Partial<Record<Field, string>>;

/** The ids of the controls, so the first field with an error can take focus. */
const FIELD_IDS: Record<Field, string> = {
  gymName: 'gym-name',
  gymCode: 'gym-code',
  ownerFullName: 'owner-full-name',
  ownerEmail: 'owner-email',
  planId: 'plan-options',
};

/** The same limits as the API's CreateGymClientDto, so most mistakes are caught before the request. */
const NAME_MAX_LENGTH = 100;
const OWNER_NAME_MIN_LENGTH = 2;
const GYM_CODE_PATTERN = /^[A-Z0-9]{3,12}$/;
// The API's IsEmail also wants a top-level domain of at least two letters (name@example.c is refused).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

interface GymFormValues {
  gymName: string;
  gymCode: string;
  ownerFullName: string;
  ownerEmail: string;
  planId: string;
}

function readValues(form: HTMLFormElement): GymFormValues {
  const fd = new FormData(form);
  const text = (name: string) => String(fd.get(name) ?? '').trim();
  return {
    gymName: text('gymName'),
    gymCode: text('gymCode').toUpperCase(),
    ownerFullName: text('ownerFullName'),
    ownerEmail: text('ownerEmail'),
    planId: text('planId'),
  };
}

function validate(v: GymFormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (!v.gymName) errors.gymName = 'Enter the gym’s name.';
  else if (v.gymName.length > NAME_MAX_LENGTH) errors.gymName = `Use at most ${NAME_MAX_LENGTH} characters.`;
  if (!GYM_CODE_PATTERN.test(v.gymCode)) errors.gymCode = 'Use 3 to 12 letters or digits, with no spaces or symbols.';
  if (v.ownerFullName.length < OWNER_NAME_MIN_LENGTH) errors.ownerFullName = 'Enter the owner’s full name.';
  else if (v.ownerFullName.length > NAME_MAX_LENGTH) errors.ownerFullName = `Use at most ${NAME_MAX_LENGTH} characters.`;
  if (!EMAIL_PATTERN.test(v.ownerEmail)) errors.ownerEmail = 'Enter a valid email address, like name@example.com.';
  if (!v.planId) errors.planId = 'Pick a plan.';
  return errors;
}

/** The API's reasons for refusing a new gym, in plain words, on the field to fix when there is one. */
function errorsFromApi(err: unknown): { fields: FieldErrors; form: string | null } {
  switch ((err as { code?: string }).code) {
    case 'GYM_CODE_TAKEN':
      return { fields: { gymCode: 'This gym code is already taken. Choose another.' }, form: null };
    case 'EMAIL_TAKEN':
      return { fields: { ownerEmail: 'An account with this email already exists. Use another email.' }, form: null };
    case 'PLAN_NOT_FOUND':
      return { fields: {}, form: 'That plan is no longer available. Reload the page and pick another.' };
    default:
      return { fields: {}, form: formatApiError(err, 'Couldn’t create the gym. Try again.') };
  }
}

function focusFirstError(errors: FieldErrors) {
  const first = (Object.keys(FIELD_IDS) as Field[]).find((f) => errors[f]);
  if (!first) return;
  const el = document.getElementById(FIELD_IDS[first]);
  (first === 'planId' ? el?.querySelector<HTMLElement>('input') : el)?.focus();
}

function formatPhp(amount: number): string {
  return `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export function NewGymForm({ plans, leadId, lead }: { plans: BillingPlan[]; leadId?: string; lead?: SignupRequest | null }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // After the render, so a field disabled while the request ran can take focus.
  useEffect(() => focusFirstError(fieldErrors), [fieldErrors]);
  const [result, setResult] = useState<{ gymId: string; ownerEmail: string; emailSent: boolean; isTrial: boolean; trialDays: number } | null>(null);
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [isTrial, setIsTrial] = useState(false);
  const [trialDays, setTrialDays] = useState(14);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = readValues(e.currentTarget);
    const errors = validate(values);
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setIsPending(true);
    try {
      const created = await clientApi.post<CreateGymResult>('/api/admin/gyms', {
        ...values,
        billingCycle,
        ...(isTrial ? { trialDays } : {}),
      });

      if (leadId) {
        // Best-effort — the gym is already created either way; don't block on this.
        await clientApi.post(`/api/admin/signup-requests/${leadId}/convert`, { gymId: created.gymId }).catch(() => undefined);
      }

      setResult({
        gymId: created.gymId,
        ownerEmail: values.ownerEmail,
        emailSent: created.emailSent === true,
        isTrial,
        trialDays,
      });
    } catch (err) {
      const refused = errorsFromApi(err);
      setFieldErrors(refused.fields);
      setError(refused.form);
    } finally {
      setIsPending(false);
    }
  }

  if (result) {
    return (
      <div className="p-8 max-w-lg">
        <div className="bg-success/10 border border-success/30 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-foreground mb-2">Gym created</h2>
          <p className="text-sm text-muted-foreground mb-4">
            {result.emailSent
              ? <>Invite email sent to <span className="font-medium text-foreground">{result.ownerEmail}</span>. The link lets them set their password and expires in 7 days.</>
              : <>The invite email to <span className="font-medium text-foreground">{result.ownerEmail}</span> could not be sent. Use Resend invite to try again.</>}{' '}
            {result.isTrial
              ? `The gym is on a ${result.trialDays}-day free trial — fully usable right away, no payment yet. When the trial ends it will ask for payment (you can also extend it anytime from the gym's page).`
              : 'Their first invoice is already waiting for them — the gym stays locked until they pay.'}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <ResendInviteButton gymId={result.gymId} />
            <button
              onClick={() => router.push(`/dashboard/gyms/${result.gymId}`)}
              className="bg-primary text-primary-foreground text-sm font-semibold px-4 py-2 rounded-lg hover:opacity-90 transition"
            >
              Open gym
            </button>
            <button
              onClick={() => router.push('/dashboard/gyms')}
              className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:bg-foreground/5 transition"
            >
              Back to gyms
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-lg">
      <p className="text-[13px] text-muted-foreground">FitOps</p>
      <h1 className="text-2xl font-bold text-foreground mb-1">Invite gym client</h1>
      <p className="text-sm text-muted-foreground mb-8">
        Creates the gym, provisions a subscription on the selected plan, and sends the owner an
        activation link to set their password.
      </p>

      {lead && (
        <div className="bg-primary/10 border border-primary/30 rounded-xl p-4 mb-5 text-sm">
          <p className="text-foreground font-medium">Converting a signup request</p>
          <p className="text-muted-foreground mt-0.5">
            {lead.email}{lead.planInterest && ` · interested in ${lead.planInterest}`} — fields
            below are pre-filled; just add a gym code and confirm the plan.
          </p>
        </div>
      )}

      <form method="post" onSubmit={handleSubmit} noValidate className="space-y-5 bg-surface border border-border rounded-xl p-6">
        <TextField
          id={FIELD_IDS.gymName}
          name="gymName"
          label="Gym name"
          placeholder="Iron Paradise Gym"
          defaultValue={lead?.gymName}
          maxLength={NAME_MAX_LENGTH}
          required
          disabled={isPending}
          error={fieldErrors.gymName}
        />
        <TextField
          id={FIELD_IDS.gymCode}
          name="gymCode"
          label="Gym code"
          placeholder="IRONPRD"
          hint="3 to 12 letters or digits. Members type it to sign in."
          maxLength={12}
          autoCapitalize="characters"
          required
          disabled={isPending}
          error={fieldErrors.gymCode}
        />
        <TextField
          id={FIELD_IDS.ownerFullName}
          name="ownerFullName"
          label="Owner full name"
          placeholder="Juan dela Cruz"
          defaultValue={lead?.ownerName}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          required
          disabled={isPending}
          error={fieldErrors.ownerFullName}
        />
        <TextField
          id={FIELD_IDS.ownerEmail}
          name="ownerEmail"
          type="email"
          label="Owner email"
          placeholder="juan@ironparadise.com"
          defaultValue={lead?.email}
          autoComplete="off"
          required
          disabled={isPending}
          error={fieldErrors.ownerEmail}
        />

        <fieldset id={FIELD_IDS.planId} aria-describedby={fieldErrors.planId ? 'plan-error' : undefined}>
          <legend className="text-label text-foreground mb-1.5">Plan</legend>
          {plans.length === 0 ? (
            <p className="text-sm text-destructive">No active billing plans found. Seed the `plans` table first.</p>
          ) : (
            <div className="space-y-2">
              {plans.map((plan) => (
                <label
                  key={plan.id}
                  className="flex items-center justify-between gap-3 border border-border rounded-lg px-3 py-2.5 cursor-pointer has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition"
                >
                  <span className="flex items-center gap-2">
                    <input type="radio" name="planId" value={plan.id} required disabled={isPending} />
                    <span className="text-sm font-medium text-foreground">{plan.name}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatPhp(plan.priceMonthly)}/mo
                    {plan.priceYearly != null && ` · ${formatPhp(plan.priceYearly)}/yr`}
                  </span>
                </label>
              ))}
            </div>
          )}
          {fieldErrors.planId ? (
            <p id="plan-error" role="alert" className="mt-1.5 text-xs text-destructive-text">
              {fieldErrors.planId}
            </p>
          ) : null}
        </fieldset>

        <fieldset>
          <legend className="text-label text-foreground mb-1.5">Billing cycle</legend>
          <div className="flex gap-2">
            {(['MONTHLY', 'YEARLY'] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setBillingCycle(cycle)}
                aria-pressed={billingCycle === cycle}
                disabled={isPending}
                className={`flex-1 text-sm font-medium py-2 rounded-lg border transition ${
                  billingCycle === cycle
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:bg-foreground/5'
                }`}
              >
                {cycle === 'MONTHLY' ? 'Monthly' : 'Yearly'}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="flex items-center justify-between gap-3 border border-border rounded-lg px-3 py-2.5 cursor-pointer">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isTrial}
                onChange={(e) => setIsTrial(e.target.checked)}
                disabled={isPending}
              />
              <span className="text-sm font-medium text-foreground">Start as free trial</span>
            </span>
            <span className="text-xs text-muted-foreground">usable now · no invoice yet</span>
          </label>
          {isTrial && (
            <div className="mt-2 flex items-center gap-2">
              <input
                id="trial-days"
                type="number"
                min={1}
                max={365}
                step={1}
                value={trialDays}
                onChange={(e) => setTrialDays(Math.max(1, Math.min(365, Math.trunc(Number(e.target.value)) || 1)))}
                disabled={isPending}
                className="w-24 bg-background border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition"
              />
              <label htmlFor="trial-days" className="text-sm text-muted-foreground">
                trial days (converts to the plan above when it ends)
              </label>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:bg-foreground/5 transition"
            disabled={isPending}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending || plans.length === 0}
            className="flex-1 bg-primary text-primary-foreground font-semibold py-2.5 rounded-lg hover:opacity-90 transition disabled:opacity-50 text-sm"
          >
            {isPending ? 'Creating…' : 'Create and send invite'}
          </button>
        </div>
      </form>
    </div>
  );
}

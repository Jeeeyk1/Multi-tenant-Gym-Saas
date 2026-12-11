'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { PRIVACY_URL, TERMS_URL } from '@/lib/brand';
import { acceptInvitation, signOutAndReturn, type InvitationPreview, type InvitationProblem } from './actions';

const MIN_PASSWORD = 8;

const PROBLEM_COPY: Record<InvitationProblem, { title: string; body: string }> = {
  STAFF_INVITE_INVALID: {
    title: 'This link isn’t valid',
    body: 'The invitation may have been cancelled, or a newer email replaced it. Ask the gym to send it again.',
  },
  STAFF_INVITE_EXPIRED: {
    title: 'This invitation has expired',
    body: 'Ask the gym to resend it. The new email has a fresh link.',
  },
  STAFF_INVITE_USED: {
    title: 'Already accepted',
    body: 'This invitation has already been used. Sign in with your gym code to continue.',
  },
  SIGNED_IN_AS_DIFFERENT_USER: {
    title: 'You’re signed in with another account',
    body: 'This invitation is for a different email. Sign out, then open the invitation again.',
  },
  ACCOUNT_INACTIVE: {
    title: 'This account is disabled',
    body: 'Contact FitOps support or the gym that invited you.',
  },
  STAFF_INACTIVE: {
    title: 'Your access at this gym is turned off',
    body: 'Contact the gym to turn it back on.',
  },
  UNAVAILABLE: {
    title: 'Something went wrong',
    body: 'We couldn’t load this invitation. Check your connection and try again shortly.',
  },
};

export function InvitationProblemNotice({ token, problem }: { token: string; problem: InvitationProblem }) {
  const copy = PROBLEM_COPY[problem];
  return (
    <div className="space-y-4" role="status">
      <h2 className="text-base font-semibold text-foreground">{copy.title}</h2>
      <p className="text-sm text-muted-foreground">{copy.body}</p>
      {problem === 'SIGNED_IN_AS_DIFFERENT_USER' && (
        <form action={signOutAndReturn.bind(null, token)}>
          <button
            type="submit"
            className="w-full bg-primary text-primary-foreground font-semibold py-2.5 rounded-md hover:bg-primary-hover transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Sign out
          </button>
        </form>
      )}
      {problem === 'STAFF_INVITE_USED' && (
        <Link href="/" className="block text-center text-sm text-primary hover:underline">
          Go to sign in
        </Link>
      )}
    </div>
  );
}

const initial = { error: null as string | null, problem: undefined as InvitationProblem | undefined };

export function AcceptInvitationForm({ token, preview }: { token: string; preview: InvitationPreview }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [state, action, pending] = useActionState(acceptInvitation.bind(null, token), initial);

  if (state.problem) return <InvitationProblemNotice token={token} problem={state.problem} />;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (!preview.passwordRequired) return;
    if (password.length < MIN_PASSWORD) {
      e.preventDefault();
      setClientError(`Password must be at least ${MIN_PASSWORD} characters`);
    } else if (password !== confirm) {
      e.preventDefault();
      setClientError('Passwords do not match');
    } else {
      setClientError(null);
    }
  }

  const error = clientError ?? state.error;
  const inputClass =
    'w-full bg-surface py-2.5 text-sm border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition';

  return (
    <form action={action} onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Invitation for <span className="font-medium text-foreground">{preview.email}</span>.{' '}
        {preview.passwordRequired
          ? 'Choose a password to create your sign-in.'
          : 'You’ll sign in with the password you already use for FitOps.'}
      </p>

      {preview.passwordRequired && (
        <>
          <input type="hidden" name="password" value={password} readOnly />
          <div>
            <label htmlFor="invite-password" className="block text-xs font-medium text-muted-foreground mb-1.5">
              Password
            </label>
            <input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setClientError(null); }}
              placeholder={`Min. ${MIN_PASSWORD} characters`}
              required
              minLength={MIN_PASSWORD}
              className={inputClass}
              disabled={pending}
            />
          </div>
          <div>
            <label htmlFor="invite-password-confirm" className="block text-xs font-medium text-muted-foreground mb-1.5">
              Confirm password
            </label>
            <input
              id="invite-password-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setClientError(null); }}
              placeholder="Repeat password"
              required
              className={inputClass}
              disabled={pending}
            />
          </div>
        </>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full bg-primary text-primary-foreground font-semibold py-2.5 rounded-md hover:bg-primary-hover transition disabled:bg-disabled disabled:text-disabled-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        {pending ? 'Joining…' : `Join ${preview.gymName}`}
      </button>

      <p className="text-xs text-muted-foreground text-center leading-relaxed">
        By joining, you agree to our{' '}
        <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
          Terms
        </a>{' '}
        and{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
          Privacy Policy
        </a>
        .
      </p>
    </form>
  );
}

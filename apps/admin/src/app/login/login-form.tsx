'use client';

import { useActionState, useCallback, useState } from 'react';
import { adminLogin, cancelAdminMfa, type LoginState, type LoginStep } from '@/lib/auth';
import { MfaCodeStep } from './mfa-code-step';
import { MfaSetupStep } from './mfa-setup-step';
import { inputClass, primaryButtonClass } from './form-styles';

const initial: LoginState = { step: 'password', error: null };

/**
 * Admin sign-in: password, then the authenticator code. On the first sign-in the admin sets up
 * an authenticator app instead and saves their backup codes.
 */
export function LoginForm() {
  const [state, action, pending] = useActionState(adminLogin, initial);
  // The code steps can send the admin back here (cancel, or the 5-minute step expired).
  const [override, setOverride] = useState<{ forState: LoginState; step: LoginStep; error: string | null } | null>(null);

  const current = override?.forState === state ? override : state;

  const backToPassword = useCallback(
    (error: string | null = null) => {
      void cancelAdminMfa();
      setOverride({ forState: state, step: 'password', error });
    },
    [state],
  );

  if (current.step === 'code') return <MfaCodeStep onRestart={backToPassword} />;
  if (current.step === 'setup') return <MfaSetupStep onRestart={backToPassword} />;

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-xs font-medium text-muted-foreground mb-1.5">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="admin@example.com"
          className={inputClass}
          disabled={pending}
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-xs font-medium text-muted-foreground mb-1.5">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
          className={inputClass}
          disabled={pending}
        />
      </div>

      {current.error && (
        <p role="alert" className="text-sm text-destructive">{current.error}</p>
      )}

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? 'Signing in…' : 'Continue'}
      </button>
    </form>
  );
}

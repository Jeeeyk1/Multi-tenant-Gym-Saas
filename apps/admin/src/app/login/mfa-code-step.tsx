'use client';

import { useActionState, useEffect, useState } from 'react';
import { verifyAdminMfa, type LoginState } from '@/lib/auth';
import { codeInputClass, inputClass, linkButtonClass, primaryButtonClass } from './form-styles';

const initial: LoginState = { step: 'code', error: null };

/** The authenticator code, or one of the backup codes saved at setup. */
export function MfaCodeStep({ onRestart }: { onRestart: (error?: string | null) => void }) {
  const [state, action, pending] = useActionState(verifyAdminMfa, initial);
  const [useBackup, setUseBackup] = useState(false);

  useEffect(() => {
    if (state.step === 'password') onRestart(state.error);
  }, [state, onRestart]);

  return (
    <form action={action} className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">
          {useBackup ? 'Enter a backup code' : 'Enter your authenticator code'}
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          {useBackup
            ? 'Use one of the backup codes you saved when you set up your authenticator. Each code works once.'
            : 'Open your authenticator app and enter the 6-digit code for VerSolutions.'}
        </p>
      </div>

      {useBackup ? (
        <div>
          <label htmlFor="backupCode" className="block text-xs font-medium text-muted-foreground mb-1.5">
            Backup code
          </label>
          <input
            key="backup"
            id="backupCode"
            name="backupCode"
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            required
            maxLength={32}
            placeholder="xxxx-xxxx-xxxx"
            className={`${inputClass} font-mono`}
            disabled={pending}
            autoFocus
          />
        </div>
      ) : (
        <div>
          <label htmlFor="code" className="block text-xs font-medium text-muted-foreground mb-1.5">
            6-digit code
          </label>
          <input
            key="code"
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            placeholder="000000"
            className={codeInputClass}
            disabled={pending}
            autoFocus
          />
        </div>
      )}

      {state.error && (
        <p role="alert" className="text-sm text-destructive">{state.error}</p>
      )}

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? 'Checking…' : 'Sign in'}
      </button>

      <div className="flex items-center justify-between">
        <button type="button" className={linkButtonClass} onClick={() => setUseBackup((v) => !v)} disabled={pending}>
          {useBackup ? 'Use my authenticator app' : 'Use a backup code'}
        </button>
        <button type="button" className={linkButtonClass} onClick={() => onRestart()} disabled={pending}>
          Start over
        </button>
      </div>
    </form>
  );
}

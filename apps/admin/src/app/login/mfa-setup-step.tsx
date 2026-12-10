'use client';

import Image from 'next/image';
import { useActionState, useEffect, useState } from 'react';
import { enableAdminMfa, finishAdminMfaSetup, startAdminMfaSetup, type EnableMfaState, type MfaSetupState } from '@/lib/auth';
import { codeInputClass, linkButtonClass, primaryButtonClass } from './form-styles';

const initialEnable: EnableMfaState = { backupCodes: null, error: null, restart: false };

/**
 * First sign-in: scan the QR code (or type the key), confirm a code, then save the backup codes,
 * which are shown only once.
 */
export function MfaSetupStep({ onRestart }: { onRestart: (error?: string | null) => void }) {
  const [setup, setSetup] = useState<MfaSetupState | null>(null);
  const [enable, enableAction, pending] = useActionState(enableAdminMfa, initialEnable);

  useEffect(() => {
    let active = true;
    startAdminMfaSetup().then((result) => {
      if (!active) return;
      if (result.restart) onRestart(result.error);
      else setSetup(result);
    });
    return () => {
      active = false;
    };
  }, [onRestart]);

  useEffect(() => {
    if (enable.restart) onRestart(enable.error);
  }, [enable, onRestart]);

  if (enable.backupCodes) return <BackupCodes codes={enable.backupCodes} />;

  if (!setup) {
    return <p className="text-sm text-muted-foreground text-center py-6">Preparing your authenticator setup…</p>;
  }

  if (!setup.qrCodeDataUrl || !setup.secret) {
    return (
      <div className="space-y-4">
        <p role="alert" className="text-sm text-destructive">{setup.error ?? 'Could not start the setup.'}</p>
        <button type="button" className={primaryButtonClass} onClick={() => onRestart()}>
          Start over
        </button>
      </div>
    );
  }

  return (
    <form action={enableAction} className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Set up your authenticator</h2>
        <p className="text-xs text-muted-foreground mt-1">
          The console needs a code from an authenticator app (Google Authenticator, 1Password, Microsoft
          Authenticator…) every time you sign in. Scan this QR code with the app.
        </p>
      </div>

      <div className="flex justify-center">
        <Image
          src={setup.qrCodeDataUrl}
          alt="QR code to add VerSolutions to your authenticator app"
          width={200}
          height={200}
          unoptimized
          className="rounded-lg bg-white p-2"
        />
      </div>

      <div>
        <p className="text-xs text-muted-foreground mb-1">Can&apos;t scan it? Enter this key in the app:</p>
        <code data-testid="mfa-setup-key" className="block w-full break-all rounded-lg bg-background border border-border px-3 py-2 text-xs font-mono text-foreground select-all">
          {setup.secret.replace(/(.{4})/g, '$1 ').trim()}
        </code>
      </div>

      <div>
        <label htmlFor="setup-code" className="block text-xs font-medium text-muted-foreground mb-1.5">
          Enter the 6-digit code the app shows
        </label>
        <input
          id="setup-code"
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
        />
      </div>

      {enable.error && (
        <p role="alert" className="text-sm text-destructive">{enable.error}</p>
      )}

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? 'Checking…' : 'Turn on authenticator'}
      </button>

      <div className="text-right">
        <button type="button" className={linkButtonClass} onClick={() => onRestart()} disabled={pending}>
          Start over
        </button>
      </div>
    </form>
  );
}

function BackupCodes({ codes }: { codes: string[] }) {
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Save your backup codes</h2>
        <p className="text-xs text-muted-foreground mt-1">
          If you lose your phone, sign in with one of these codes instead. Each works once. Keep them somewhere
          safe, like a password manager. They won&apos;t be shown again.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-2 rounded-lg bg-background border border-border p-3 font-mono text-sm text-foreground select-all">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>

      <label className="flex items-start gap-2 text-sm text-foreground">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5" />
        I&apos;ve saved these codes
      </label>

      <form action={finishAdminMfaSetup}>
        <button type="submit" disabled={!saved} className={primaryButtonClass}>
          Continue to the console
        </button>
      </form>
    </div>
  );
}

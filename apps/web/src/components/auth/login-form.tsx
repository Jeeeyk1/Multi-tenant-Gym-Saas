'use client';

import { useState } from 'react';
import Link from 'next/link';
import { TextField } from '@gym-saas/ui';
import { login } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface Props {
  code: string;
  type: 'gym' | 'org';
}

export function LoginForm({ code, type }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const fd = new FormData(e.currentTarget);
      const result = await login(code, type, { error: null }, fd);
      if (result?.error) setError(result.error);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="space-y-4">
      <TextField
        label="Email"
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        placeholder="e.g. you@example.com"
        disabled={isPending}
      />

      <TextField
        label="Password"
        id="password"
        name="password"
        type={showPassword ? 'text' : 'password'}
        autoComplete="current-password"
        disabled={isPending}
        trailing={
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label="Show password"
            aria-pressed={showPassword}
            className={cn(
              'h-full rounded-r-md px-4 text-label text-link transition-colors hover:bg-hover',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
              showPassword && 'bg-hover',
            )}
          >
            Show
          </button>
        }
      />

      {error && (
        <div className="bg-destructive-bg border border-destructive rounded-md px-3 py-2">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full bg-primary text-primary-foreground font-semibold py-2.5 rounded-md hover:bg-primary-hover transition disabled:cursor-not-allowed mt-2 disabled:bg-disabled disabled:text-disabled-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        {isPending ? 'Signing in…' : 'Sign in'}
      </button>

      <div className="flex items-center justify-between pt-1">
        <p className="text-xs text-muted-foreground">
          First time? Check your email for an activation link.
        </p>
        <Link
          href={`/forgot-password?code=${encodeURIComponent(code)}`}
          className="text-xs text-primary hover:underline shrink-0 ml-2"
        >
          Forgot password?
        </Link>
      </div>
    </form>
  );
}

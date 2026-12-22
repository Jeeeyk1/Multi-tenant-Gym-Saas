import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';
import Link from 'next/link';
import { buttonClasses } from '@gym-saas/ui';
import { FitOpsLockup } from '@/components/brand/fitops-mark';
import { VerSolutionsEndorsement } from '@/components/brand/versolutions-endorsement';
import { SERVER_API_URL, proxyHeaders } from '@/lib/internal-api';

export const metadata: Metadata = { title: 'Sign in' };

/** `unknown`: the API couldn't be reached. Show the form anyway; signing in reports the problem. */
type CodeLookup = { status: 'found'; name: string | null } | { status: 'not-found' } | { status: 'unknown' };

async function lookUpCode(code: string): Promise<CodeLookup> {
  try {
    const res = await fetch(`${SERVER_API_URL}/auth/resolve-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await proxyHeaders()) },
      body: JSON.stringify({ code }),
      next: { revalidate: 300 },
    });
    if (res.status === 404) return { status: 'not-found' };
    if (!res.ok) return { status: 'unknown' };
    const data = (await res.json()) as { name?: string };
    return { status: 'found', name: data.name ?? null };
  } catch {
    return { status: 'unknown' };
  }
}

interface Props {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ type?: string; activated?: string; joined?: string }>;
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { code } = await params;
  const { type = 'gym', activated, joined } = await searchParams;
  const loginType = type === 'org' ? 'org' : 'gym';

  // Always from the API, never from the URL: a link could otherwise put any text on this page.
  const lookup = await lookUpCode(code);
  const gymName = lookup.status === 'found' ? lookup.name : null;

  return (
    <>
      <main className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm">
          <div className="text-center mb-10">
            <FitOpsLockup size={40} className="mb-6" />
            <h1 className="text-2xl font-bold text-foreground">Sign in to FitOps</h1>
            {gymName && <p className="text-sm text-muted-foreground mt-1">for {gymName}</p>}
            <p className="text-sm text-muted-foreground mt-1 font-mono uppercase tracking-widest">{code}</p>
          </div>

          {lookup.status === 'not-found' ? (
            <div role="alert" className="bg-surface border border-border rounded-xl p-6 text-center space-y-4">
              <p className="text-sm text-foreground">Code not found. Check with your gym and try again.</p>
              <Link href="/" className={buttonClasses('primary', 'md', 'w-full')}>
                Change code
              </Link>
            </div>
          ) : (
            <>
              {activated === '1' && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-success-bg border border-success/30 text-sm text-success text-center font-medium">
                  ✓ Account activated! Sign in below to get started.
                </div>
              )}
              {joined === '1' && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-success-bg border border-success/30 text-sm text-success text-center font-medium">
                  ✓ You&apos;ve joined the team. Sign in below to get started.
                </div>
              )}

              <div className="bg-surface border border-border rounded-xl p-6">
                <LoginForm code={code} type={loginType} />
              </div>

              <p className="text-center text-xs text-muted-foreground mt-6">
                <Link href="/" className="text-primary hover:underline">
                  ← Change code
                </Link>
              </p>
            </>
          )}

          <VerSolutionsEndorsement className="text-center mt-4" />
        </div>
      </main>
    </>
  );
}

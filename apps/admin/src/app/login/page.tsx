import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/auth';
import type { Metadata } from 'next';
import { LoginForm } from './login-form';
import { InternalBar } from '@/components/brand/internal-bar';
import { VerSolutionsLogo } from '@/components/brand/versolutions';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  // After the API refused the session the cookie still decodes as one, so stay here instead of
  // bouncing back to /dashboard. Signing in replaces the cookie.
  const sessionEnded = (await searchParams).session === 'ended';
  const admin = await getAdminSession();
  if (admin && !sessionEnded) redirect('/dashboard');

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <InternalBar />
      <main className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-sm">
          <div className="text-center mb-10">
            <VerSolutionsLogo className="text-foreground mb-5" />
            <h1 className="text-2xl text-foreground">VerSolutions console</h1>
            <p className="text-sm text-muted-foreground mt-1">VerSolutions team access only</p>
          </div>

          {sessionEnded ? (
            <p role="status" className="mb-4 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-foreground">
              Your session has ended. Sign in again to continue.
            </p>
          ) : null}

          <div className="bg-surface border border-border rounded-xl p-6">
            <LoginForm />
          </div>
        </div>
      </main>
    </div>
  );
}

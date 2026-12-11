import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FitOpsLockup } from '@/components/brand/fitops-mark';
import { VerSolutionsEndorsement } from '@/components/brand/versolutions-endorsement';
import { roleLabel } from '@/lib/roles';
import { previewInvitation } from './actions';
import { AcceptInvitationForm, InvitationProblemNotice } from './accept-form';

export const metadata: Metadata = { title: 'Join the team' };

interface Props {
  searchParams: Promise<{ token?: string }>;
}

export default async function AcceptStaffInvitationPage({ searchParams }: Props) {
  const { token } = await searchParams;
  if (!token) redirect('/');

  const result = await previewInvitation(token);

  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-10">
          <FitOpsLockup size={40} className="mb-6" />
          {'preview' in result ? (
            <>
              <h1 className="text-2xl font-bold text-foreground">Join {result.preview.gymName}</h1>
              <p className="text-sm text-muted-foreground mt-1">
                You&apos;ve been invited to the team{result.preview.role ? ` as ${roleLabel(result.preview.role)}` : ''}.
              </p>
            </>
          ) : (
            <h1 className="text-2xl font-bold text-foreground">Staff invitation</h1>
          )}
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          {'preview' in result ? (
            <AcceptInvitationForm token={token} preview={result.preview} />
          ) : (
            <InvitationProblemNotice token={token} problem={result.problem} />
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">
          <Link href="/" className="text-primary hover:underline">
            Not now
          </Link>
        </p>

        <VerSolutionsEndorsement className="text-center mt-4" />
      </div>
    </main>
  );
}

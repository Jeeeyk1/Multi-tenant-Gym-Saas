'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Dialog } from '@gym-saas/ui';
import { useToast } from '@/components/ui/toast-provider';
import {
  validateBulkInvite,
  bulkInviteMembers,
  type BulkInvitePreview,
  type BulkInviteResult,
  type BulkInviteRowStatus,
} from '@/lib/actions/bulk-invite';
import { BULK_INVITE_MAX_BYTES, fileTooLargeMessage } from '@/lib/upload-limits';

type Step = 'upload' | 'preview' | 'done';

const STATUS_STYLE: Record<BulkInviteRowStatus, string> = {
  ready: 'bg-success-bg text-success',
  duplicate_in_file: 'bg-warning-bg text-warning',
  already_registered: 'bg-warning-bg text-warning',
  invalid: 'bg-destructive-bg text-destructive-text',
};

const STATUS_LABEL: Record<BulkInviteRowStatus, string> = {
  ready: 'Ready',
  duplicate_in_file: 'Duplicate',
  already_registered: 'Exists',
  invalid: 'Invalid',
};

export function BulkInviteButton() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('upload');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BulkInvitePreview | null>(null);
  const [result, setResult] = useState<BulkInviteResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  function reset() {
    setStep('upload');
    setPreview(null);
    setResult(null);
    setError(null);
    setFileName(null);
    setPending(false);
  }
  function close() {
    setOpen(false);
    reset();
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    setFileName(file.name);
    if (file.size > BULK_INVITE_MAX_BYTES) {
      setError(fileTooLargeMessage(file.size, BULK_INVITE_MAX_BYTES));
      return;
    }
    setError(null);
    setPending(true);
    const fd = new FormData();
    fd.append('file', file);
    let res: Awaited<ReturnType<typeof validateBulkInvite>>;
    try {
      res = await validateBulkInvite(fd);
    } catch {
      res = { error: 'Could not read the file. Check your connection and try again.' };
    } finally {
      setPending(false);
    }
    if (res.error || !res.preview) {
      setError(res.error ?? 'Could not read the file');
      return;
    }
    setPreview(res.preview);
    setStep('preview');
  }

  async function handleSend() {
    if (!preview) return;
    const ready = preview.rows
      .filter((r) => r.status === 'ready')
      .map((r) => ({ email: r.email, fullName: r.fullName, expiryDate: r.expiryDate }));
    setPending(true);
    setError(null);
    let res: Awaited<ReturnType<typeof bulkInviteMembers>>;
    try {
      res = await bulkInviteMembers(ready);
    } catch {
      res = { error: 'Could not create members. Check your connection and try again.' };
    } finally {
      setPending(false);
    }
    if (res.error || !res.result) {
      const message = res.error ?? 'Could not create members';
      setError(message);
      toast.error(message);
      return;
    }
    const { created, skipped } = res.result;
    const skippedText = skipped.length > 0 ? `${skipped.length} row${skipped.length !== 1 ? 's' : ''} skipped` : '';
    if (created === 0) toast.warning(skippedText ? `No members added: ${skippedText}.` : 'No members added.');
    else toast.success(`${created} member${created !== 1 ? 's' : ''} added${skippedText ? `, ${skippedText}` : ''}.`);
    setResult(res.result);
    setStep('done');
    router.refresh();
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="bg-surface inline-flex items-center gap-2 border border-border text-foreground text-sm py-2 font-semibold px-4 rounded-md hover:bg-hover transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        Bulk invite
      </button>

      {open && (
        <Dialog
          open
          onClose={close}
          title="Bulk invite members"
          size="lg"
          dismissible={!pending}
          footer={
            <>
              {step === 'preview' && (
                <>
                  <Button variant="secondary" onClick={reset} disabled={pending}>
                    Choose different file
                  </Button>
                  <Button
                    onClick={handleSend}
                    disabled={preview?.summary.ready === 0}
                    status={pending ? 'loading' : 'idle'}
                  >
                    {`Send ${preview?.summary.ready ?? 0} invite${preview?.summary.ready !== 1 ? 's' : ''}`}
                  </Button>
                </>
              )}
              {step === 'done' && <Button onClick={close}>Done</Button>}
              {step === 'upload' && (
                <Button variant="secondary" onClick={close} disabled={pending}>
                  Cancel
                </Button>
              )}
            </>
          }
        >
            <div>
              {step === 'upload' && (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Upload an <strong>.xlsx</strong> or <strong>.csv</strong> file with columns{' '}
                    <strong>Name</strong>, <strong>Email</strong>, and <strong>Expiry date</strong>. You&apos;ll
                    review everything before any invites go out. Plans are set later at renewal.
                  </p>
                  <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl py-10 cursor-pointer hover:border-primary/40 transition">
                    <span className="text-sm font-medium text-foreground">
                      {pending ? 'Reading file…' : 'Choose a spreadsheet'}
                    </span>
                    <span className="text-xs text-muted-foreground">{fileName ?? '.xlsx or .csv, up to 5MB and 2,000 members'}</span>
                    <input type="file" accept=".xlsx,.csv" onChange={handleFile} disabled={pending} className="hidden" />
                  </label>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                </div>
              )}

              {step === 'preview' && preview && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-3 text-sm">
                    <Stat label="Ready" value={preview.summary.ready} tone="text-success" />
                    <Stat label="Will skip" value={preview.summary.skipped} tone="text-warning" />
                    <Stat label="Invalid" value={preview.summary.invalid} tone="text-destructive" />
                    <Stat label="Total rows" value={preview.summary.total} tone="text-muted-foreground" />
                  </div>

                  <div className="border border-border rounded-xl overflow-hidden">
                    <div className="max-h-72 overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-surface border-b border-border">
                          <tr className="text-left text-xs text-muted-foreground">
                            <th className="px-3 py-2">Name</th>
                            <th className="px-3 py-2">Email</th>
                            <th className="px-3 py-2">Expiry</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.rows.map((r, i) => (
                            <tr key={i} className="border-b border-border last:border-0">
                              <td className="px-3 py-2 text-foreground">{r.fullName || <span className="text-muted-foreground">—</span>}</td>
                              <td className="px-3 py-2 text-muted-foreground">{r.email || '—'}</td>
                              <td className="px-3 py-2 text-muted-foreground">{r.expiryDate || '—'}</td>
                              <td className="px-3 py-2">
                                <span className={`inline-block px-2 py-0.5 rounded-pill text-xs font-semibold ${STATUS_STYLE[r.status]}`} title={r.reason ?? ''}>
                                  {STATUS_LABEL[r.status]}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Skipped and invalid rows won&apos;t be invited. Fix them in your file and re-upload if needed.
                  </p>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                </div>
              )}

              {step === 'done' && result && (
                <div className="space-y-3 text-center py-4">
                  <p className="text-2xl font-heading font-extrabold text-foreground">{result.created} member{result.created !== 1 ? 's' : ''} added</p>
                  <p className="text-sm text-muted-foreground">
                    Invitations are sending in the background — members will get an email to activate their accounts.
                    {result.skipped.length > 0 && ` ${result.skipped.length} row${result.skipped.length !== 1 ? 's were' : ' was'} skipped.`}
                  </p>
                </div>
              )}
            </div>
        </Dialog>
      )}
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className={`text-lg font-bold ${tone}`}>{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

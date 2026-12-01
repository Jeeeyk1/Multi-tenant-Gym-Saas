'use client';

import { useState } from 'react';
import { helpCircle } from 'ionicons/icons';
import { Button, Dialog, Icon } from '@gym-saas/ui';

/** (?) beside the title: what the assistant can and can't do. */
export function AssistantHelp({ canAskRevenue }: { canAskRevenue: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="What the AI assistant can do"
        title="What the AI assistant can do"
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        {/* Filled: outline icons render solid through Icon's mask. */}
        <Icon icon={helpCircle} size={18} />
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="What the AI assistant can do"
        size="sm"
        footer={
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4 text-sm">
          <section>
            <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">It can</h3>
            <ul className="list-disc space-y-1 pl-5 text-foreground">
              <li>Look up members and who checked in</li>
              <li>Answer questions about members, check-ins{canAskRevenue ? ', revenue' : ''} and trends</li>
              <li>Register, renew or suspend a member. Nothing happens until you confirm.</li>
            </ul>
          </section>
          <section>
            <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">It can&apos;t</h3>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>Change settings, plans or staff</li>
              <li>Read chats or members&apos; health data</li>
              <li>Remember past conversations</li>
              {!canAskRevenue && <li>Show revenue figures (owners only)</li>}
            </ul>
          </section>
        </div>
      </Dialog>
    </>
  );
}

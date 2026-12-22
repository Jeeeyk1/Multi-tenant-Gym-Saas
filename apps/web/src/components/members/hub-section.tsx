import type { ReactNode } from 'react';

interface Props {
  /** Used for the heading's id, so the section is named by its heading. */
  id: string;
  title: string;
  /** On the heading's line, at the right: a count or an action. */
  aside?: ReactNode;
  children: ReactNode;
}

/** A titled block on the member hub. */
export function HubSection({ id, title, aside, children }: Props) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <div className="mb-3 flex min-h-control items-center justify-between gap-3">
        <h2 id={`${id}-heading`} className="text-eyebrow text-muted">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

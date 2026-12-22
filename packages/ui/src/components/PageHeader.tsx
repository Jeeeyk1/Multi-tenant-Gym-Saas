import type { ElementType, ReactNode } from 'react';
import { chevronBackOutline } from 'ionicons/icons';
import { Icon } from './Icon';

interface PageHeaderProps {
  title: string;
  /** Small line above the title, e.g. the product or a greeting. */
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Buttons on the right, e.g. "Register member". */
  actions?: ReactNode;
  /** The parent page, shown as "‹ Members" above the title. */
  back?: { href: string; label: string };
  /** Link component for `back`, e.g. Next.js `Link`, so it navigates without a reload. Defaults to `<a>`. */
  linkAs?: ElementType;
  /** Before the title block, e.g. a member's avatar. */
  leading?: ReactNode;
  /** On the title's line, outside the heading, e.g. a status pill. */
  titleAddon?: ReactNode;
  className?: string;
}

/** The same page title block on every staff and admin page. */
export function PageHeader({ title, eyebrow, description, actions, back, linkAs, leading, titleAddon, className }: PageHeaderProps) {
  const Link = linkAs ?? 'a';
  return (
    <div className={className}>
      {back ? (
        <Link
          href={back.href}
          className="-ml-2 mb-1 inline-flex min-h-control items-center gap-1 rounded-md px-2 text-label text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <Icon icon={chevronBackOutline} size={16} />
          <span className="sr-only">Back to </span>
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          {leading}
          <div className="min-w-0">
            {eyebrow ? <div className="text-sm text-muted">{eyebrow}</div> : null}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 break-words font-heading text-heading text-foreground">{title}</h1>
              {titleAddon}
            </div>
            {description ? <div className="mt-1 text-sm text-muted">{description}</div> : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

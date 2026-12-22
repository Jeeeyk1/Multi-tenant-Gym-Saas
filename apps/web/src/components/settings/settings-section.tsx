import type { ReactNode } from 'react';

/** The settings sections, in page order. The sub-nav links to them by id. */
export const SETTINGS_SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'branding', label: 'Branding' },
  { id: 'hours', label: 'Opening hours' },
  { id: 'team', label: 'Team permissions' },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];

interface SettingsSectionProps {
  id: SettingsSectionId;
  title: string;
  description?: ReactNode;
  /** The section's own save, e.g. an error line and a Save button. Sections that save on change leave it out. */
  footer?: ReactNode;
  children: ReactNode;
}

/** One card on the Settings page. Each section saves on its own, from its footer. */
export function SettingsSection({ id, title, description, footer, children }: SettingsSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-4 rounded-xl border border-border bg-card">
      <div className="space-y-5 p-6">
        <div>
          <h2 id={headingId} className="text-body font-semibold text-foreground">
            {title}
          </h2>
          {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
        </div>
        {children}
      </div>
      {footer ? (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-6 py-4">{footer}</div>
      ) : null}
    </section>
  );
}

/** The footer's error line, read out when it appears. */
export function SectionError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mr-auto text-sm text-destructive-text">
      {message}
    </p>
  );
}

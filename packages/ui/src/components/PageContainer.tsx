import type { ReactNode } from 'react';
import { cn } from '../cn';

/** `list`: lists, boards and the dashboard. `form`: forms, settings and single-record pages. */
export type PageWidth = 'list' | 'form';

const WIDTHS: Record<PageWidth, string> = {
  list: 'max-w-screen-2xl',
  form: 'max-w-3xl',
};

interface PageContainerProps {
  width?: PageWidth;
  className?: string;
  children: ReactNode;
}

/** Page padding and content width, left-aligned the same way on every staff and admin page. */
export function PageContainer({ width = 'list', className, children }: PageContainerProps) {
  return <div className={cn('w-full min-w-0 space-y-6 p-4 sm:p-8', WIDTHS[width], className)}>{children}</div>;
}

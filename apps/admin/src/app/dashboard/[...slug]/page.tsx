import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const metadata: Metadata = { title: 'Page not found' };

/** Catches URLs under /dashboard that match no page, so `dashboard/not-found.tsx` renders inside the console. */
export default function UnknownDashboardPage() {
  notFound();
}

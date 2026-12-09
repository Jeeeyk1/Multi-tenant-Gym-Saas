import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Manrope, Inter, JetBrains_Mono } from 'next/font/google';
import { headers } from 'next/headers';
import { UIProviders } from '@/providers/ui-providers';
import '@gym-saas/ui/tokens.css';
import './globals.css';

// Headings and large numbers only; Inter carries all other text.
const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-heading',
  display: 'swap',
  weight: ['500', '700', '800'],
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
  weight: ['400', '500', '600'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  weight: ['400', '600'],
});

export const metadata: Metadata = {
  title: { default: 'FitOps', template: '%s · FitOps' },
  description: 'Run your gym: members, check-ins, renewals and community.',
};

const themeScript = `
(function(){try{
  var s=localStorage.getItem('theme');
  var d=window.matchMedia('(prefers-color-scheme:dark)').matches;
  if(s==='dark'||(s===null&&d))document.documentElement.classList.add('dark');
}catch{}})();
`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Set by middleware. Reading request headers also renders every page per request, which the
  // nonce needs (a prerendered page would carry no nonce and its scripts would be blocked).
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" className={`${manrope.variable} ${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Browsers hide nonce values from the DOM, so React 18 would report a mismatch. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <UIProviders>{children}</UIProviders>
      </body>
    </html>
  );
}

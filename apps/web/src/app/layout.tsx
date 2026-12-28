import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import { headers } from 'next/headers';
import { UIProviders } from '@/providers/ui-providers';
import '@gym-saas/ui/tokens.css';
import './globals.css';

// Manrope: headings and large numbers only; Inter carries all other text.
// Self-hosted from the @fontsource-variable packages (latin subset of each variable font), so builds
// never fetch Google Fonts. One face per weight, all from the same file, mirrors the @font-face rules
// next/font/google produced. Paths are relative to this file; pnpm links direct deps into the app.
const manrope = localFont({
  src: [
    { path: '../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', weight: '700', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--font-heading',
  display: 'swap',
});

const inter = localFont({
  src: [
    { path: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: [
    { path: '../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-mono',
  display: 'swap',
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

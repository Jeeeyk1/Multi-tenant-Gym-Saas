import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { connection } from 'next/server';
import '@gym-saas/ui/tokens.css';
import './globals.css';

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
  title: { default: 'VerSolutions console', template: '%s · VerSolutions console' },
  description: 'VerSolutions internal console for FitOps gyms, billing and support.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The CSP nonce (set by middleware) only reaches Next.js scripts on pages rendered per
  // request, so every page opts out of prerendering.
  await connection();
  return (
    <html lang="en" className={`${manrope.variable} ${inter.variable} ${jetbrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}

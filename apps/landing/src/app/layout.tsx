import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { BRAND_NAME } from '@/lib/brand';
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
  variable: '--font-display',
  display: 'swap',
});

const inter = localFont({
  src: [
    { path: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-ui',
  display: 'swap',
});

const jetBrainsMono = localFont({
  src: [
    { path: '../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-mono',
  display: 'swap',
});

const DESCRIPTION =
  "FitOps runs check-ins, renewals and member engagement, and gives your members an app with your gym's logo.";

const TITLE = `${BRAND_NAME} · Gym management software`;

export const metadata: Metadata = {
  // Set NEXT_PUBLIC_SITE_URL to the public domain in production (used for the Open Graph image URL).
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:9004'),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
    siteName: BRAND_NAME,
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${inter.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-volt focus:px-5 focus:py-3 focus:font-semibold focus:text-navy"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}

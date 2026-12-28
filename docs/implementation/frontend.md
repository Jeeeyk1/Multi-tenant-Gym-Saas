Refactor the entire app's theme and design system with the following specs:

COLORS:
- Background: #0F0F0F
- Surface/Cards: #1A1A1A
- Border: #2A2A2A
- Primary accent: #6EE7B7 (mint green)
- Secondary accent: #3B82F6 (electric blue)
- Alert/streak color: #FF6B35 (burn orange)
- Primary text: #FFFFFF
- Muted text: #888888

TYPOGRAPHY:
- Font: Inter (self-hosted with `next/font/local` from `@fontsource-variable/inter`; never fetched from Google Fonts at build time)
- Headings: font-weight 700, letter-spacing -0.03em
- Body: font-weight 400, line-height 1.6
- Labels/caps: font-weight 600, letter-spacing 0.1em, uppercase

BUTTONS:
- Primary: gradient background from #6EE7B7 to #3B82F6, text color #000, border-radius 10px
- Secondary: background #1E1E1E, border 1px solid #333, text white
- Ghost: transparent bg, border and text color #6EE7B7

CARDS:
- Background #1A1A1A, border 1px solid #2A2A2A, border-radius 16px, padding 24px
- Accent card variant: border-color #6EE7B7, gradient background from #0D2B22 to #0D1A2E

OVERALL FEEL:
- Clean, modern, tech-startup aesthetic
- Dark mode as default
- Consistent 8px spacing grid
- Subtle hover transitions: 150ms ease

Apply this system globally across all components, pages, and layouts.
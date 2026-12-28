# Progress — 2026-12-28 (enhancements)

## Self-hosted fonts: builds no longer fetch Google Fonts

The Deploy workflow's Docker builds failed in `next/font`
(`TypeError: Cannot read properties of null (reading '1') at nextFontGoogleFontLoader`, Next 15.5.29): Next
couldn't parse the CSS Google Fonts returned. Any build that fetched Google Fonts could fail the same way.

### Completed

- web, admin and landing root layouts use `next/font/local` instead of `next/font/google`. The font files come from
  `@fontsource-variable/inter`, `@fontsource-variable/manrope` and `@fontsource-variable/jetbrains-mono` (the latin
  subset of each variable font). The CSS variables, weights, `display: 'swap'` and the `className` wiring are the
  same as before.
- The landing Open Graph image (`opengraph-image.tsx`) fetched Manrope from Google Fonts at build time too. With
  Google unreachable that build failed (`No fonts are loaded`: the "falls back to the default font" comment was
  wrong, satori needs at least one font). It now reads the static Manrope 500/800 WOFF files from
  `@fontsource/manrope`, and a missing file fails the build.
- Docs: `docs/deployment/infrastructure-security.md` (font-src note) and `docs/implementation/frontend.md`.

### Decisions made

- **Reference the files in `node_modules`, don't copy them.** `next/font/local` resolves `src` paths relative to the
  layout (it adds `./` to bare specifiers, so `@fontsource-variable/...` doesn't work), so the paths are
  `../../node_modules/@fontsource-variable/<font>/files/<font>-latin-wght-normal.woff2`. pnpm always links an app's
  direct dependencies into the app's own `node_modules`, locally and in the Docker build. No font binaries in git,
  and upgrades are a version bump.
- **One `@font-face` per weight, all from the same variable file.** That is what Google's CSS returned (separate
  faces for 500, 700 and 800 pointing at one variable file), so weight matching is unchanged: a weight that wasn't
  requested before still resolves to the nearest listed face.
- **Pinned to the 5.3.x releases, not 6.0.x.** 6.0.0/6.0.1 were published on 25 and 27 December, 1 to 3 days ago. The
  5.3.x versions were published on 6 and 12 December.
- The `@font-face` family names are now the layout's variable names (`inter`, `manrope`, `jetbrainsMono`) instead
  of `Inter`, `Manrope` and `JetBrains Mono`. Nothing in the CSS uses the literal family names (everything goes
  through the CSS variables), so this doesn't change what's rendered.

### Checks

- Builds with all outbound network blocked (`sandbox-exec`, deny outbound except localhost): web, admin and landing
  pass. Control: the old admin layout fails the same way under that sandbox (`Failed to fetch Inter from Google
  Fonts`), so the block works. No `next/font/google` import remains, and no built output refers to Google Fonts
  (the only hits are Next's own unused loader files traced into `standalone/`).
- Docker: `apps/admin/Dockerfile` and `apps/web/Dockerfile` built for linux/arm64 with the deploy workflow's context
  and build args. The fonts are in the image's `.next/static/media`. Images removed afterwards.
- Visual (Playwright, production builds, 1440 and 390 px; web sign-in, admin login, landing home): the rendered
  fonts are the same before and after (Chrome's platform fonts for body, headings and mono). Pixel diffs: admin 0
  pixels, web 24 pixels (the `→` glyph in "Continue", a slightly newer Inter build), landing identical down to the
  pricing section, which differed only because the API served plans for one build and not the other. The OG image
  is identical apart from 6 anti-aliasing pixels.
- CSP: `font-src 'self' data:` is on all three apps' responses; the fonts load from `/_next/static/media` with no
  console errors and no requests to Google.
- Lint and typecheck: web, admin, landing clean.
- Lockfile: only additions (the four packages); the `apps/mobile` importer section is unchanged.

### Security review

Supply chain: four packages from the Fontsource project (`github.com/fontsource/font-files`, the same maintainers
on all four), OFL-1.1, no dependencies and no install scripts. They hold only font files, CSS and metadata, and the
apps only read the font files at build time; no package code runs. Versions are pinned exactly in each app's
`package.json`, the lockfile integrity hashes match the registry, and the fresh 6.0.x releases were skipped. No
new network calls: the change removes the build-time requests to fonts.googleapis.com and fonts.gstatic.com
(layouts and the OG image), and the browser loads fonts only from the app's own origin, as the CSP already
requires. No routes, auth, or data handling changed.

### Files created or modified

- `apps/web/src/app/layout.tsx`, `apps/admin/src/app/layout.tsx`, `apps/landing/src/app/layout.tsx`
- `apps/landing/src/app/opengraph-image.tsx`
- `apps/web/package.json`, `apps/admin/package.json`, `apps/landing/package.json`, `pnpm-lock.yaml`
- `docs/deployment/infrastructure-security.md`, `docs/implementation/frontend.md`
- `docs/progress/2026-12-28-enhancements.md`

### Not done

- The Deploy workflow itself hasn't run on this branch; the local Docker builds are the evidence it will pass.
  amd64 images weren't built locally.
- Not changed: `apps/admin/Dockerfile` copies `apps/admin/package.json` twice and never copies
  `apps/web/package.json`. It doesn't break the build (`--filter "@gym-saas/admin..."`).

### Next session

- Push `fix/bundled-fonts`, open the PR into `develop`, and watch the Deploy workflow's web and admin builds.
- Later font upgrades: bump all three apps together and repeat the before/after screenshot check.

# UX review: staff web portal and admin console (2026-12-15)

## Pass 1

### Summary

- **Build:** `2f8e824` on `ux/web-review` (latest develop). Next.js dev servers: portal on 9002, admin on 9003, API
  on 9001.
- **Browser:** Playwright 1.65, Chromium. Four viewports: desktop 1440 × 900, laptop 1280 × 800, tablet 834 × 1112
  and phone 390 × 844. Light and dark mode (set through the `theme` key in `localStorage`, as the sidebar toggle does).
- **Accounts:** fixture owner, staff and trainer in gym `DEVGYM`, signed in through the real sign-in form. Default
  FitOps theme, gym logo set, 26 members, 42 check-ins.
- **Scope:** sign-in, every page in the staff navigation, member detail, the register form, ⌘K, the check-in dialog,
  the create and edit dialogs (opened, never submitted), empty states and the 404. Admin console: sign-in page only
  (see "Not checked").
- **Method:** full-page screenshots of every page, at every viewport, in both themes (283 shots). `page.evaluate`
  measured overflow, target sizes, accessible names, text contrast, headings and table widths, and keyboard runs
  covered focus order, the drawer and the palette. Scripts and data: `.qa-output/web-ux/` (`capture.mjs`,
  `interact*.mjs`, `data/*.json`).
- **Screenshots:** `.qa-output/web-ux/shots/` (gitignored), cited by file name. The pattern is
  `<role>-<page>-<viewport>-<theme>.png`; `i-*.png` are interaction states.

The "N" bubble at the bottom left of every screenshot is the Next.js dev indicator. It only appears in development,
so it isn't a finding.

**The 5 changes that would help staff most, in order**

1. **Make the icons render (UXW-001, UXW-003).** Every outline icon in the portal draws as a solid blob or doesn't
   draw at all. Stroke-only icons like search, add and menu vanish. On phone and tablet the top bar becomes three
   empty boxes, and "Check in member" is a blank blue square. One fix in the shared `Icon`.
2. **Restore button text colour (UXW-002).** Every medium-size kit button loses its text colour. "Register member"
   and the primary button in every dialog show dark navy on blue (2.3:1), or pale text on pale blue in dark mode
   (1.7:1). One fix in `cn`.
3. **One page header, from the kit (UXW-004, UXW-010).** Page titles are 20, 24, 30 or 32 px and start at three
   different x positions. Content is 672, 768 or 1184 px wide. Back links come in three layouts. Only 2 of 19 pages
   use the kit's `PageHeader`.
4. **Make narrow widths work for the front desk (UXW-006, UXW-007).** Announcements and Settings scroll sideways on
   a phone. The members list grows to 5,957 px of unlabelled cards. Only the 16 px tall name is clickable, though
   the whole row highlights on hover.
5. **Turn Renewals into a to-do list (UXW-021, Question 1).** The dashboard counts "Expiring in 7 days", but
   Renewals only lists past renewals. It has no search and no way to renew from the page.

**Counts by impact:** high 5 · medium 14 · low 11 (30 findings).

---

### Findings

#### App-wide

**UXW-001 · Icons draw as solid blobs or not at all · high · S**
- **Seen:**
  - The sidebar icons are filled silhouettes. Check-ins is a plain square, Plans a filled page, and Renewals,
    Billing, Chat, Leaderboard and Staff are blobs with no detail.
  - The search icon in the top bar is a grey dot.
  - The add icons in "Register member" and "Check in member" don't render, so each label sits off-centre next to an
    empty gap.
  - In the collapsed sidebar the blobs are the only navigation, and they can't be told apart.
- **Cause:** `packages/ui` `Icon` draws the Ionicons data URL as a CSS mask. Ionicons 7 outline glyphs set fill and
  stroke through CSS classes (`class='ionicon-fill-none ionicon-stroke-width'`), not attributes. Inside a mask those
  classes never apply, so closed paths fill solid and open paths (search, add, menu, chevrons) draw nothing. The
  admin console uses the same `Icon`.
- **Why it matters:** icons carry the navigation in the collapsed sidebar and the whole top bar on small screens.
  They also make the product look broken at first glance.
- **Recommendation:** in `Icon`, rewrite the SVG before building the mask: replace the two classes with
  `fill='none' stroke='#000' stroke-width='32' stroke-linecap='round' stroke-linejoin='round'`. Memoise the result
  per icon. Alternatively, inline the SVG with `currentColor`. Add a visual test that renders `searchOutline`,
  `addOutline` and `menuOutline` and checks that pixels are drawn.
- **Screenshots:** `owner-dashboard-desktop-light.png`, `owner-dashboard-members-desktop-light.png`,
  `i-sidebar-collapsed.png`, `owner-dashboard-phone-light.png`.

**UXW-002 · Medium kit buttons lose their text colour · high · S**
- **Seen:**
  - The "Register member" label is navy `#0A2540` on primary blue: 2.32:1. In dark mode it is `#F5F7FA` on
    `#93C5FD`: 1.68:1.
  - The same happens on every `md` primary button: "Create plan", "Confirm renewal", "Send invite", "Publish",
    "Create channel".
- **Cause:** `cn()` is plain `twMerge`. It reads the custom font-size class `text-label` (from `SIZES.md`) as a text
  colour, so it drops `text-primary-foreground`. Checked: `twMerge('bg-primary text-primary-foreground …',
  'h-control px-4 text-label gap-2')` returns no colour class. The `sm` size uses `text-sm`, which twMerge knows, so
  `sm` buttons look right.
- **Recommendation:** build `cn` with `extendTailwindMerge` and register the preset's custom font sizes (`label`,
  `body`, `heading`, `eyebrow`, and any others in `tailwind-preset.js`) in the `font-size` group. Add a unit test
  asserting that `buttonClasses('primary','md')` contains `text-primary-foreground`.
- **Screenshots:** `owner-dashboard-members-desktop-light.png`, `owner-dashboard-members-desktop-dark.png`,
  `i-plan-modal.png`, `i-renew-dialog.png`, `i-invite-staff.png`.

**UXW-003 · Phone and tablet top bar: three blank buttons · high · S**
- **Seen:** below 1024 px the top bar has an "Open menu" button (36 × 36), a search button (42 × 36) and "Check in
  member" (42 × 36). After UXW-001, all three are empty boxes. Check in, the front desk's main action, is a blank
  blue square.
- **Why it matters:** on a tablet at the front desk, the main action can't be found.
- **Recommendation:**
  - After fixing UXW-001, keep a visible short label on the check-in button at every width: icon + "Check in".
  - Make the three buttons 44 × 44 (`h-control`).
  - Keep the page title, but let it truncate before the actions do.
- **Screenshots:** `owner-dashboard-phone-light.png`, `owner-dashboard-tablet-light.png`, `i-phone-drawer.png`.

**UXW-004 · Five page header patterns · medium · M**
- **Seen (desktop, measured):**

  | Page | h1 size | h1 x | Content width | Back link |
  |---|---|---|---|---|
  | Members, Check-ins, Dashboard | 32 px / 800 | 288 | 1184 | — |
  | Renewals, Badges, Plans, Staff | 30 px / 700 | 288 | 1184 (Badges 768) | — |
  | Chat | 24 px | 288 | full, no padding | — |
  | Settings | 24 px | 280 | 768 | — |
  | AI assistant | 20 px / 600 | 280 | full | — |
  | Billing | 24 px | 544 (centred) | 672 | — |
  | Member detail | 24 px | 372 | 672 | Blue "← Members" above |
  | Register member | 30 px | 288 | 1184 | Grey "← Members" above |
  | Leaderboard config | 30 px | 401 | 1184 | Grey, inline left of the title |

  The main action moves around too. It sits in the header on Members, Leaderboard and Chat, on a row under the
  description on Plans, Staff and Announcements, inside a section on Badges, and at the top of a long list on
  Leaderboard config.
- **Why it matters:** staff switch pages all day. When the title and main action move, every page has to be
  relearned.
- **Recommendation:**
  - Use the kit `PageHeader` on every page. Add a `back` prop that renders a 44 pt tall "← Parent" link above the
    title in `link` colour.
  - Put the main action in `actions`. Put counts like "3 active · 0 inactive" in `description`.
  - Use two content widths: `max-w-none` for lists and `max-w-3xl` for forms and detail, always left-aligned at
    the same padding (`p-4 sm:p-8`).
  - Chat and the AI assistant can stay full-bleed below the header, but the header itself should match.
- **Screenshots:** `owner-dashboard-members-desktop-light.png`, `owner-dashboard-billing-desktop-light.png`,
  `owner-dashboard-insights-desktop-light.png`, `owner-dashboard-leaderboard-config-desktop-light.png`,
  `owner-dashboard-member-detail-desktop-light.png`, `owner-dashboard-plans-desktop-light.png`.

**UXW-005 · Placeholders look like entered values · medium · S**
- **Seen:** placeholders use `--muted` (`#475569`, 7.6:1 on white), close to real text. Examples:
  - On sign-in, the password field shows "••••••••" as a placeholder, so it looks pre-filled.
  - Register member shows "Jane Doe", "jane@example.com" and "+63 912 345 6789".
  - Settings shows "https://facebook.com/yourgym".
  - The plan and renewal dialogs show "0.00", which looks like a real price.
- **Why it matters:** staff skip fields they think are filled. A "0.00" amount may get submitted.
- **Recommendation:**
  - Add a `--placeholder` token at about 4.6:1: `#64748B` (`--disabled-fg`) in light mode, `#93A4BA` in dark.
  - Remove the password placeholder.
  - Prefix examples with "e.g." (as the plan dialog already does).
  - Leave number fields empty instead of "0.00".
- **Screenshots:** `anon-DEVGYM-login-desktop-light.png`, `owner-dashboard-members-new-desktop-light.png`,
  `i-renew-dialog.png`, `owner-dashboard-settings-desktop-light.png`.

**UXW-006 · Pages scroll sideways on a phone · high · S**
- **Seen at 390 px:**
  - Announcements: `main` is 564 px wide. The status tabs and "New announcement" sit on one row that doesn't wrap.
  - Settings: 515 px. The opening-hours rows (day, switch, two time inputs) don't wrap.
  - Renewals: the 7-column table is 596 px, inside a scrolling card. "Dev Member" and "MBR-DEV001" break over 2 to
    3 lines.
  - Members and Check-ins avoid this by switching to cards (see UXW-007). Renewals and Leaderboard keep a table,
    so narrow layouts follow two different strategies.
- **Recommendation:**
  - Let the toolbar wrap (`flex-wrap`), and make the status tabs scroll horizontally on their own.
  - Stack the opening-hours rows below 640 px: day + switch on the first line, times on the second.
  - Pick one narrow-width list pattern (the card in UXW-007) and use it for Renewals and Leaderboard too.
  - Add a check to the e2e smoke test that `main.scrollWidth <= main.clientWidth` at 390 px for every page.
- **Screenshots:** `owner-dashboard-announcements-phone-light.png`, `owner-dashboard-settings-phone-light.png`,
  `owner-dashboard-renewals-phone-light.png`.

**UXW-007 · Lists: small click area, no column semantics, tall phone cards · medium · M**
- **Seen:**
  - Members and Check-ins are `<ul>` lists with a visual header row. Screen readers get no column headers.
  - On desktop the whole row turns grey on hover, but only the name is a link (72 × 16 px for "Dev Trainer"). The
    row's ⋮ menu (32 × 32) holds a single item, "View member", which does the same thing.
  - At 390 px each member becomes a 220 px card. The fields have no labels: an email, "Monthly Plan" and a bare
    date. The ⋮ sits alone on its own line. 25 members make a 5,957 px page.
  - Check-in history repeats the avatar, name and number on every row, and durations read "0m".
- **Recommendation:**
  - Make the whole row the link (a stretched link on the name, `after:absolute after:inset-0`), and drop the ⋮
    while it only offers "View member".
  - Use real `<table>` markup from `md` up, or `role="table"` / `row` / `columnheader` on the grid.
  - Phone card, 2 lines and about 64 px:
    - line 1: name + status pill;
    - line 2: "Monthly Plan · Expires Feb 24, 2027" in `text-sm text-muted`.
  - Show the membership number only in search results and on the detail page.
- **Screenshots:** `owner-dashboard-members-phone-light.png`, `i-members-row-menu.png`,
  `owner-dashboard-check-ins-desktop-light.png`.

**UXW-008 · Keyboard: no skip link; the drawer traps nothing and won't close · medium · S**
- **Seen:**
  - Focus rings are visible and consistent: a 2 px `focus-ring` on nav links and kit buttons.
  - There is no skip link, so the first Tab stops are the 13 nav links, Dark mode, Sign out and the collapse
    button. Content starts after about 18 stops.
  - Phone drawer: when it opens, focus stays on "Open menu" behind the scrim. The drawer has no close button, and
    Escape doesn't close it.
  - Sign-in: the "Show" password toggle has `tabIndex={-1}`, so keyboard users can't reach it. The inputs use a
    1 px `focus:ring-1` where the kit uses 2 px.
- **Recommendation:**
  - Add a "Skip to content" link as the first focusable element, targeting `<main id="main">`.
  - Drawer: move focus to the first nav link on open, close on Escape, add a 44 × 44 close button, and return focus
    to "Open menu" on close. The kit `Dialog` may already do this.
  - Make "Show" a normal button with `aria-pressed` and the label "Show password".
  - Use the kit `Field` on sign-in.
- **Screenshots:** `i-focus-dashboard.png`, `i-phone-drawer.png`, `i-login-email-focus.png`.

**UXW-009 · Settings fields, chat and AI inputs have no accessible names · medium · S**
- **Seen:** 20 controls on Settings have no programmatic label: both colour pickers and hex fields, Email, Phone,
  Description, the Facebook and Instagram URLs, and the 14 opening-hours time inputs. The visible labels are not
  tied to the inputs. The chat composer and the AI assistant textarea rely on their placeholders only.
- **Recommendation:**
  - Use the kit `Field` (used in 1 file today) for every Settings input.
  - Give each time input a label, e.g. "Sunday opening time".
  - Add `aria-label="Message"` to the chat composer and `aria-label="Question"` to the AI textarea.
- **Screenshots:** `owner-dashboard-settings-desktop-light.png`, `owner-dashboard-chat-desktop-light.png`.

**UXW-010 · Empty states and the kit, used unevenly · medium · M**
- **Seen:**
  - Kit adoption across `apps/web`:
    - `PageHeader`: 2 pages;
    - `Field`: 1 file;
    - `Skeleton`: only `loading.tsx`;
    - `EmptyState`: 7 places.
  - The empty states come in four looks:
    - an icon tile + title + text in a card (Dashboard, Check-ins);
    - a bare icon + title with no card (Reports, Join requests);
    - one line of text in a card (Leaderboard, member Badges, Renewal history);
    - text in a card with no action at all (Badges → Lift ladders: "Add lifts to the leaderboard to give them a
      ladder.").
  - The leaderboard empty state offers "Go to Configure →", a text link 20 px tall.
- **Recommendation:** use `EmptyState` everywhere: icon tile, title, one line, and an optional action button. For
  example, Lift ladders → "Choose leaderboard lifts" (secondary button), and Leaderboard → "Choose lifts".
- **Screenshots:** `owner-dashboard-chat-reports-desktop-light.png`, `owner-dashboard-leaderboard-desktop-light.png`,
  `owner-dashboard-badges-desktop-light.png`, `owner-dashboard-check-ins-desktop-light.png`.

**UXW-011 · Money, dates and times formatted several ways · low · S**
- **Seen:**
  - Money: "₱1500" (plans, renewals, register) next to "₱1,299.00" (billing).
  - Times: "03:41 PM" and "01:51 PM" (announcements, chat) next to "4:42 PM" (check-ins).
  - Dates: "Nov 26, 2027" (list) next to "November 26, 2027" (detail).
  - Durations: "0m", "15m".
- **Recommendation:**
  - Put one set of formatters in `packages/utils`, shared with mobile (UX-019 asks for the same):
    - money: "₱1,500";
    - times: "4:42 PM";
    - dates: "Nov 26, 2027" everywhere, with the year left out for dates in the current year in lists;
    - durations: "1 h 5 min", with "Under 1 min" instead of "0m".
- **Screenshots:** `owner-dashboard-plans-desktop-light.png`, `owner-dashboard-billing-desktop-light.png`,
  `owner-dashboard-chat-desktop-light.png`.

**UXW-012 · No feedback during slow navigation · medium · S**
- **Seen:** with the Renewals route slowed to 2.5 s, clicking the link kept the old page on screen. The sidebar
  showed only a hover tint, and no skeleton or progress appeared. `dashboard/loading.tsx` exists but didn't show
  during client navigation.
- **Why it matters:** on gym Wi-Fi, staff click again or assume the click failed.
- **Recommendation:** show a 2 px progress bar under the top bar while a navigation is pending (`useLinkStatus` or a
  router-events hook), and mark the clicked nav item as active right away. Add `loading.tsx` to the slow list
  routes (members, check-ins) with `Skeleton` rows that match the list layout.
- **Screenshot:** `i-loading-renewals.png`.

**UXW-013 · Not-found pages leave the app · medium · S**
- **Seen:** an unknown path and a member id that doesn't exist both show Next's default "404 | This page could not
  be found." on white, with no sidebar, no brand and no way back.
- **Recommendation:**
  - Add `app/dashboard/not-found.tsx` inside the shell, using `EmptyState`: "Page not found" with a "Go to
    dashboard" button.
  - On member detail, `notFound()` should render "Member not found. They may have been removed." with a "Back to
    members" button.
  - Add a root `not-found.tsx` with the FitOps lockup.
- **Screenshots:** `i-page-404.png`, `i-member-not-found.png`.

**UXW-014 · Dark mode: good overall; small gaps · low · S**
- **Seen:**
  - Dark mode is consistent: surfaces, borders, pills and the chart all switch. No text failed contrast in dark
    except UXW-002.
  - Gaps:
    - Once toggled, the theme never follows the system again.
    - The toggle has no state for assistive tech: no `aria-pressed`, and its label changes instead.
    - The gym's dark wordmark logo almost disappears on the dark sidebar and Settings tiles.
    - The admin console ignores dark mode entirely.
- **Recommendation:**
  - Replace the toggle with a 3-way segmented control: System / Light / Dark, defaulting to System, in the account
    area. This matches UX-021 for mobile.
  - Give logo tiles a white `surface` background in both themes.
- **Screenshots:** `owner-dashboard-desktop-dark.png`, `owner-dashboard-settings-desktop-dark.png`,
  `admin-login-desktop-dark.png`.

**UXW-015 · Copy: case, jargon and names that don't match the nav · low · S**
- **Seen:**
  - "Check-ins Trend" is in title case.
  - Nav and page names differ: nav "Chat" vs title "Community chat"; nav "Plans" vs "Membership plans".
  - "Leaderboard config" and "Toggle which exercises appear…" use jargon.
  - "(Epley formula)" is shown to gym staff.
  - "Gym community channels · staff moderation enabled" is a status line, not a description.
  - A 📌 emoji stands in for an icon in the announcements table.
- **Recommendation:**
  - Use "Check-ins this week".
  - Make the page title match the nav label (Chat, Plans).
  - Rename "Leaderboard config" to "Leaderboard lifts", with the description "Choose which lifts appear on the
    leaderboard".
  - Use "Best lifts, ranked by estimated one-rep max".
  - Replace the emoji with `pinOutline` and a "Pinned" label.

#### Dashboard

**UXW-016 · Stat cards don't lead anywhere; chart unnamed · medium · S**
- **Seen:**
  - The greeting reads "Good evening, · Tuesday, December 15": the name is missing (see bugs).
  - The four stat cards are not links. "Expiring in 7 days" has no way to act on it.
  - The chart's 7d / 30d control works.
  - The Recharts SVG is focusable (`role="application"`, `tabindex=0`) with no name.
  - Section labels are 12 to 13 px `h2`s, smaller than the card text under them.
- **Recommendation:**
  - Make each card a link:
    - In the gym now → Check-ins;
    - Check-ins today → Check-ins filtered to Today;
    - Expiring in 7 days → Renewals "Due" (Question 1);
    - Members → Members.
  - Give the chart `aria-label="Check-ins per day, last 7 days"` with a visually hidden summary table, and remove
    `tabindex`.
  - Use the `h3` / `title` size (15 to 16 px semibold) for section headings.
- **Screenshots:** `owner-dashboard-desktop-light.png`, `staff-dashboard-desktop-light.png`.

#### Members

**UXW-017 · Member detail: half-empty page and three equal-weight actions · medium · S**
- **Seen:**
  - At 1440 px the detail column is 672 px, so the right half of the page is empty.
  - The actions card has a filled blue "Renew membership", an amber outline "Suspend" and a filled red "Remove
    member". The red button is as loud as the primary one.
  - At 390 px "Remove member" wraps onto its own line.
  - The page shows no check-in history and offers no "Check in" for this member, though that is what front-desk
    staff open it for.
- **Recommendation:**
  - Use two columns from `lg`: profile and membership on the left; check-ins, badges and renewals on the right.
  - In the header put "Check in" (primary) and "Renew" (secondary), with Suspend and Remove in a ⋮ menu. Remove
    uses `danger-soft` and the existing confirm.
  - Add a "Recent check-ins" list (last 10).
- **Screenshots:** `owner-dashboard-member-detail-desktop-light.png`, `owner-dashboard-member-detail-phone-light.png`.

**UXW-018 · Register form starts on the uncommon path · low · S**
- **Seen:**
  - "Membership plan" defaults to "— No plan (set expiry manually) —", so a required "Expiry date" (native
    "mm/dd/yyyy") is shown even though most members join on a plan.
  - The right column repeats the plan list as read-only cards, plus notes.
- **Recommendation:**
  - Default to the first active plan.
  - Show the computed expiry as text ("Expires Jan 14, 2027") and reveal the date field only for "No plan".
  - Replace the notes card with one helper line under Email ("We'll email them a link to set up the app").
- **Screenshot:** `owner-dashboard-members-new-desktop-light.png`.

**UXW-019 · Renew dialog: amount not filled from the plan; free-text payment method · medium · S**
- **Seen:**
  - With "Monthly Plan · 30d · ₱1500" selected, "Amount paid" shows "0.00".
  - "Payment method" is free text ("Cash, GCash, card…").
- **Why it matters:** wrong amounts and inconsistent method names make the revenue numbers the AI assistant reports
  unreliable.
- **Recommendation:**
  - Prefill the amount from the plan, still editable.
  - Make the method a segmented control: Cash / GCash / Card / Other, where Other reveals a text field.
- **Screenshot:** `i-renew-dialog.png`.

#### Check-ins

**UXW-020 · Check-ins: the empty "In the gym now" card takes the top · low · S**
- **Seen:** with no one in the gym, a 170 px empty card sits above the history. The card's text points to "Check in
  member at the top". The check-in dialog itself is good: it focuses search and lists members with their status.
- **Recommendation:** when nobody is in, collapse the card to one row ("No one is in right now") so history moves
  up. Put a "Check in member" button in the page header as well as the top bar.
- **Screenshots:** `owner-dashboard-check-ins-desktop-light.png`, `i-checkin-dialog.png`.

#### Renewals

**UXW-021 · Renewals lists the past, not what's due · high · M**
- **Seen:** the page is "Recent membership renewals · 1 shown": a 7-column log with no search, no filters and no
  renew action. The dashboard says how many memberships are expiring, and the nav search words for Renewals are
  "expiring due", but nothing lists those members.
- **Why it matters:** following up on expiring members is the main revenue task for a small gym. Today staff would
  have to scan the members list by date.
- **Recommendation:** see Question 1. In short: a "Due" tab by default (expiring in the next 14 days and expired in
  the last 30), sorted by date, with a "Renew" button per row that opens the existing dialog. Keep the log as a
  "History" tab.
- **Screenshots:** `owner-dashboard-renewals-desktop-light.png`, `owner-dashboard-desktop-light.png`.

#### Plans and billing

**UXW-022 · Plans: lone card and an amber Deactivate · low · S**
- **Seen:**
  - One plan is a 360 px card on an empty page.
  - "Edit" and "Deactivate" are the same width, and Deactivate is amber.
  - Billing is a centred 672 px column, unlike every other page (UXW-004).
- **Recommendation:**
  - Use a list for plans (name, duration, price, active members), with Edit as the row action and Deactivate in ⋮.
  - Keep amber for warning states, not for actions.
- **Screenshots:** `owner-dashboard-plans-desktop-light.png`, `owner-dashboard-billing-desktop-light.png`.

#### Announcements

**UXW-023 · Announcements: "Expired" isn't a filter; dense schedule column · low · S**
- **Seen:**
  - The only announcement has the status "Expired", but the filters are All / Published / Scheduled / Draft /
    Archived, so it appears only under All.
  - Only All shows a count, a white "1" on blue at 12 px (4.1:1).
  - The Schedule column has two lines of timestamps.
  - The new-announcement dialog uses native datetime inputs, labelled "Publish at (leave blank to publish now)".
- **Recommendation:**
  - Add an "Expired" filter, or fold expired posts into Archived. Show counts on every filter, or on none.
  - Show one line per row: "Published Jun 6 · ended Jun 13".
  - In the dialog, use "When" with a radio "Now / Later" that reveals the date fields.
- **Screenshots:** `owner-dashboard-announcements-desktop-light.png`, `i-announcement-modal.png`.

#### Chat and moderation

**UXW-024 · Moderation queues hide their counts · medium · S**
- **Seen:**
  - "Join requests" and "Reports" are plain secondary buttons with no count, so staff only learn about waiting
    reports by opening the page.
  - On a phone the channel list stacks above the conversation.
  - Staff messages show no name or "Staff" tag.
  - Badge icons next to names are 20 × 28 buttons with no visible meaning.
  - Chat times have leading zeros (UXW-011).
- **Recommendation:**
  - Show counts in the buttons ("Reports · 2"), and a dot on the Chat nav item when anything is waiting.
  - On phones, show the channel list and the conversation as two views with a back button.
  - Label staff messages "Dev Manager · Staff".
  - Give badge icons a tooltip, and make them 24 × 24 minimum.
- **Screenshots:** `owner-dashboard-chat-desktop-light.png`, `owner-dashboard-chat-phone-light.png`.

#### Leaderboard and badges

**UXW-025 · Leaderboard lifts: Save is far from the toggles · low · S**
- **Seen:**
  - "Save changes" sits at the top. The 20 switches run down to y ≈ 1,400 px, and nothing shows unsaved changes.
  - The switches are 36 × 20 px, and the off state is a thin outline.
  - The back link sits inline, to the left of the title.
- **Recommendation:**
  - Use a sticky footer bar that appears once something changes ("3 changes · Discard · Save").
  - Make the whole row toggle the switch (row height 48 px).
  - Use the `PageHeader` back link (UXW-004).
- **Screenshots:** `owner-dashboard-leaderboard-config-desktop-light.png`, `owner-dashboard-badges-desktop-light.png`.

#### Settings

**UXW-026 · Settings: three save models on one long page · medium · M**
- **Seen:**
  - Branding, Contact info and Social links share one "Save changes" button that floats between cards. Opening
    hours has its own "Save hours". Team permissions saves on toggle.
  - Cards are 612 or 655 px wide.
  - All seven days read "Open" with empty times (--:--).
  - The page is about 2,200 px long and has no section navigation.
- **Recommendation:**
  - Split the page into sections with a left sub-nav or tabs: Profile, Branding, Hours, Team permissions.
  - Give each section its own save in a card footer, or use one sticky "unsaved changes" bar for the whole page.
    Don't mix the two.
  - In each hours row, make the switch mean "Closed / Open" and disable the times when closed. Flag "Open with no
    hours" as an inline error.
- **Screenshots:** `owner-dashboard-settings-desktop-light.png`, `owner-dashboard-settings-phone-light.png`.

#### AI assistant

**UXW-027 · AI assistant: two quotas in one line · low · S**
- **Seen:** "0 of 40 questions today · 0% of this month's allowance". Two limits, one shown as a count and one as a
  percentage, next to a progress bar that covers only one of them. The header uses its own smaller style (20 px,
  x = 280).
- **Recommendation:** show the limit staff will hit first, as "40 questions left today". Show the monthly allowance
  only after 80%. Use `PageHeader`.
- **Screenshot:** `owner-dashboard-insights-desktop-light.png`.

#### Sign-in and roles

**UXW-028 · Sign-in: unknown codes get a sign-in form; the gym takes second place · medium · S**
- **Seen:**
  - `/NOPE123/login` shows the full sign-in form with "NOPE123" under the title. The entry page correctly says
    "Code not found" for the same code.
  - The page title is "Sign in to FitOps", with the gym name in small grey text below it. The gym logo isn't used.
  - The password placeholder dots and the unreachable Show button are covered in UXW-005 and UXW-008.
- **Recommendation:**
  - For an unknown code, render the entry page's "Code not found" state with "Change code".
  - Lead with the gym: logo (or initial tile), "Sign in to Dev Gym", and "FitOps" as the small lockup.
- **Screenshots:** `anon-NOPE123-login-desktop-light.png`, `anon-DEVGYM-login-desktop-light.png`,
  `i-entry-bad-code.png`.

**UXW-029 · Staff role: pages they can't open redirect silently · low · S**
- **Seen:**
  - Staff see a shorter nav (no Billing, Staff or Settings) and a dashboard without the trend chart or "Check-ins
    today". That fits the role.
  - Opening `/dashboard/settings` directly lands on the dashboard with no message.
  - The trainer's "Trainers use the mobile app" page is clear.
- **Recommendation:** show a toast after the redirect: "Settings are for owners. Ask your gym owner for access."
- **Screenshots:** `staff-dashboard-desktop-light.png`, `trainer-DEVGYM-not-staff-as-trainer-desktop-light.png`.

#### Admin console

**UXW-030 · Admin sign-in: placeholder logo; banner wraps on phones · low · S**
- **Seen:**
  - The VerSolutions logo is a placeholder circle reading "LOGO" (8 px text at 2.4:1).
  - At 390 px the "INTERNAL · VERSOLUTIONS CONSOLE · DEVELOPMENT" banner wraps onto two lines.
  - Dark mode is ignored (UXW-014).
  - The form is otherwise clean, with labelled fields.
- **Recommendation:** swap in the real mark, or drop the circle. Shorten the banner to "Internal · Development" below
  640 px.
- **Screenshots:** `admin-login-desktop-light.png`, `admin-login-phone-light.png`.

---

### Bigger questions for the product owner

#### Question 1: Should Renewals be a work queue rather than a log?

**Recommendation: yes. Open on "Due", and keep the log as "History".**

- **Today:** the dashboard counts expiring memberships, but nothing lists them. Renewals shows past payments only,
  with no way to renew from the page (UXW-021).
- **Proposed:**
  - **Due** (default): members expiring in the next 14 days or expired in the last 30. Columns: name, plan, expiry
    ("in 3 days" or "expired 5 days ago"), last visit, and a Renew button. Filters: This week / 14 days / Expired.
  - **History:** today's table, plus search and a date range.
  - The dashboard card "Expiring in 7 days" links to Due.
- **Trade-off:** one more API query (members by expiry window), which may already exist for the dashboard count. It
  turns the page from a record into the place where revenue gets kept.

#### Question 2: Should ⌘K find members?

**Recommendation: yes. Members first, then pages and actions.**

- **Today:** ⌘K is a well-built combobox (`role="combobox"`, arrow keys, empty state), but it only searches the 13
  pages. "Bea Test" returns "No results".
- **Why:** looking up a member is the front desk's most frequent task. Today it takes three steps: Members, type,
  click the name.
- **Proposed:** typing 2+ characters searches members by name, number or email (the check-in dialog already has this
  query). Each result offers "Open" and "Check in". Add actions such as "Register member" and "New announcement".
- **Trade-off:** a debounced API call from the palette, and permission checks on actions. Low risk, high daily
  value.

#### Question 3: How much of the portal must work on a phone?

**Recommendation: tablet is first-class. On a phone, support the front-desk tasks only.**

- **Today:** every page renders at 390 px, but two overflow (UXW-006), and lists and settings are long and awkward.
- **Proposed:**
  - **Fully supported on phone and tablet:** Dashboard, Check-ins and the check-in dialog, Members (list, detail,
    register), Renewals, Chat moderation.
  - **Desktop-first, readable on tablet:** Settings, Leaderboard lifts, Badges, Plans, Staff, Billing.
- **Trade-off:** clear scope keeps the narrow-width work small. Trainers and owners on the go already have the
  mobile app's staff tabs.

#### Question 4: Should member detail be the hub for one member?

**Recommendation: yes, in two columns, with check-ins and a Check in button (UXW-017).** Staff open a member to answer
"are they paid up, when did they last come, can they come in now". Today the page answers only the first question.

---

### Functional bugs noticed (for the QA agents)

- **Icons:** every Ionicons outline glyph renders filled or blank in the portal and the admin console. Cause in
  UXW-001 (`packages/ui` `Icon`).
- **Buttons:** `md` kit buttons lose their text colour because `twMerge` drops `text-primary-foreground` next to
  `text-label` (UXW-002).
- **Session name:** the sidebar's user line is empty for the fixture owner (an empty `<p>` above "Owner"), and the
  greeting reads "Good evening, · Tuesday". Either `fullName` and `email` are both empty in the session, or the
  shell gets the wrong field.
- **Sign-in:** `/<unknown code>/login` renders a working-looking sign-in form instead of "Code not found" (UXW-028).
- **Phone overflow:** Announcements (564 px) and Settings (515 px) scroll horizontally at 390 px (UXW-006).
- **Drawer:** Escape doesn't close the mobile drawer, and focus isn't moved into it (UXW-008).
- **Not found:** a missing member id shows Next's bare 404 outside the app shell (UXW-013).
- **Renew dialog:** "Amount paid" stays 0.00 after a plan is selected. This may be by design (UXW-019).
- **Settings:** all seven days show "Open" with empty times. This may be fixture data, but the UI allows the
  combination (UXW-026).

### Not checked, and why

- **Admin console beyond sign-in:** the fixture wrapper has no admin account, and admin sign-in needs MFA.
  `/dashboard` redirects to `/login`. Gyms, plans, invoices, payments, leads and users were not reviewed. They use
  the same `Icon` and `cn`, so UXW-001 and UXW-002 almost certainly apply there too.
- **Form validation and error messages:** reviewing them means submitting forms, which the brief ruled out. Only
  native `required` attributes were inspected: the register form marks name, email and expiry as required.
- **Error states:** pages render on the server, so blocking browser calls to the API didn't produce an error state.
  The error boundary (`dashboard/error.tsx`) and the "Couldn't load members" state were seen in code only.
- **Busy data:** only 26 members, 1 plan, 1 announcement and no reports, join requests or pending PRs. I didn't check
  long names, large numbers or full moderation queues.
- **Assistive tech:** no live screen reader, 200% zoom or Windows high contrast. Findings come from the DOM and
  computed styles.
- **Other gym themes and logos:** only the fixture's logo and default theme. The gym colour only appears in the
  sidebar tile on web.
- **Other browsers:** Chromium only, no Safari or Firefox. Native date and time inputs look different there.
- **Production build:** all of this ran on Next dev servers. Loading timing in production will differ.

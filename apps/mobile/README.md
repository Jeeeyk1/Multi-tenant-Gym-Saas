# @gym-saas/mobile

Expo 54 mobile application for the FitOps platform.

## Local development

```bash
# From the repo root:
pnpm dev:mobile

# Or from this directory:
pnpm start
```

Scan the QR code with the Expo Go app, or press `i` for iOS simulator / `a` for Android emulator.

## Environment

Copy `.env.example` to `.env` and adjust as needed.
Expo reads variables prefixed with `EXPO_PUBLIC_` at build time. They ship inside the app, so they are URLs and
flags only, never keys. All of them are read in one place, `src/constants/env.ts`.

| Variable               | Description                      |
|------------------------|----------------------------------|
| `EXPO_PUBLIC_API_URL`  | API base URL including the prefix, e.g. `https://api.<domain>/api/v1`. Socket.IO uses its origin |
| `EXPO_PUBLIC_LANDING_URL` | Landing site, for the Terms and Privacy links |
| `EXPO_PUBLIC_SENTRY_DSN` | Optional. Turns on crash and error reporting; unset keeps Sentry off |
| `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | Optional. `test` or `production` (set by the EAS profile) |

In development a missing URL falls back to the local stack (`http://localhost:9001/api/v1`, `http://localhost:9004`).
A release build never does: if a URL is missing or isn't `https://`, the app shows "This build is not configured"
instead of starting (`components/ConfigErrorScreen.tsx`), and EAS release profiles refuse to build at all
(`app.config.ts`).

Sentry (`@sentry/react-native`) is a native module. It is only loaded when `EXPO_PUBLIC_SENTRY_DSN` is set, so
existing dev clients keep working without it; before setting a DSN locally, run `pod install` in `ios/` and rebuild
the app. EAS builds link it automatically.

## App identity

`app.json` is the base config; `app.config.ts` extends it from the environment:

| Variable | Default | Use |
|---|---|---|
| `APP_BUNDLE_ID` | `com.gymSaas.mobile` | iOS bundle identifier and Android package. The final id is still to be decided |
| `APP_ANDROID_PACKAGE` | `APP_BUNDLE_ID` | Only if the Android package must differ (no hyphens allowed) |
| `SENTRY_ORG`, `SENTRY_PROJECT` | unset | Adds the Sentry config plugin, which uploads source maps (needs the `SENTRY_AUTH_TOKEN` EAS secret) |

Set them in the EAS profile's `env` or as EAS environment variables. `ios/` is committed, so EAS builds iOS from
the native project as it is: after changing `APP_BUNDLE_ID` (or the Sentry plugin), run
`APP_BUNDLE_ID=<id> npx expo prebuild --platform ios` and commit the result. Android has no committed native
project and picks the values up on every build.

## Monorepo config

`metro.config.js` extends Expo's default Metro config to watch the workspace root,
enabling Metro to resolve `workspace:*` packages like `@gym-saas/contracts`.

## Member navigation

- `src/app/(member)/_layout.tsx` is a **stack**. Detail screens (announcements, leaderboard, membership, workout,
  nutrition, badges, …) are pushed on it, so they slide in, support swipe-back and `router.back()` returns to the
  previous screen.
- `src/app/(member)/(tabs)/_layout.tsx` holds the five tabs: Home, Train, Check In, Chat, Me. The tab bar is
  `components/navigation/DockTabBar.tsx` (floating dock; icons come from each screen's `tabBarIcon`).
- Link to tabs with the group in the path, e.g. `/(member)/(tabs)/chat`; detail screens stay `/(member)/leaderboard`.
- Saved workouts ("My workouts") live in `src/app/(member)/routines/`: `index` (list), `new` and `[routineId]`
  (both render `components/workout/RoutineBuilder`). Train shows the first three and links to the list. The
  builder's exercise picker (`ExercisePicker`) is a page-sheet `Modal` owned by the builder, so picked exercises go
  straight into the builder's draft without passing through route params.
- Workouts are started from Train's "Start workout" sheet (`components/workout/StartWorkoutSheet`), a saved
  workout's Start button, the builder, or the AI plan day. All of them go through `useStartWorkout`, which allows one
  workout at a time (timer-only included). Set-by-set workouts run in `(member)/active-workout`; back only minimises
  it, and Train and Home show "Workout in progress". Timer-only sessions still use `(member)/workout` and
  `WorkoutContext`, unchanged.
- Nutrition (`(member)/nutrition`) moves between days. Meals can be added to, edited or deleted on today and the
  30 days before (`FOOD_LOG_EDIT_WINDOW_DAYS` in `constants/nutrition-limits.ts`, mirroring the API for the UI only);
  older days are read-only. `AddMealSheet` and `EditMealSheet` share `NutritionSheet`, and every meal change
  refreshes the day logs and daily totals through the existing query keys.
- Daily targets: "Change targets" on today's card opens `ChangeTargetsSheet`, the onboarding pace choice again
  (`GET …/fitness-plan/options`, `POST …/fitness-plan`). The API recalculates from the current fitness profile and
  saves a new plan; earlier days keep the plan that was active then.
- Progress calendar: `(member)/calendar` (`?tab=nutrition|workouts`), opened from Train and the nutrition
  screen's top bar. Tapping a nutrition day opens `(member)/nutrition?date=YYYY-MM-DD`; a workout day opens a sheet
  of that day's sessions. Calendar dates are gym-timezone strings handled by `lib/calendar-dates.ts`, never through
  the device's timezone.
- Deload weeks: `DeloadWeekCard` on Train marks this or last week as a deload week, or undoes this week's. It
  pauses the overload streak, one every 4 weeks. The workout calendar shades deload weeks. State and copy are in
  `lib/deload.ts`.
- Logged sessions: `(member)/workout-history/index` (the list, still linked as `/(member)/workout-history`) and
  `workout-history/[sessionId]` (one session with its exercises and sets). Rows in the list and in Train's "Recent
  sessions" open the detail.
- AI coach chat: the Chat button on the AI coach screen opens `(member)/coach` (the member's saved chats, most
  recent first; long press or the ••• button to rename or delete). `(member)/coach/[id]` is one chat, and `new`
  starts one; the first reply's chat id replaces `new` in the route. Messages that fail stay on screen with Retry.
  The composer shows what's left this month from `GET …/ai/usage` (`coach_chat`) and pauses at 0 or after a limit
  error. Data comes from `hooks/coach.ts`. Components are in `components/coach/`, built from the UI kit.
- Community chat channels: the Chat tab (`(tabs)/chat`) lists the member's channels (General first) with unread
  counts, requests waiting for staff, and Browse channels (`(member)/channels/browse`: join open channels, ask to join
  ones that need approval, cancel or repeat a request). A channel opens as a stack screen, `(member)/channels/[id]`,
  which renders `components/chat/ChatThread` (shared by General and every channel) and a Leave option for anything
  but General. Data comes from `hooks/channels.ts` (`GET …/channels`); the list refetches on focus, and the thread
  refreshes it after marking read and when the socket sends `channel.request`. Tapping the "You're in!" push of an
  approved request opens that channel (`services/push.service.ts`, `screen: "channel"`). Staff chat switches between all
  channels with chips; creating channels and answering join requests are on the web.
- Community chat safety (member chat): press and hold someone else's message to report it (with a reason) or
  block them (`components/chat/MessageActionsSheet`). The API leaves blocked people's messages out of history and
  live delivery; the screen also drops them from what's already loaded and hides live replies that quote them
  (`GET …/chat/blocks`). Profile → Blocked people
  (`(member)/blocked-users`) lists them with Unblock. A member who hasn't accepted the community rules sees them
  (`CommunityRulesSheet`) when they first press send; accepting sends the message. Staff chat keeps delete on
  long-press for moderation; the reports queue is on the web.
- Expired membership (read-only, `docs/00-product/core-flows.md` §13): screens where the member adds or changes
  things show `components/membership/MembershipReadOnlyNote` first in their scrolling content (in the chat thread,
  just above the message box), each with its own `membership-read-only-note-<screen>` testID. Buttons stay enabled;
  the API's refusal is the final word.
- Account: Profile → Delete account (`(member)/delete-account`) asks for the password, deletes the member side and
  signs out. Sign-in has "Forgot password?" (`(auth)/forgot-password`), which emails a link to the web reset page.
- Staff work the same way: `src/app/(staff)/_layout.tsx` is a stack (sign-in and staff-only checks), the five staff
  tabs live in `(staff)/(tabs)/` with the dock in fixed staff colours, and detail screens (member detail,
  leaderboard, insights, renewals, plans, badges, chat) are stack screens, e.g. `/(staff)/(tabs)/members` and `/(staff)/member/[id]`.

## UI kit and motion

Text size: all text goes through `components/Text` and every field through `components/TextInput` (never React
Native's own), which apply one rule from `theme/typography.ts` (`maxFontScaleFor`). Text grows with the system size up
to 34 pt, and always at least 1.6x, so at iOS's largest sizes (up to 3.57x) words still fit their column instead of
breaking mid-word. At the accessibility sizes (`useIsLargeText()`), layouts stack instead of sitting side by side.

Shared building blocks live in `src/components/ui` (import from `components/ui`):

| Component | Use it for |
|---|---|
| `Button` | Every button. `status` goes idle → loading → success; primary uses the gym's colour. |
| `PressableScale` | Any custom tappable card or row that should shrink slightly when pressed. |
| `Sheet` | Bottom sheets (drag down, backdrop tap or back to close). Use `BottomSheetTextInput` inside. |
| `useToast()` | Results and errors (`show('Saved')`, `{ tone: 'error' }`, `{ action: { label: 'Undo', … } }`). Keep `Alert.alert` for questions that need an answer. |
| `SlideToConfirm` | Actions an accidental tap shouldn't trigger (check-in). Screen readers confirm with a double-tap. |
| `HoldButton` | Press-and-hold to confirm ending or destructive actions (check out). |
| `Skeleton` | Loading placeholders shaped like the content, instead of a centred spinner. |
| `EmptyState` | Empty lists, and failed loads with a "Try again" action (`tone="error"`). |
| `ScreenHeader` | Member screen headers with a 44pt back button and safe-area padding. Staff screens keep `StaffHeader`. |

`components/workout/SortableList` is drag-to-reorder by a handle, built on Gesture Handler and Reanimated (lift,
spring into place, auto-scroll near the edges, haptics on pick-up, each swap and drop). Put it directly inside the
`Animated.ScrollView` that `useSortableScroll()` sets up. Its rows must also offer move up / move down
accessibility actions, because the handle is hidden from screen readers.

The set-by-set workout lives in `context/ActiveWorkoutContext.tsx`. The workout itself (exercises, sets, rest and
finish state) is a pure reducer in `components/workout/active-workout.ts`, which also builds the save request
(`toSessionInput`). The workout is stored in AsyncStorage per user (`activeWorkout:v1:<userId>`), written 500 ms after
each change and when the app goes to the background. A finished workout stays stored until the API confirms the save.
Each workout gets a `clientSessionId` when it starts, so retrying a save can't create a duplicate session.

Ticking a set starts rest (`rest` in the stored workout, an absolute `endsAt`) for that exercise's rest time.
`RestTimerBar`, above Finish, shows the countdown. `ActiveWorkoutProvider` owns the rest:
- When it ends it gives the haptic and "Rest over" announcement, on any screen, then clears it.
- It keeps one local notification (id `rest-timer`, `data.type = 'rest-timer'`; WorkoutContext's idle check uses
  `workout-idle-check`) in step with `rest`, through `syncRestAlert` in `lib/rest-timer-notification.ts`. Changes go
  through one promise chain and only the latest one is applied (`lib/rest-alert-scheduler.ts`). Clearing the rest
  also removes a delivered "Rest over" from the tray.
- It re-applies the notification when alert permission changes.

Progressive overload: `lib/progressive-overload.ts` mirrors the API rule (`compareWithLastTime`, same cases file as
the API). On every set tick the active workout compares the exercise's ticked sets (all entries of it, as the API
does) with last time's from `useLastSets`. The first time it beats last time, a "Great job!" overlay shows
(`OverloadCelebration`); the exercise id is then kept in the stored workout (`celebratedExerciseIds`), so it shows once
per exercise per workout, also after a restore. The summary after saving and the session detail show the API's
stored result instead (`ProgressNote`). `formatOverloadGain` in `lib/exercise-format.ts` writes the "what improved"
text everywhere.

The global handler in `services/push.service.ts` hides the banner only while the workout screen is focused; elsewhere
in the app it shows. A tap opens the workout only for a signed-in member with a workout running, and waits for the
navigator on a cold start. Permission is asked at a workout start whenever the system still allows it (Android 13+
starts not granted); if it's blocked, the bar links to Settings.

Animations use Reanimated with the three springs in `src/theme/motion.ts` (`snappy`, `gentle`, `bouncy`). They
follow the OS "Reduce Motion" setting automatically. Haptics go through `src/lib/haptics.ts`
(`tap`, `press`, `success`, `error`) so the same moment always feels the same.

Reanimated, Gesture Handler and `@gorhom/bottom-sheet` are native modules: after pulling a change that adds or
upgrades one, run `pod install` in `ios/` and rebuild the app (`pnpm ios` alone is not enough).

## Native iOS project

`ios/` is generated by `expo prebuild`. Xcode 27 / iOS 27 fixes live in
`plugins/with-ios27-fixes.js` and are re-applied on every prebuild:

- raises pods below iOS 15.1 to the app's deployment target (Podfile `post_install`)
- adopts the UIScene lifecycle (`SceneDelegate` in `AppDelegate.swift` + `UIApplicationSceneManifest`)

Don't hand-edit these in `ios/`; change the plugin instead.

## EAS builds

| Profile | What it makes | EAS environment | API |
|---|---|---|---|
| `development` | Dev client (simulator / APK) | `development` | `http://localhost:9001/api/v1` from `eas.json` |
| `test` | Store-signed build for TestFlight and Play internal testing | `preview` | Test environment URLs, from EAS environment variables |
| `test-apk` | Same as `test` as an installable APK for Android testers | `preview` | Same |
| `production` | Store release | `production` | Production URLs, from EAS environment variables |

Before the first `test` or `production` build, set these on [expo.dev](https://expo.dev) → project → Environment
variables, for the `preview` and `production` environments (visibility "Plain text"; they are public values):

- `EXPO_PUBLIC_API_URL`, e.g. `https://api.<test-domain>/api/v1`
- `EXPO_PUBLIC_LANDING_URL`, e.g. `https://<test-domain>`
- `EXPO_PUBLIC_SENTRY_DSN` (optional)

```bash
eas build --profile test --platform all        # then: eas submit --profile test
eas build --profile production --platform all
```

Version numbers come from EAS (`appVersionSource: remote`, `autoIncrement` on the store profiles).

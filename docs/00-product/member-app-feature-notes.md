# Member App: Feature Notes

Agreed scope for the next round of member-facing features (finalised 2026-11-30).

Read `docs/00-product/member-features.md` for the earlier feature set (onboarding, profile, AI workouts, photo
calorie tracking). Where the two overlap, this document is the newer decision.

---

## 1. Community Chat Channels
- New members join the **General** chat automatically when they register.
- Members can browse and join other community chats.
- Staff create community chats. Some chats need staff approval before a member can join.

## 2. Calorie & Nutrition Tracking
Members can log each meal in one of three ways:
1. **Photo:** Take or attach a photo of the meal. AI estimates the calories, protein and other nutrients.
2. **Text description:** Describe what they ate. AI estimates the nutrition.
3. **Manual entry:** Type in the calories, protein and other values themselves.

**Daily targets:** AI recommends daily calorie and protein targets from the member's onboarding answers. Members can
change these targets.

**Backdating:** Members can add or edit entries for any of the last 30 days.

**Daily progress:** Members can see how many calories they've eaten today and how many they have left.

## 3. Progress Calendar
The calendar has two tabs:
- **Nutrition:** Shows which days the member hit their calorie and protein targets.
- **Workouts:** Shows the days the member worked out, including weeks marked as deload weeks.

## 4. Workouts
Members have two ways to plan workouts:

**A. Custom workout plans (for experienced members)**
- Members build their own workout plans by picking exercises from the exercise library. Example: *Push Day* is
  bench press, incline bench press, shoulder press and lateral raises.
- Plans are saved, so members can reuse them on any workout day.
- On a workout day, the member picks a saved plan, or builds a one-off workout just for today.

**B. AI workout recommendations (for beginners)**
- For members who don't know where to start, AI suggests a workout.

**During a workout (both types)**
- The member logs the reps and weight for each set.
- A **rest timer** runs between sets. Members can set their own rest time.
- A **3D muscle map** shows which muscle the current exercise works. The exercise's main muscle glows red, for
  example the side delts during lateral raises.
  - **At launch:** pre-rendered looping clips (4 seconds) of the body with the target muscle pulsing red, one clip
    per muscle group. The camera sways gently instead of spinning, and the head is left out, to keep the look clean
    and the files small (about 450 KB each).
  - **Later:** a real-time 3D model members can spin with a finger.
  - Only the main muscle is shown for now. Exercises that work several muscles, such as bench press, show the
    primary one.

**Progressive overload**
- Each exercise is compared to the last time the member did it.
- It counts as progressive overload if the total volume (reps × weight) or the heaviest weight goes up.
- As soon as a ticked set puts an exercise ahead of the member's last session, a celebration appears over the
  workout, once per exercise per workout. Example: *"Great job! You beat your last Lateral Raises workout. Keep
  going!"*, with the gain (for example "New best: 62.5 kg"). It closes on a tap or after 2.5 seconds, and logging
  and the rest timer carry on underneath. *(Decided 2026-12-01: celebrating at the moment of the win, rather than
  when the exercise ends, works offline mid-workout.)*
- The first time a member does an exercise, that workout becomes their baseline.

**Deload weeks**
- Members can mark a week as a **deload week**, meaning a planned lighter week for recovery.
- A deload week **pauses** the progressive overload streak instead of resetting it.
- Members can mark at most **1 deload week every 4 weeks**.

**Exercise library**
- Uses `free-exercise-db` (876 exercises), which is public domain and free to use commercially. AI plans and
  custom plans use the same list, so progress carries over when a beginner moves to custom plans.
- We keep our own list of 186 common exercises (`db/seeds/data/common-exercises.json`) with a detailed muscle
  group, for example side delts and front delts. The AI lists these first. Other exercises show the broad muscle
  group, such as shoulders.

## 5. Badges

**Nutrition consistency**

| Level | Consistent for |
|---|---|
| **Bronze** | 1 month |
| **Silver** | 3 months |
| **Gold** | 6 months or more |

- **Weekly goal:** On at least 5 days of the week, the member is within ±10% of the daily calorie target and eats
  at least 90% of the protein target (the same "on target" day as the progress calendar).
- **Consistent month:** The member meets the weekly goal in at least 75% of the weeks that start in the month: 3 of
  4, or 4 of 5.
- Missing a full month resets progress, but members keep the badges they've already earned.

**Progressive overload**

| Level | Streak |
|---|---|
| **Bronze** | 1 week |
| **Silver** | 4 weeks in a row |
| **Gold** | 8 weeks in a row |

- **A week counts** if every muscle group the member trained that week has at least one exercise that beat the
  last session for that muscle.
- Muscles trained for the first time are skipped that week, and that workout becomes their baseline.
- Deload weeks pause the streak, up to 1 every 4 weeks.
- Missing a week resets the streak, but members keep the badges they've already earned.

*Check-in badges are not included because members can check in from anywhere. We can add them later if check-ins
are verified at the gym.*

## 6. AI Assistant
- Members can chat with the AI assistant.
- Their past conversations are saved, and they can view their chat history.

---

## To-Do
- **AI coach chat (§6):** done (2026-12-09). Members chat with the AI coach from the AI coach screen (Chat). Chats
  are saved: the member lists them, opens and continues one, renames or deletes it. Chats are deleted 90 days after
  their last message, and with the account. Only the member can read them. 100 messages a month (plus the gym's
  plan pool), 10 a minute. Health details go into the prompt only with health data consent. See
  `docs/05-ai/coach-chat.md`.
- **Community chat channels:** done (2026-12-09). Every member is in General, which they can't leave. Staff (Owner and
  Staff, `chat.channels.manage`) create channels on the web, optionally needing approval, and approve or decline
  join requests there. Members browse, join or request to join, and leave channels in the app. Archived channels are
  hidden from members. See `docs/02-domains/community-chat.md` → Channels.
  An approved request is pushed to the member ("You're in!"), and tapping it opens the channel (2026-12-09).
  Members let in by switching approval off get the same push and socket event (2026-12-09).
- **Food allergies:** done (2026-12-09). Members mark common allergens and add a short note in Edit profile. Meal
  plans and the coach never suggest those foods. See `docs/05-ai/coach-chat.md` → Allergies.
- **Health data consent for meal and workout plans:** done (2026-12-09). Without consent they still work, without
  age, body stats or injuries, and the app says health data is off.
- **Members submit their own PRs:** fixed (2026-12-09). Member tokens didn't carry a leaderboard permission, so
  Submit PR returned 403. They now have `leaderboard.submit.self`; the PR waits for staff review.
- **Move to `free-exercise-db`:** done (2026-11-30). AI and custom plans share one exercise library
  (`exercise_library`). The old dataset's GIFs were removed: they are © Gym visual and not licensed to us.
- **Exercise photos:** done (2026-11-30). The exercise sheet shows the start and finish photos under the muscle
  clip; 1,746 photos are on R2 under `exercises/v1/` (`design/exercise-images/`).
- **Detailed muscle mapping:** done (2026-11-30). 178 common exercises map to a specific muscle (side delts, front
  delts, upper chest, …) in `db/seeds/data/common-exercises.json`; the AI lists these first.
- **3D muscle clips:** Rendered from the free [Z-Anatomy](https://github.com/Z-Anatomy/The-blend) model with the
  script in `design/muscle-clips/` (21 muscle groups).
  - **Delivery:** clips are served from the server, not bundled in the app. The phone downloads a clip the first
    time it's needed and caches it. The API returns each clip's URL from a configurable base URL, so the app never
    hardcodes where clips live. Storage (for example Cloudflare R2, already used for backups) is still to be set up.
  - Z-Anatomy is licensed CC BY-SA 4.0, so the clips carry the same license and the app must credit Z-Anatomy and
    BodyParts3D. The mobile app shows this on Me → Credits.
  - The real-time 3D version will likely need a paid, commercially licensed model instead (about $170), because
    shipping a CC BY-SA model inside the app means our edited model must stay openly licensed.

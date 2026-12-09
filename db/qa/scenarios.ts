/**
 * scenarios.ts
 *
 * Local QA helper: puts the dev fixture member's history into a known state so the streak badges, deload weeks and
 * progressive overload can be tested in the app. See db/qa/README.md for the scenarios and what each one expects.
 *
 * Usage:
 *   QA_PASSWORD=<fixture password> pnpm exec tsx db/qa/scenarios.ts <name>
 *   pnpm exec tsx db/qa/scenarios.ts --list
 *
 * Every scenario first wipes the fixture member's workout sessions, deload weeks, streak badges and earlier
 * scenario meals and plans, then seeds its own. Workout history is saved through the API (so the real overload rule
 * scores it); deload weeks and meals older than the app allows are written to the database directly.
 *
 * Refuses to run against anything that is not a local database.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Client } from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const MEMBER_EMAIL = process.env.QA_EMAIL ?? 'member@devgym.com';
const GYM_CODE = process.env.QA_GYM_CODE ?? 'DEVGYM';
const API_URL = process.env.QA_API_URL ?? `http://localhost:${process.env.PORT ?? 9001}/api/v1`;
/** Marks rows this script writes directly, so the next run can remove them: the meal description (it shows in
 *  "Eat it again"), and a plan calculator version no real plan uses (real versions start at 1). */
const QA_MARK = 'QA scenario meal';
const QA_PLAN_VERSION = 0;
const STREAK_BADGE_KEYS = [
  'OVERLOAD_BRONZE',
  'OVERLOAD_SILVER',
  'OVERLOAD_GOLD',
  'NUTRITION_BRONZE',
  'NUTRITION_SILVER',
  'NUTRITION_GOLD',
];
const CHEST = 'Barbell Bench Press - Medium Grip';
const LEGS = 'Barbell Squat';

const out = (line: string) => process.stdout.write(`${line}\n`);

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

// ─── Dates (calendar dates in the gym's time zone, weeks start Monday) ─────────────────────────────────────────

function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function mondayOf(date: string): string {
  const isoDay = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
  return addDays(date, 1 - isoDay);
}

/** The instant that reads `time` on `date` in `timeZone`. */
function zonedInstant(date: string, time: string, timeZone: string): Date {
  const guess = new Date(`${date}T${time}:00Z`);
  const shown = new Date(new Date(guess).toLocaleString('en-US', { timeZone }) + ' UTC');
  return new Date(guess.getTime() - (shown.getTime() - guess.getTime()));
}

// ─── What a scenario seeds ─────────────────────────────────────────────────────────────────────────────────────

interface WeekPlan {
  /** Weeks before the current one: 1 is last week. */
  weeksAgo: number;
  /** kg added to each exercise's weight compared with the baseline (equal to the week before means no overload). */
  chestKg?: number;
  legsKg?: number;
}

interface Scenario {
  description: string;
  expect: string;
  workouts?: WeekPlan[];
  /** Deload weeks in the past with no training, in weeks ago. */
  deloadWeeksAgo?: number[];
  /** Full months before the current one that are consistent (on target Mon–Fri of every week starting in them). */
  nutritionMonthsAgo?: number[];
  /** Months before the current one with on-target days in only some of their weeks: [monthsAgo, weeksThatCount]. */
  partialNutritionMonth?: [number, number];
}

const SCENARIOS: Record<string, Scenario> = {
  clean: {
    description: 'Wipe the fixture member’s workout history, deload weeks, streak badges and scenario meals.',
    expect: 'Train shows no recent sessions; Badges shows the overload and nutrition badges locked.',
  },
  'overload-bronze-ready': {
    description: 'Last week: a baseline bench press and squat session.',
    expect: 'Beat both lifts in a workout this week → the Level Up (Bronze) badge is awarded on save.',
    workouts: [{ weeksAgo: 1 }],
  },
  'overload-silver-ready': {
    description: 'Baseline 4 weeks ago, then 3 weeks in a row where both lifts beat last time (Level Up already earned).',
    expect: 'Beat both lifts this week → 4-week streak → Momentum (Silver) awarded; Level Up is kept.',
    workouts: [
      { weeksAgo: 4 },
      { weeksAgo: 3, chestKg: 2.5, legsKg: 5 },
      { weeksAgo: 2, chestKg: 5, legsKg: 10 },
      { weeksAgo: 1, chestKg: 7.5, legsKg: 15 },
    ],
  },
  'overload-gold-ready': {
    description: 'Baseline 8 weeks ago, then 7 improving weeks in a row (Level Up and Momentum already earned).',
    expect: 'Beat both lifts this week → 8-week streak → Gold awarded.',
    workouts: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ weeksAgo: 8 - i, chestKg: i * 2.5, legsKg: i * 5 })),
  },
  'overload-deload-pause': {
    description: 'Baseline 4 weeks ago, improved 3 weeks ago, a deload week 2 weeks ago (no training), improved last week.',
    expect: 'The deload pauses the streak: beating both lifts this week makes a 3-week streak, not 1.',
    workouts: [
      { weeksAgo: 4 },
      { weeksAgo: 3, chestKg: 2.5, legsKg: 5 },
      { weeksAgo: 1, chestKg: 5, legsKg: 10 },
    ],
    deloadWeeksAgo: [2],
  },
  'overload-broken': {
    description: 'Baseline 4 weeks ago, improved 3 weeks ago, no training 2 weeks ago, improved last week.',
    expect: 'The missed week resets the streak: beating both lifts this week makes a 2-week streak. Badges earned stay.',
    workouts: [
      { weeksAgo: 4 },
      { weeksAgo: 3, chestKg: 2.5, legsKg: 5 },
      { weeksAgo: 1, chestKg: 5, legsKg: 10 },
    ],
  },
  'overload-partial': {
    description: 'Baseline 2 weeks ago; last week bench press improved but squat stayed the same.',
    expect: 'Last week does not count (not every muscle group improved): no badge until a week where both improve.',
    workouts: [{ weeksAgo: 2 }, { weeksAgo: 1, chestKg: 2.5, legsKg: 0 }],
  },
  'deload-unlocks-bronze': {
    description: 'Baseline 3 weeks ago, improved 2 weeks ago, no training last week.',
    expect: 'Marking last week as a deload week pauses the streak → Level Up (Bronze); the popup waits for the Undo toast.',
    workouts: [{ weeksAgo: 3 }, { weeksAgo: 2, chestKg: 2.5, legsKg: 5 }],
  },
  'deload-recent': {
    description: 'A deload week 2 weeks ago.',
    expect: 'Marking this week or last week as a deload week is refused (1 every 4 weeks).',
    deloadWeeksAgo: [2],
  },
  'nutrition-bronze-ready': {
    description: 'Last month was consistent: on target (calories and protein) Mon–Fri of every week starting in it.',
    expect: 'Log any meal → the On Target (Bronze) badge is awarded.',
    nutritionMonthsAgo: [1],
  },
  'nutrition-silver-ready': {
    description: 'The last 3 full months were consistent.',
    expect: 'Log any meal → Dialed In (Silver) is awarded, with On Target.',
    nutritionMonthsAgo: [1, 2, 3],
  },
  'nutrition-almost': {
    description: 'Last month had on-target weeks in only 2 of its weeks (needs 75% of them).',
    expect: 'Log any meal → no nutrition badge.',
    partialNutritionMonth: [1, 2],
  },
};

// ─── Setup ─────────────────────────────────────────────────────────────────────────────────────────────────────

interface Member {
  memberId: string;
  gymId: string;
  timeZone: string;
}

async function findMember(client: Client): Promise<Member> {
  const { rows } = await client.query<Member>(
    `SELECT gm.id AS "memberId", gm.gym_id AS "gymId", g.timezone AS "timeZone"
       FROM gym_members gm
       JOIN users u ON u.id = gm.user_id
       JOIN gyms g ON g.id = gm.gym_id
      WHERE u.email = $1 AND g.code = $2`,
    [MEMBER_EMAIL, GYM_CODE],
  );
  if (!rows[0]) fail(`No member ${MEMBER_EMAIL} in gym ${GYM_CODE}. Seed the dev fixtures first.`);
  return rows[0];
}

async function exerciseIds(client: Client): Promise<{ chest: string; legs: string }> {
  const { rows } = await client.query<{ id: string; name: string }>(
    `SELECT id, name FROM exercise_library WHERE name = ANY($1)`,
    [[CHEST, LEGS]],
  );
  const id = (name: string) => rows.find((r) => r.name === name)?.id ?? fail(`Exercise "${name}" missing; run pnpm seed:exercises.`);
  return { chest: id(CHEST), legs: id(LEGS) };
}

async function wipe(client: Client, member: Member): Promise<void> {
  await client.query('BEGIN');
  try {
    const sessions = await client.query(`DELETE FROM workout_sessions WHERE member_id = $1`, [member.memberId]);
    const deloads = await client.query(`DELETE FROM member_deload_weeks WHERE member_id = $1`, [member.memberId]);
    const badges = await client.query(
      `DELETE FROM member_badges
        WHERE member_id = $1
          AND badge_catalog_id IN (SELECT id FROM badge_catalog WHERE key = ANY($2))`,
      [member.memberId, STREAK_BADGE_KEYS],
    );
    const meals = await client.query(`DELETE FROM member_food_logs WHERE member_id = $1 AND description = $2`, [
      member.memberId,
      QA_MARK,
    ]);
    const plans = await client.query(
      `DELETE FROM member_fitness_plans WHERE member_id = $1 AND calculator_version = $2`,
      [member.memberId, QA_PLAN_VERSION],
    );
    await client.query('COMMIT');
    out(
      `  wiped: ${sessions.rowCount} sessions, ${deloads.rowCount} deload weeks, ${badges.rowCount} streak badges, ` +
        `${meals.rowCount} scenario meals, ${plans.rowCount} scenario plans`,
    );
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  }
}

// ─── Seeding ───────────────────────────────────────────────────────────────────────────────────────────────────

async function signIn(): Promise<string> {
  const password = process.env.QA_PASSWORD;
  if (!password) fail('Set QA_PASSWORD to the fixture member’s password (see db/seeds/005_dev_fixtures.sql).');
  const res = await fetch(`${API_URL}/auth/gym/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gymCode: GYM_CODE, email: MEMBER_EMAIL, password }),
  });
  if (!res.ok) fail(`Sign-in failed (${res.status}). Is the API running at ${API_URL}?`);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

const BASE_CHEST_KG = 40;
const BASE_LEGS_KG = 60;

async function seedWorkouts(
  member: Member,
  plans: WeekPlan[],
  ids: { chest: string; legs: string },
  token: string,
): Promise<void> {
  const thisMonday = mondayOf(localDate(new Date(), member.timeZone));
  // Oldest first, so each session's "last time" is the week before.
  for (const week of [...plans].sort((a, b) => b.weeksAgo - a.weeksAgo)) {
    const wednesday = addDays(thisMonday, -7 * week.weeksAgo + 2);
    const startedAt = zonedInstant(wednesday, '10:00', member.timeZone);
    const endedAt = new Date(startedAt.getTime() + 45 * 60_000);
    const sets = (kg: number) => [1, 2, 3].map(() => ({ reps: 8, weightKg: kg }));
    const res = await fetch(`${API_URL}/gyms/${member.gymId}/workout-sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        workoutType: 'Strength',
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        durationMinutes: 45,
        clientSessionId: randomUUID(),
        exercises: [
          { exerciseId: ids.chest, sets: sets(BASE_CHEST_KG + (week.chestKg ?? 0)) },
          { exerciseId: ids.legs, sets: sets(BASE_LEGS_KG + (week.legsKg ?? 0)) },
        ],
      }),
    });
    if (!res.ok) fail(`Saving the session for ${wednesday} failed (${res.status}): ${await res.text()}`);
    out(`  session ${wednesday}: bench ${BASE_CHEST_KG + (week.chestKg ?? 0)} kg, squat ${BASE_LEGS_KG + (week.legsKg ?? 0)} kg`);
  }
}

async function seedDeloads(client: Client, member: Member, weeksAgo: number[]): Promise<void> {
  const thisMonday = mondayOf(localDate(new Date(), member.timeZone));
  for (const w of weeksAgo) {
    const weekStart = addDays(thisMonday, -7 * w);
    await client.query(
      `INSERT INTO member_deload_weeks (gym_id, member_id, week_start) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [member.gymId, member.memberId, weekStart],
    );
    out(`  deload week ${weekStart}`);
  }
}

/**
 * Monday-to-Friday dates of the weeks that start in `month` (YYYY-MM), limited to `weekCount` weeks if given, and
 * only days before `today`: the month's last week can run into the current month.
 */
function onTargetDays(month: string, today: string, weekCount?: number): string[] {
  const mondays: string[] = [];
  for (let d = mondayOf(`${month}-01`); d < addDays(`${month}-01`, 31); d = addDays(d, 7)) {
    if (d.startsWith(month)) mondays.push(d);
  }
  return mondays
    .slice(0, weekCount ?? mondays.length)
    .flatMap((m) => [0, 1, 2, 3, 4].map((i) => addDays(m, i)))
    .filter((day) => day < today);
}

function monthsAgo(today: string, n: number): string {
  const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

async function seedNutrition(client: Client, member: Member, months: [string, number | undefined][]): Promise<void> {
  const today = localDate(new Date(), member.timeZone);
  await client.query('BEGIN');
  try {
    await insertNutrition(client, member, months, today);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  }
}

async function insertNutrition(
  client: Client,
  member: Member,
  months: [string, number | undefined][],
  today: string,
): Promise<void> {
  // Targets must exist before the first seeded day: copy the current plan, dated well before it.
  const plan = await client.query<{ id: string; targetKcal: number; proteinG: number }>(
    `INSERT INTO member_fitness_plans
       (member_id, gym_id, calculator_version, sex, age, height_cm, weight_kg, target_weight_kg, activity_level,
        fitness_goal, direction, goal_pace, bmr_kcal, tdee_kcal, target_kcal, protein_g, carbs_g, fat_g, water_ml,
        weekly_rate_kg, target_date, created_at)
     SELECT member_id, gym_id, $2, sex, age, height_cm, weight_kg, target_weight_kg, activity_level,
            fitness_goal, direction, goal_pace, bmr_kcal, tdee_kcal, target_kcal, protein_g, carbs_g, fat_g, water_ml,
            weekly_rate_kg, target_date, NOW() - INTERVAL '9 months'
       FROM member_fitness_plans
      WHERE member_id = $1 AND calculator_version <> $2
      ORDER BY created_at DESC
      LIMIT 1
     RETURNING id, target_kcal AS "targetKcal", protein_g AS "proteinG"`,
    [member.memberId, QA_PLAN_VERSION],
  );
  const targets = plan.rows[0] ?? fail('The fixture member has no fitness plan; finish onboarding in the app first.');
  let count = 0;
  for (const [month, weeks] of months) {
    for (const day of onTargetDays(month, today, weeks)) {
      await client.query(
        `INSERT INTO member_food_logs (member_id, description, calories, protein_g, logged_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [member.memberId, QA_MARK, targets.targetKcal, targets.proteinG, zonedInstant(day, '12:00', member.timeZone)],
      );
      count++;
    }
    out(`  on-target days in ${month}${weeks ? ` (first ${weeks} weeks only)` : ''}`);
  }
  out(`  ${count} meals at ${targets.targetKcal} kcal / ${targets.proteinG} g protein`);
}

// ─── Main ──────────────────────────────────────────────────────────────────────────────────────────────────────

async function main() {
  const name = process.argv[2];
  if (!name || name === '--list') {
    out('Scenarios:');
    for (const [key, s] of Object.entries(SCENARIOS)) out(`  ${key.padEnd(24)} ${s.description}\n  ${' '.repeat(24)} → ${s.expect}`);
    return;
  }
  const scenario = SCENARIOS[name] ?? fail(`Unknown scenario "${name}". Run with --list.`);

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) fail('DATABASE_URL not set');
  if (process.env.NODE_ENV === 'production') fail('Refusing to run: NODE_ENV is production.');
  const db = new URL(databaseUrl);
  // pg lets a ?host= parameter override the URL's host, so check both.
  const dbHosts = [db.hostname, ...db.searchParams.getAll('host')];
  if (!dbHosts.every((h) => LOCAL_HOSTS.has(h))) fail('Refusing to run: DATABASE_URL is not a local database.');
  // The fixture password is sent to the API, so it must be local too.
  if (!LOCAL_HOSTS.has(new URL(API_URL).hostname)) fail(`Refusing to run: QA_API_URL (${API_URL}) is not local.`);

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const member = await findMember(client);
    out(`Scenario ${name} for ${MEMBER_EMAIL} (${GYM_CODE}, ${member.timeZone})`);
    // Everything that can fail before seeding (password, API, exercise library) is checked before the wipe.
    const workouts = scenario.workouts?.length
      ? { token: await signIn(), ids: await exerciseIds(client), plans: scenario.workouts }
      : null;
    await wipe(client, member);
    // Deload weeks first, so the API scores each seeded session the way it would in real use.
    if (scenario.deloadWeeksAgo?.length) await seedDeloads(client, member, scenario.deloadWeeksAgo);
    if (workouts) await seedWorkouts(member, workouts.plans, workouts.ids, workouts.token);
    const today = localDate(new Date(), member.timeZone);
    const months: [string, number | undefined][] = [
      ...(scenario.nutritionMonthsAgo ?? []).map((n): [string, undefined] => [monthsAgo(today, n), undefined]),
      ...(scenario.partialNutritionMonth
        ? [[monthsAgo(today, scenario.partialNutritionMonth[0]), scenario.partialNutritionMonth[1]] as [string, number]]
        : []),
    ];
    if (months.length) await seedNutrition(client, member, months);
    out(`Done. Expect: ${scenario.expect}`);
    out('Sign out and back in (or relaunch) so the app refetches.');
  } finally {
    await client.end();
  }
}

main().catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));

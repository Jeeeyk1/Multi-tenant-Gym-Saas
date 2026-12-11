# Load testing (E7)

`load/k6/gym-day.js` simulates a gym evening on the test environment: members opening the app and looking around,
and staff working the front desk. It only reads, so it's safe against shared test data. The target is the launch
shape from `performance-and-scaling.md`: one CPX31-class box, about 20 gyms.

## What it does

| Scenario | Default | Each iteration |
|---|---|---|
| `members` | ramps to 40 virtual users over 2 min, holds for `DURATION` (10 min), ramps down | Home's requests (member, today's nutrition, recent check-ins, who's here, both calendars), a short pause, then announcements, channels, workout summary, badges and leaderboard; then 20–60 s idle |
| `staff` | 10 virtual users for `DURATION`, starting after the ramp | members list, a member search, who's checked in, the check-in history, announcements; then 10–30 s idle |

Each account signs in once in `setup()` and the token is shared: the API rate-limits sign-ins, and this test is
about the read paths members and staff hit all day. Writes (check-ins, meal logs, chat) are left out on purpose; test
those separately if a bursty write path needs it.

**Thresholds** (the run fails if any is missed): under 1% failed requests, reads at p95 under 500 ms and p99 under
1.5 s, and over 99% of checks passing.

## Running it

1. Install k6 (`brew install k6`).
2. Use a test gym with realistic data (a few hundred members, some check-ins and announcements) and one member and
   one staff account in it. Use test accounts only, never a real person's.
3. From the repo root, with the passwords in your shell's environment (never in a file in the repo):

```bash
k6 run \
  -e BASE_URL=https://<test-api-host>/api/v1 -e GYM_CODE=<test gym code> \
  -e MEMBER_EMAIL=<member> -e MEMBER_PASSWORD="$MEMBER_PASSWORD" \
  -e STAFF_EMAIL=<staff> -e STAFF_PASSWORD="$STAFF_PASSWORD" \
  load/k6/gym-day.js
```

Change the shape with `-e MEMBER_VUS=80 -e STAFF_VUS=20 -e DURATION=20m`. Start at the defaults, then double until
a threshold fails: that's the headroom.

## While it runs, watch the server

- `docker stats`: API and Postgres CPU and memory.
- Postgres connections: `SELECT count(*) FROM pg_stat_activity;` (the pool limit is in `DATABASE_URL`).
- Slow requests in the API log: the logging interceptor warns on anything over 500 ms.

## Recording

Write the result to `docs/qa/runs/<date>-load.md`: the command (without passwords), the k6 summary (requests per
second, p95 and p99 per request name, failures), the server's peak CPU, memory and connections, and the shape at
which a threshold first failed.

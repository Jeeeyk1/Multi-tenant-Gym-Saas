// Load test for the test environment (E7): members opening the app and staff working the desk, at the planned
// launch shape. Read-only, so it can run against shared test data. See docs/03-engineering/load-testing.md.
//
//   k6 run -e BASE_URL=https://<test-api>/api/v1 -e GYM_CODE=... \
//     -e MEMBER_EMAIL=... -e MEMBER_PASSWORD=... -e STAFF_EMAIL=... -e STAFF_PASSWORD=... load/k6/gym-day.js
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import encoding from 'k6/encoding';

const BASE_URL = __ENV.BASE_URL;
const MEMBER_VUS = Number(__ENV.MEMBER_VUS ?? 40);
const STAFF_VUS = Number(__ENV.STAFF_VUS ?? 10);
const DURATION = __ENV.DURATION ?? '10m';

export const options = {
  scenarios: {
    // Members open Home a few times an hour and look around; the ramp mimics an evening peak.
    members: {
      executor: 'ramping-vus',
      exec: 'member',
      stages: [
        { duration: '2m', target: MEMBER_VUS },
        { duration: DURATION, target: MEMBER_VUS },
        { duration: '1m', target: 0 },
      ],
    },
    // Front desk and managers: member lists, check-in feed and reports.
    staff: { executor: 'constant-vus', exec: 'staff', vus: STAFF_VUS, duration: DURATION, startTime: '2m' },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{kind:read}': ['p(95)<500', 'p(99)<1500'],
    checks: ['rate>0.99'],
  },
};

function signIn(email, password) {
  const res = http.post(
    `${BASE_URL}/auth/gym/login`,
    JSON.stringify({ gymCode: __ENV.GYM_CODE, email, password }),
    { headers: { 'Content-Type': 'application/json' }, tags: { kind: 'auth' } },
  );
  if (res.status !== 200) throw new Error(`Sign-in failed for ${email}: ${res.status}`);
  const token = res.json('accessToken');
  const payload = JSON.parse(encoding.b64decode(token.split('.')[1], 'rawurl', 's'));
  return { token, gymId: payload.gymId };
}

// One sign-in per account for the whole run: the API rate-limits sign-ins, and the test is about reads.
export function setup() {
  if (!BASE_URL) throw new Error('Set BASE_URL, e.g. https://<test-api>/api/v1');
  const member = signIn(__ENV.MEMBER_EMAIL, __ENV.MEMBER_PASSWORD);
  const staff = signIn(__ENV.STAFF_EMAIL, __ENV.STAFF_PASSWORD);
  const me = http.get(`${BASE_URL}/gyms/${member.gymId}/members/me`, {
    headers: { Authorization: `Bearer ${member.token}` },
  });
  return { member: { ...member, memberId: me.json('id') }, staff };
}

function get(session, path, name) {
  const res = http.get(`${BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${session.token}` },
    tags: { kind: 'read', name },
  });
  check(res, { [`${name} 200`]: (r) => r.status === 200 });
  return res;
}

const month = () => new Date().toISOString().slice(0, 7);

export function member(data) {
  const s = data.member;
  const g = `/gyms/${s.gymId}`;
  const m = `${g}/members/${s.memberId}`;
  group('open Home', () => {
    get(s, `${g}/members/me`, 'members/me');
    get(s, `${m}/fitness-plan/daily-nutrition`, 'daily-nutrition');
    get(s, `${g}/checkins/me?limit=5`, 'checkins/me');
    get(s, `${g}/checkins/active-public`, 'checkins/active-public');
    get(s, `${g}/workout-sessions/calendar?month=${month()}`, 'workout calendar');
    get(s, `${m}/fitness-plan/nutrition-calendar?month=${month()}`, 'nutrition calendar');
  });
  sleep(2 + Math.random() * 3);
  group('look around', () => {
    get(s, `${g}/announcements`, 'announcements');
    get(s, `${g}/channels`, 'channels');
    get(s, `${g}/workout-sessions/summary`, 'workout summary');
    get(s, `${g}/badges/equipped`, 'badges/equipped');
    get(s, `${g}/leaderboard`, 'leaderboard');
  });
  sleep(20 + Math.random() * 40);
}

export function staff(data) {
  const s = data.staff;
  const g = `/gyms/${s.gymId}`;
  group('front desk', () => {
    get(s, `${g}/members?page=1&limit=30`, 'members list');
    get(s, `${g}/members?page=1&limit=30&search=a`, 'members search');
    get(s, `${g}/checkins/active`, 'checkins/active');
    get(s, `${g}/checkins?page=1&limit=20`, 'checkins history');
    get(s, `${g}/announcements`, 'announcements');
  });
  sleep(10 + Math.random() * 20);
}

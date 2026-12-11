// Sets up and cleans up data for the staff-mobile flows through the API. ACTION is one step or several separated
// by commas, run in order with one sign-in per account (the API allows 10 sign-ins a minute per address):
//   create-desk-member   the owner registers the throwaway member "QA Desk Member" (qa+smdesk@example.com) with
//                        30 days left, unless they already exist. The fixture members' ids aren't standard UUIDs,
//                        so the API refuses them for a manual check-in; a throwaway member has a real one.
//   remove-desk-member   staff close the throwaway member's open check-in, if any, and the owner deletes them
//   archive-qa-notices   staff archive every announcement whose title starts with "QA Flow" (the API can't delete
//                        announcements; the run's clean-up purges archived "QA " rows from the database)
// Needs GYM_CODE, STAFF_EMAIL / STAFF_PASSWORD and, for the member steps, OWNER_EMAIL / OWNER_PASSWORD.
// API_URL defaults to http://localhost:9001/api/v1. Never logs a token.
var base = typeof API_URL !== 'undefined' && API_URL ? API_URL : 'http://localhost:9001/api/v1';
var DESK_EMAIL = 'qa+smdesk@example.com';
var DESK_NAME = 'QA Desk Member';

// Maestro's JS engine has no atob, so decode the token's payload by hand.
function base64UrlDecode(input) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var out = '';
  var bits = 0;
  var value = 0;
  for (var i = 0; i < input.length; i++) {
    var idx = chars.indexOf(input.charAt(i));
    if (idx < 0) continue;
    value = (value << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((value >> bits) & 0xff);
    }
  }
  return out;
}

function signIn(email, password, who) {
  var res = http.post(base + '/auth/gym/login', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gymCode: GYM_CODE, email: email, password: password }),
  });
  if (res.status !== 200) throw new Error('staff-qa: ' + who + ' sign-in failed with ' + res.status);
  var token = json(res.body).accessToken;
  var claims = JSON.parse(base64UrlDecode(token.split('.')[1]));
  return { gymId: claims.gymId, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } };
}

function call(session, method, path, body) {
  var res = http.request(base + '/gyms/' + session.gymId + path, {
    method: method,
    headers: session.headers,
    // Maestro refuses a POST or PATCH without a body.
    body: body === undefined ? (method === 'POST' || method === 'PATCH' ? '{}' : undefined) : JSON.stringify(body),
  });
  var parsed = null;
  try {
    parsed = json(res.body);
  } catch (e) {
    parsed = null;
  }
  if (parsed && parsed.data !== undefined && parsed.meta === undefined && parsed.statusCode === undefined) parsed = parsed.data;
  return { status: res.status, body: parsed };
}

function expectOk(res, what) {
  if (res.status < 200 || res.status >= 300) throw new Error('staff-qa: ' + what + ' failed with ' + res.status);
  return res.body;
}

var sessions = {};
function staff() {
  if (!sessions.staff) sessions.staff = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  return sessions.staff;
}
function owner() {
  if (!sessions.owner) sessions.owner = signIn(OWNER_EMAIL, OWNER_PASSWORD, 'owner');
  return sessions.owner;
}

function findDeskMember() {
  var page = expectOk(call(owner(), 'GET', '/members?page=1&limit=100'), 'listing members');
  for (var i = 0; i < page.data.length; i++) {
    if (page.data[i].user.email === DESK_EMAIL) return page.data[i];
  }
  return null;
}

function isoDate(daysAhead) {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
}

var steps = ACTION.split(',');
for (var n = 0; n < steps.length; n++) {
  var step = steps[n].trim();
  if (step === 'create-desk-member') {
    var existing = findDeskMember();
    output.memberId = existing
      ? existing.id
      : expectOk(
          call(owner(), 'POST', '/members', { email: DESK_EMAIL, fullName: DESK_NAME, expiryDate: isoDate(30) }),
          'registering the throwaway member',
        ).memberId;
  } else if (step === 'remove-desk-member') {
    var desk = findDeskMember();
    if (desk) {
      var active = expectOk(call(staff(), 'GET', '/checkins/active'), 'listing active check-ins');
      for (var a = 0; a < active.length; a++) {
        if (active[a].member && active[a].member.id === desk.id) {
          expectOk(call(staff(), 'PATCH', '/checkins/' + active[a].id + '/checkout'), 'checking out');
        }
      }
      expectOk(call(owner(), 'DELETE', '/members/' + desk.id), 'deleting the throwaway member');
    }
    output.removed = desk ? 'yes' : 'none';
  } else if (step === 'archive-qa-notices') {
    var notices = expectOk(call(staff(), 'GET', '/announcements?status=PUBLISHED'), 'listing announcements');
    for (var k = 0; k < notices.length; k++) {
      if (notices[k].title.indexOf('QA Flow') === 0) {
        expectOk(call(staff(), 'DELETE', '/announcements/' + notices[k].id), 'archiving an announcement');
      }
    }
  } else {
    throw new Error('staff-qa: unknown ACTION ' + step);
  }
}

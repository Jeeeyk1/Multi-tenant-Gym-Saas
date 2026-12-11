// Sets up and cleans up data for the checkin-home flows through the API. ACTION is one step or several separated
// by commas, run in order with one sign-in per account (the API allows 10 sign-ins a minute per address):
//   staff-check-in   staff scan the member's QR at the desk (QR_STAFF_SCAN); output.checkinId. (The fixture
//                    member's id isn't a v4 UUID, so the API's MANUAL_STAFF validation refuses it.)
//   check-out        the member closes their open check-in, if any; output.closed = 'yes' | 'none'
//   staff-check-out  staff close the member's open check-in, if any; output.closed = 'yes' | 'none'
//   hide-presence    the member's "Show me in this list" is turned off again (the fixture default)
//   assert-hidden    fails unless the member is hidden from the member-facing Who's here list
// Needs GYM_CODE, EMAIL / PASSWORD (member) and, for the staff actions, STAFF_EMAIL / STAFF_PASSWORD.
// API_URL defaults to http://localhost:9001/api/v1. Never logs a token.
var base = typeof API_URL !== 'undefined' && API_URL ? API_URL : 'http://localhost:9001/api/v1';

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
  if (res.status !== 200) throw new Error('checkin-qa: ' + who + ' sign-in failed with ' + res.status);
  var token = json(res.body).accessToken;
  var claims = JSON.parse(base64UrlDecode(token.split('.')[1]));
  return { gymId: claims.gymId, userId: claims.sub, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } };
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
  if (parsed && parsed.data !== undefined && parsed.statusCode === undefined) parsed = parsed.data;
  return { status: res.status, body: parsed };
}

function expectOk(res, what) {
  if (res.status < 200 || res.status >= 300) throw new Error('checkin-qa: ' + what + ' failed with ' + res.status);
  return res.body;
}

var sessions = {};
function member() {
  if (!sessions.member) sessions.member = signIn(EMAIL, PASSWORD, 'member');
  return sessions.member;
}
function staff() {
  if (!sessions.staff) sessions.staff = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  return sessions.staff;
}

function openCheckin() {
  var mine = expectOk(call(member(), 'GET', '/checkins/me?limit=1'), 'listing check-ins');
  return mine.length > 0 && mine[0].checkedOutAt === null ? mine[0] : null;
}

var steps = ACTION.split(',');
for (var n = 0; n < steps.length; n++) {
  var step = steps[n].trim();
  if (step === 'staff-check-in') {
    var qr = expectOk(call(member(), 'GET', '/members/me'), 'reading the member').qrCodeToken;
    output.checkinId = expectOk(call(staff(), 'POST', '/checkins', { method: 'QR_STAFF_SCAN', qrCodeToken: qr }), 'staff check-in').id;
  } else if (step === 'check-out' || step === 'staff-check-out') {
    var open = openCheckin();
    if (open) {
      var who = step === 'check-out' ? member() : staff();
      expectOk(call(who, 'PATCH', '/checkins/' + open.id + '/checkout'), 'checking out');
    }
    output.closed = open ? 'yes' : 'none';
  } else if (step === 'hide-presence') {
    expectOk(call(member(), 'PATCH', '/members/me/privacy', { hideCheckinVisibility: true }), 'hiding presence');
  } else if (step === 'assert-hidden') {
    var here = expectOk(call(member(), 'GET', '/checkins/active-public'), 'listing who is here');
    for (var i = 0; i < here.visible.length; i++) {
      if (here.visible[i].userId === member().userId) throw new Error("checkin-qa: the member is still listed in Who's here");
    }
  } else {
    throw new Error('checkin-qa: unknown ACTION ' + step);
  }
}

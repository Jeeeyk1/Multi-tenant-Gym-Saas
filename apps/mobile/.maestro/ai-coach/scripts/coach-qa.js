// Sets up and cleans up data for the ai-coach flows through the API. Makes no AI request. Pick what it does
// with ACTION:
//   cleanup-chats   the member deletes every coach chat whose title starts with "QA" (the flows' chats)
//   assert-no-chats fails if the member still has a coach chat whose title starts with "QA"
// Needs GYM_CODE and the member's sign-in EMAIL / PASSWORD. API_URL defaults to http://localhost:9001/api/v1.
// Never logs a token.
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

function signIn() {
  var res = http.post(base + '/auth/gym/login', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gymCode: GYM_CODE, email: EMAIL, password: PASSWORD }),
  });
  if (res.status !== 200) throw new Error('coach-qa: member sign-in failed with ' + res.status);
  var token = json(res.body).accessToken;
  var claims = JSON.parse(base64UrlDecode(token.split('.')[1]));
  return { gymId: claims.gymId, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } };
}

function call(session, method, path) {
  var res = http.request(base + '/gyms/' + session.gymId + path, { method: method, headers: session.headers });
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
  if (res.status < 200 || res.status >= 300) throw new Error('coach-qa: ' + what + ' failed with ' + res.status);
  return res.body;
}

// The member's QA chats from the first page of their list (the flows leave at most one or two).
function qaChats(session, memberId) {
  var page = expectOk(call(session, 'GET', '/members/' + memberId + '/ai/coach/conversations?limit=50'), 'listing chats');
  var items = page.items || page;
  var out = [];
  for (var i = 0; i < items.length; i++) {
    if (String(items[i].title).indexOf('QA') === 0) out.push(items[i]);
  }
  return out;
}

var session = signIn();
var memberId = expectOk(call(session, 'GET', '/members/me'), 'reading the member').id;
var action = typeof ACTION !== 'undefined' ? ACTION : '';

if (action === 'cleanup-chats') {
  var chats = qaChats(session, memberId);
  for (var j = 0; j < chats.length; j++) {
    expectOk(call(session, 'DELETE', '/members/' + memberId + '/ai/coach/conversations/' + chats[j].id), 'deleting a chat');
  }
  console.log('coach-qa: deleted ' + chats.length + ' QA chat(s)');
} else if (action === 'assert-no-chats') {
  var left = qaChats(session, memberId);
  if (left.length > 0) throw new Error('coach-qa: ' + left.length + ' QA chat(s) are still there');
} else {
  throw new Error('coach-qa: unknown ACTION ' + action);
}

// Sets up and cleans up data for the chat-community flows through the API. Pick what it does with ACTION:
//   find-general       output.generalId: the member's General (one per gym since migration 0074)
//   cleanup-messages   the member deletes their own "QA flow" messages in General
//   open-channel       staff create the open channel "QA Flow channel" (or reuse it); output.channelId
//   retire-channel     staff rename "QA Flow channel" to a unique name and archive it (channels can't be deleted)
//   approval-channel   staff create "QA Flow approval", which needs staff approval to join (or reuse it);
//                      output.channelId
//   retire-approval    the member cancels any request to join "QA Flow approval"; staff rename and archive it
//   cleanup-staff      staff delete their own "QA flow" messages in General
//   trainer-post       the trainer posts "QA flow report me" in the member's General; output.generalId
//   assert-reported    staff see "QA flow report me" in the reports queue, reported by the member
//   cleanup-report     the member unblocks the trainer; staff remove the reported "QA flow" messages (this
//                      closes the reports); the trainer deletes any other "QA flow" message
//   create-notice      staff publish the announcement "QA Flow notice"
//   delete-notice      staff archive every announcement whose title starts with "QA Flow" (the API's delete
//                      archives; announcements can't be removed)
// Needs GYM_CODE and the sign-ins EMAIL / PASSWORD (member), STAFF_EMAIL / STAFF_PASSWORD and
// TRAINER_EMAIL / TRAINER_PASSWORD for the actions that use them. API_URL defaults to
// http://localhost:9001/api/v1. Never logs a token.
var base = typeof API_URL !== 'undefined' && API_URL ? API_URL : 'http://localhost:9001/api/v1';
var CHANNEL = 'QA Flow channel';
var APPROVAL_CHANNEL = 'QA Flow approval';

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
  if (res.status !== 200) throw new Error('chat-qa: ' + who + ' sign-in failed with ' + res.status);
  var token = json(res.body).accessToken;
  var claims = JSON.parse(base64UrlDecode(token.split('.')[1]));
  return { gymId: claims.gymId, userId: claims.sub, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } };
}

function call(session, method, path, body) {
  var res = http.request(base + '/gyms/' + session.gymId + path, {
    method: method,
    headers: session.headers,
    // Maestro refuses a POST without a body.
    body: body === undefined ? (method === 'POST' ? '{}' : undefined) : JSON.stringify(body),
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
  if (res.status < 200 || res.status >= 300) throw new Error('chat-qa: ' + what + ' failed with ' + res.status);
  return res.body;
}

// The member's General: the first default channel in their list, the one the Chat tab shows first.
function memberGeneral(member) {
  var channels = expectOk(call(member, 'GET', '/channels'), 'listing channels');
  for (var i = 0; i < channels.length; i++) {
    if (channels[i].isDefault && channels[i].joined) return channels[i].id;
  }
  throw new Error('chat-qa: the member has no General channel');
}

function isFlowMessage(m) {
  return !m.isDeleted && typeof m.content === 'string' && m.content.indexOf('QA flow') === 0;
}

function findActiveChannel(staff, name) {
  var wanted = name || CHANNEL;
  var channels = expectOk(call(staff, 'GET', '/channels'), 'listing channels');
  for (var i = 0; i < channels.length; i++) {
    if (channels[i].name === wanted) return channels[i].id;
  }
  return null;
}

function retireChannel(staff, id, name) {
  expectOk(call(staff, 'PATCH', '/channels/' + id, { name: name + ' ' + Date.now() }), 'renaming the channel');
  expectOk(call(staff, 'POST', '/channels/' + id + '/archive'), 'archiving the channel');
}

if (ACTION === 'find-general') {
  output.generalId = memberGeneral(signIn(EMAIL, PASSWORD, 'member'));
} else if (ACTION === 'cleanup-messages') {
  var member = signIn(EMAIL, PASSWORD, 'member');
  var mine = expectOk(call(member, 'GET', '/channels'), 'listing channels');
  var deleted = 0;
  for (var c = 0; c < mine.length; c++) {
    if (!mine[c].isDefault || !mine[c].joined) continue;
    var general = mine[c].id;
    var msgs = expectOk(call(member, 'GET', '/conversations/' + general + '/messages?limit=100'), 'listing messages');
    for (var i = 0; i < msgs.length; i++) {
      if (msgs[i].sender.id === member.userId && isFlowMessage(msgs[i])) {
        expectOk(call(member, 'DELETE', '/conversations/' + general + '/messages/' + msgs[i].id), 'deleting a message');
        deleted++;
      }
    }
  }
  output.deleted = deleted;
} else if (ACTION === 'open-channel') {
  var staff = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var id = findActiveChannel(staff);
  if (!id) id = expectOk(call(staff, 'POST', '/channels', { name: CHANNEL, description: 'QA flow channel' }), 'creating the channel').id;
  output.channelId = id;
} else if (ACTION === 'retire-channel') {
  var staff2 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var cid = findActiveChannel(staff2);
  if (cid) retireChannel(staff2, cid, CHANNEL);
  output.retired = cid ? 'yes' : 'none';
} else if (ACTION === 'approval-channel') {
  var staff7 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var aid = findActiveChannel(staff7, APPROVAL_CHANNEL);
  if (!aid) {
    aid = expectOk(
      call(staff7, 'POST', '/channels', { name: APPROVAL_CHANNEL, description: 'QA flow approval channel', requiresApproval: true }),
      'creating the approval channel',
    ).id;
  }
  output.channelId = aid;
} else if (ACTION === 'retire-approval') {
  var staff8 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var rid = findActiveChannel(staff8, APPROVAL_CHANNEL);
  if (rid) {
    // A request left by a flow that stopped early; nothing to cancel is fine.
    call(signIn(EMAIL, PASSWORD, 'member'), 'DELETE', '/channels/' + rid + '/join-request');
    retireChannel(staff8, rid, APPROVAL_CHANNEL);
  }
  output.retired = rid ? 'yes' : 'none';
} else if (ACTION === 'cleanup-staff') {
  var member4 = signIn(EMAIL, PASSWORD, 'member');
  var general4 = memberGeneral(member4);
  var staff9 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var smsgs = expectOk(call(staff9, 'GET', '/conversations/' + general4 + '/messages?limit=100'), 'listing messages');
  var removed = 0;
  for (var sm = 0; sm < smsgs.length; sm++) {
    if (smsgs[sm].sender.id === staff9.userId && isFlowMessage(smsgs[sm])) {
      expectOk(call(staff9, 'DELETE', '/conversations/' + general4 + '/messages/' + smsgs[sm].id), 'deleting a message');
      removed++;
    }
  }
  output.deleted = removed;
} else if (ACTION === 'trainer-post') {
  var member2 = signIn(EMAIL, PASSWORD, 'member');
  var general2 = memberGeneral(member2);
  var trainer = signIn(TRAINER_EMAIL, TRAINER_PASSWORD, 'trainer');
  output.generalId = general2;
  output.messageId = expectOk(
    call(trainer, 'POST', '/conversations/' + general2 + '/messages', { content: 'QA flow report me' }),
    'posting as the trainer',
  ).id;
} else if (ACTION === 'assert-reported') {
  var staff6 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var queue = expectOk(call(staff6, 'GET', '/chat/reports?limit=50'), 'listing reports');
  var found = false;
  for (var q = 0; q < queue.length; q++) {
    if (queue[q].content === 'QA flow report me') {
      for (var k = 0; k < queue[q].reports.length; k++) {
        if (queue[q].reports[k].reporter.fullName === 'Dev Member') found = true;
      }
    }
  }
  if (!found) throw new Error('chat-qa: staff do not see the member\'s report');
  output.reported = 'yes';
} else if (ACTION === 'cleanup-report') {
  var member3 = signIn(EMAIL, PASSWORD, 'member');
  var trainer2 = signIn(TRAINER_EMAIL, TRAINER_PASSWORD, 'trainer');
  // Unblocking someone who isn't blocked is fine to skip.
  call(member3, 'DELETE', '/chat/blocks/' + trainer2.userId);
  var staff3 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var reports = expectOk(call(staff3, 'GET', '/chat/reports?limit=50'), 'listing reports');
  for (var r = 0; r < reports.length; r++) {
    if (typeof reports[r].content === 'string' && reports[r].content.indexOf('QA flow') === 0) {
      expectOk(call(staff3, 'POST', '/chat/reports/' + reports[r].messageId + '/remove'), 'removing a reported message');
    }
  }
  var general3 = memberGeneral(member3);
  var tmsgs = expectOk(call(trainer2, 'GET', '/conversations/' + general3 + '/messages?limit=100'), 'listing messages');
  for (var t = 0; t < tmsgs.length; t++) {
    if (tmsgs[t].sender.id === trainer2.userId && isFlowMessage(tmsgs[t])) {
      expectOk(call(trainer2, 'DELETE', '/conversations/' + general3 + '/messages/' + tmsgs[t].id), 'deleting a message');
    }
  }
  output.cleaned = 'ok';
} else if (ACTION === 'create-notice') {
  var staff4 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  output.noticeId = expectOk(
    call(staff4, 'POST', '/announcements', { title: 'QA Flow notice', content: 'QA flow notice body: the gym closes at 8 pm on Friday.' }),
    'publishing the announcement',
  ).id;
} else if (ACTION === 'delete-notice') {
  var staff5 = signIn(STAFF_EMAIL, STAFF_PASSWORD, 'staff');
  var list = expectOk(call(staff5, 'GET', '/announcements'), 'listing announcements');
  for (var a = 0; a < list.length; a++) {
    if (list[a].title.indexOf('QA Flow') === 0 && list[a].status !== 'ARCHIVED') expectOk(call(staff5, 'DELETE', '/announcements/' + list[a].id), 'archiving an announcement');
  }
  output.archivedNotices = 'ok';
} else {
  throw new Error('chat-qa: unknown ACTION ' + ACTION);
}

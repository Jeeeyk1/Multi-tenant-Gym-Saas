// Puts the throwaway member back at the start of onboarding: withdraws health-data consent (which deletes the
// fitness plan) and clears onboardingDone. Needs ONB_EMAIL, ONB_PASSWORD, GYM_CODE and API_URL
// (default http://localhost:9001/api/v1). Never logs the token.
var base = typeof API_URL !== 'undefined' && API_URL ? API_URL : 'http://localhost:9001/api/v1';
var login = http.post(base + '/auth/gym/login', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ gymCode: GYM_CODE, email: ONB_EMAIL, password: ONB_PASSWORD }),
});
if (login.status !== 200) throw new Error('reset-onboarding: sign-in failed with ' + login.status);
var token = json(login.body).accessToken;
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
var gymId = JSON.parse(base64UrlDecode(token.split('.')[1])).gymId;
var auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
var url = base + '/gyms/' + gymId + '/members/me/profile';
var res = http.request(url, {
  method: 'PATCH',
  headers: auth,
  body: JSON.stringify({ healthDataConsent: false, onboardingDone: false }),
});
if (res.status !== 200) throw new Error('reset-onboarding: profile reset failed with ' + res.status);
output.reset = 'ok';

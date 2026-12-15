/**
 * Dungeon 404 · East Time daily notification mailer (Google Apps Script, MailApp).
 *
 * Runs in Mr. Goshorn's own school Google Workspace account, only after district authorization.
 * Once a day a time-based trigger calls Dungeon 404, which hands over that day's team summaries
 * (counts + a sign-in link, no student information). MailApp sends each one from this account,
 * then the result is reported back. Nothing is retried automatically.
 *
 * Script properties (Project Settings → Script properties):
 *   D404_URL  e.g. https://your-dungeon-404-address   (no trailing slash)
 *   D404_KEY  the connection key shown once in Dungeon 404 → East Time Teams → Email connection
 */
function sendEastTimeNotifications() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('D404_URL'), key = props.getProperty('D404_KEY');
  if (!url || !key) throw new Error('Set D404_URL and D404_KEY in Script properties');

  var claim = call_(url, key, { action: 'claim' });
  if (!claim.enabled || !claim.messages || !claim.messages.length) return;

  var me = Session.getEffectiveUser().getEmail();
  var results = [];
  claim.messages.forEach(function (m) {
    try {
      var needed = m.to.length + (m.copyToSender ? 1 : 0);
      if (MailApp.getRemainingDailyQuota() < needed) throw new Error('MailApp daily quota is used up');
      var options = { name: 'Mr. Goshorn (Dungeon 404 East Time)', noReply: false };
      if (m.copyToSender) options.bcc = me;
      MailApp.sendEmail(m.to.join(','), m.subject, m.body, options);
      results.push({ id: m.id, ok: true });
    } catch (e) {
      results.push({ id: m.id, ok: false, error: String(e && e.message || e).slice(0, 400) });
    }
  });
  call_(url, key, { action: 'report', results: results, quota: MailApp.getRemainingDailyQuota() });
}

function call_(url, key, payload) {
  var body = JSON.stringify(payload);
  var ts = String(Date.now());
  var nonce = Utilities.getUuid().replace(/-/g, '');
  var raw = Utilities.computeHmacSha256Signature(ts + '.' + nonce + '.' + body, key, Utilities.Charset.UTF_8);
  var sig = raw.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
  var res = UrlFetchApp.fetch(url + '/api/east-time/mail', {
    method: 'post', contentType: 'application/json', payload: body, muteHttpExceptions: true,
    headers: { 'X-D404-Timestamp': ts, 'X-D404-Nonce': nonce, 'X-D404-Signature': sig },
  });
  if (res.getResponseCode() !== 200) throw new Error('Dungeon 404 answered ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText());
}

/** Run once by hand: creates ONE daily trigger at the hour you choose (match the team's email time). */
function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendEastTimeNotifications') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendEastTimeNotifications').timeBased().everyDays(1).atHour(16).nearMinute(0)
    .inTimezone('America/Indiana/Indianapolis').create();
}

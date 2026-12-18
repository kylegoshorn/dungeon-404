/**
 * Dungeon 404 · East Time daily notification mailer (Google Apps Script, MailApp).
 *
 * Runs in Mr. Goshorn's own school Google Workspace account, only after district authorization.
 * A recurring time-based trigger checks Dungeon 404 every 15 minutes; the server hands over due daily summaries
 * (counts + a sign-in link, no student information). MailApp sends each one from this account,
 * then the result is reported back. Nothing is retried automatically.
 *
 * Script properties (Project Settings → Script properties):
 *   D404_URL  e.g. https://your-dungeon-404-address   (no trailing slash)
 *   D404_KEY  the connection key shown once in Dungeon 404 → East Time Teams → Email connection
 */
function sendEastTimeNotifications() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try { sendDueEastTimeNotifications_(); } finally { lock.releaseLock(); }
}

function connection_() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('D404_URL'), key = props.getProperty('D404_KEY');
  if (!url || !key) throw new Error('Set D404_URL and D404_KEY in Script properties');

  url = url.replace(/\/+$/, '');
  if (!/^https:\/\/[^/?#]+$/.test(url)) throw new Error('D404_URL must be the HTTPS site address without a path');
  return { url: url, key: key };
}

/** Verify signed access and school account without claiming or sending any message. */
function testEastTimeConnection() {
  var c = connection_();
  var status = call_(c.url, c.key, { action: 'status' });
  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  if (!status.allowedDomain || !me.endsWith('@' + status.allowedDomain)) throw new Error('Use your approved school Google account and set the school domain in Dungeon 404 first');
  console.log('Connection verified. Sending is ' + (status.enabled ? 'ON' : 'OFF') + '. No email sent.');
}

function sendDueEastTimeNotifications_() {
  var c = connection_();
  var url = c.url, key = c.key;
  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var claim = call_(url, key, { action: 'claim', sender: me });
  if (!claim.enabled || !claim.messages || !claim.messages.length) return;
  var results = [];
  claim.messages.forEach(function (m) {
    try {
      var needed = m.to.length + (m.copyToSender ? 1 : 0);
      if (MailApp.getRemainingDailyQuota() < needed) throw new Error('MailApp daily quota is used up');
      var options = { name: 'Mr. Goshorn (Dungeon 404 East Time)', noReply: false };
      if (typeof m.htmlBody === 'string' && m.htmlBody) options.htmlBody = m.htmlBody;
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

/** Run once by hand: verify the connection, then install ONE recurring trigger.
 * The server checks each team's actual time, weekdays, and holidays; it sends at most once per day.
 * Trigger execution can be delayed by Google, so this is an approximate 15-minute window.
 */
function installEastTimeTrigger() {
  testEastTimeConnection();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendEastTimeNotifications') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendEastTimeNotifications').timeBased().everyMinutes(15).create();
  console.log('Automatic East Time check installed. No email sent.');
}

/** Backward-compatible name for the previous setup instructions. */
function installDailyTrigger() { installEastTimeTrigger(); }

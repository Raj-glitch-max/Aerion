/**
 * AERION mail relay: a Google Apps Script web app.
 *
 * Deploy it from the careers Gmail account. The AERION Worker posts JSON to it
 * and the script sends the email from that account. It exists because AERION
 * has no domain, so a transactional email provider cannot be verified.
 *
 * Two kinds of request, both JSON:
 *   notify   { secret, id, kind: "notify", to, subject, text, replyTo? }
 *            Sent to a founder inbox. "to" must be on ALLOWED_TO.
 *   confirm  { secret, id, kind: "confirm", to, firstName, roleTitle, open? }
 *            The applicant confirmation. The wording lives in this file, so a
 *            leaked secret cannot be used to send arbitrary text to arbitrary people.
 *
 * Response: { ok: true } or { ok: false, reason: "auth|invalid|recipient|quota|error" }
 *
 * Script properties (Project Settings):
 *   RELAY_SECRET          required, a long random string, same value as the Worker secret
 *   ALLOWED_TO            required, comma-separated founder inboxes
 *   MAX_CONFIRM_PER_DAY   optional, default 40 (the Gmail limit is 100 recipients a day)
 */

var SENDER_NAME = 'AERION';
var MAX_SUBJECT = 150;
var MAX_TEXT = 20000;
var DEFAULT_MAX_CONFIRM = 40;
var MIN_QUOTA_LEFT = 5;
var EMAIL_RE = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/;
var ID_RE = /^[A-Za-z0-9_-]{8,80}$/;

function doGet() {
  return reply_({ ok: true, service: 'aerion-mail-relay' });
}

function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, reason: 'invalid' });
  }

  var secret = String(props.getProperty('RELAY_SECRET') || '');
  if (!secret || !safeEqual_(String(body.secret || ''), secret)) {
    return reply_({ ok: false, reason: 'auth' });
  }

  var id = String(body.id || '');
  if (!ID_RE.test(id)) return reply_({ ok: false, reason: 'invalid' });

  var cache = CacheService.getScriptCache();
  if (cache.get('sent:' + id)) return reply_({ ok: true, duplicate: true });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply_({ ok: false, reason: 'error' });
  try {
    if (cache.get('sent:' + id)) return reply_({ ok: true, duplicate: true });

    if (MailApp.getRemainingDailyQuota() < MIN_QUOTA_LEFT) {
      return reply_({ ok: false, reason: 'quota' });
    }

    var result;
    if (body.kind === 'notify') result = sendNotify_(props, body);
    else if (body.kind === 'confirm') result = sendConfirm_(props, body);
    else result = { ok: false, reason: 'invalid' };

    if (result.ok) cache.put('sent:' + id, '1', 21600);
    return reply_(result);
  } catch (err) {
    console.error('relay error', String(err && err.message));
    return reply_({ ok: false, reason: 'error' });
  } finally {
    lock.releaseLock();
  }
}

function sendNotify_(props, body) {
  var to = clean_(body.to, 254).toLowerCase();
  var allowed = String(props.getProperty('ALLOWED_TO') || '')
    .split(',')
    .map(function (s) { return s.trim().toLowerCase(); })
    .filter(Boolean);
  if (!EMAIL_RE.test(to) || allowed.indexOf(to) === -1) {
    return { ok: false, reason: 'recipient' };
  }

  var subject = oneLine_(body.subject, MAX_SUBJECT);
  var text = String(body.text || '').slice(0, MAX_TEXT);
  if (!subject || !text) return { ok: false, reason: 'invalid' };

  var options = { to: to, subject: subject, body: text, name: SENDER_NAME };
  var replyTo = clean_(body.replyTo, 254).toLowerCase();
  if (replyTo) {
    if (!EMAIL_RE.test(replyTo)) return { ok: false, reason: 'invalid' };
    options.replyTo = replyTo;
  }
  MailApp.sendEmail(options);
  return { ok: true };
}

function sendConfirm_(props, body) {
  var to = clean_(body.to, 254).toLowerCase();
  if (!EMAIL_RE.test(to)) return { ok: false, reason: 'recipient' };

  var max = parseInt(props.getProperty('MAX_CONFIRM_PER_DAY'), 10) || DEFAULT_MAX_CONFIRM;
  var day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var key = 'confirm:' + day;
  var used = parseInt(props.getProperty(key), 10) || 0;
  if (used >= max) return { ok: false, reason: 'quota' };

  var firstName = oneLine_(body.firstName, 40) || 'there';
  var roleTitle = oneLine_(body.roleTitle, 80);
  var what = body.open === true || !roleTitle
    ? 'for sending an open application to AERION'
    : 'for applying to AERION for the ' + roleTitle + ' role';

  var text =
    'Hi ' + firstName + ',\n\n' +
    'Thank you ' + what + '. We have received it and a founder will read it.\n\n' +
    'If you want to withdraw your application or have your details deleted, reply to this email.\n\n' +
    'AERION\n' +
    "Building what's next.\n";

  MailApp.sendEmail({
    to: to,
    subject: 'We received your application to AERION',
    body: text,
    name: SENDER_NAME
  });
  props.setProperty(key, String(used + 1));
  return { ok: true };
}

/** Run this once from the editor so Google asks for the Gmail permission. */
function authorize() {
  CacheService.getScriptCache();
  LockService.getScriptLock();
  PropertiesService.getScriptProperties();
  return MailApp.getRemainingDailyQuota();
}

/** Run this from the editor to see what is left of today's quota. */
function quotaLeft() {
  console.log('Recipients left today: ' + MailApp.getRemainingDailyQuota());
}

// ---------- helpers ----------

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function clean_(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function oneLine_(value, max) {
  return clean_(value, max).replace(/\s+/g, ' ');
}

/** Compares two strings without stopping at the first difference. */
function safeEqual_(a, b) {
  var len = Math.max(a.length, b.length);
  var diff = a.length ^ b.length;
  for (var i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

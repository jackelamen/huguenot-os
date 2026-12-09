/**
 * Huguenot OS · notes pickup. Runs inside the company Google account (huguenothealthcare@gmail.com),
 * so no password, token or Google Cloud project is needed: Google asks once for permission.
 *
 * Every 5 minutes: new mail sent to the notes inbox address goes to the OS (Granola: Share >
 * Send via email). Every 15 minutes: new files in the shared Drive folder go to the OS (Google
 * Docs, .txt, .md, .vtt, .srt, .docx, PDF). The OS checks the sender is a team member, files the
 * notes under the right meeting and asks AI for suggestions. Nothing is sent anywhere else.
 *
 * Setup (docs/ai-setup.md): paste this file and appsscript.json into a new Apps Script project,
 * set the three Script properties below, run setup() once and allow access.
 *   INTAKE_URL     https://<project>.supabase.co/functions/v1/notes-intake
 *   INTAKE_SECRET  the same value as the Supabase secret INTAKE_SECRET
 *   INBOX_ADDRESS  huguenothealthcare+notes@gmail.com   (optional, this is the default)
 *   FOLDER_NAME    회의록 수신함                          (optional, this is the default)
 *   FOLDER_ID      the folder's id from its Drive link       (optional, when several folders share the name)
 */
var DONE_LABEL = 'OS/imported';
var SKIP_LABEL = 'OS/not imported';
var MAX_PER_RUN = 20;
var WAIT_MINUTES = 3; // a Drive file is picked up this long after its last change

function prop_(k, d) { return PropertiesService.getScriptProperties().getProperty(k) || d || ''; }

function setup() {
  if (!prop_('INTAKE_URL') || !prop_('INTAKE_SECRET')) throw new Error('Set INTAKE_URL and INTAKE_SECRET in Project Settings > Script properties first.');
  GmailApp.getUserLabelByName(DONE_LABEL) || GmailApp.createLabel(DONE_LABEL);
  GmailApp.getUserLabelByName(SKIP_LABEL) || GmailApp.createLabel(SKIP_LABEL);
  folder_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (/^poll(Mail|Drive)$/.test(t.getHandlerFunction())) ScriptApp.deleteTrigger(t); }); // leaves syncCalendar alone
  ScriptApp.newTrigger('pollMail').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('pollDrive').timeBased().everyMinutes(15).create();
  pollMail(); pollDrive();
  Logger.log('Ready. Mail every 5 minutes, Drive folder "' + folder_().getName() + '" every 15 minutes.');
}

function send_(body) {
  var res = UrlFetchApp.fetch(prop_('INTAKE_URL'), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-intake-secret': prop_('INTAKE_SECRET') }, payload: JSON.stringify(body),
  });
  var code = res.getResponseCode();
  if (code >= 300) throw new Error('OS answered ' + code + ': ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText() || '{}');
}

// ------------------------------------------------------------------ mail
function pollMail() {
  var inbox = prop_('INBOX_ADDRESS', 'huguenothealthcare+notes@gmail.com').toLowerCase();
  var done = GmailApp.getUserLabelByName(DONE_LABEL), skip = GmailApp.getUserLabelByName(SKIP_LABEL);
  var threads = GmailApp.search('to:' + inbox + ' -label:"' + DONE_LABEL + '" -label:"' + SKIP_LABEL + '" newer_than:14d', 0, MAX_PER_RUN);
  threads.forEach(function (th) {
    var imported = false, failed = false;
    th.getMessages().forEach(function (m) {
      var to = (m.getTo() + ',' + m.getCc()).toLowerCase();
      if (to.indexOf(inbox) < 0) return;
      try {
        var plain = m.getPlainBody();
        var r = send_({ type: 'note', source: 'email', id: m.getId(), from: m.getFrom(), subject: m.getSubject(), date: m.getDate().toISOString(),
          text: plain, html: plain ? '' : m.getBody(), authResults: m.getHeader('Authentication-Results') || m.getHeader('ARC-Authentication-Results') || '' });
        if (r.status === 'imported' || r.status === 'duplicate') imported = true;
      } catch (e) { failed = true; console.error(e); }
    });
    if (failed) return; // try again next run
    th.addLabel(imported ? done : skip);
  });
  try { send_({ type: 'heartbeat', source: 'email' }); } catch (e) { console.error(e); }
}

// ------------------------------------------------------------------ Drive folder
/** Every folder with the inbox name that this account can see (its own and ones shared with it), or FOLDER_ID if set. */
function folders_() {
  var id = prop_('FOLDER_ID');
  if (id) return [DriveApp.getFolderById(id)];
  var out = [], it = DriveApp.getFoldersByName(prop_('FOLDER_NAME', '회의록 수신함'));
  while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) out.push(f); }
  return out;
}
function folder_() { var all = folders_(); return all.length ? all[0] : DriveApp.createFolder(prop_('FOLDER_NAME', '회의록 수신함')); }
function seen_() { try { return JSON.parse(prop_('DRIVE_SEEN', '[]')); } catch (e) { return []; } }
function emailOfUser_(u) { try { return u ? u.getEmail() : ''; } catch (e) { return ''; } }

/** Sends new files to the OS. Run it by hand to test: the log (and Settings > AI in the OS) says what happened to each file. */
function pollDrive() {
  var seen = seen_(), n = 0, report = { folders: [], files: [] };
  folders_().forEach(function (folder) {
    var files = folder.getFiles(), count = 0;
    while (files.hasNext()) {
      var f = files.next(); count++;
      var row = { name: f.getName(), type: f.getMimeType(), owner: emailOfUser_(f.getOwner()) };
      report.files.push(row);
      if (seen.indexOf(f.getId()) >= 0) { row.result = 'already sent'; continue; }
      var age = Date.now() - f.getLastUpdated().getTime();
      if (age < WAIT_MINUTES * 60e3) { row.result = 'waiting ' + Math.ceil((WAIT_MINUTES * 60e3 - age) / 60e3) + ' min (still being edited?)'; continue; }
      if (n >= MAX_PER_RUN) { row.result = 'next run'; continue; }
      n++;
      try {
        var text = textOf_(f);
        var r = send_({ type: 'note', source: 'drive', id: f.getId(), from: row.owner, fileName: f.getName(), subject: f.getName(),
          date: f.getDateCreated().toISOString(), text: text, url: f.getUrl() });
        row.result = 'sent: ' + (r.status || '') + (r.reason ? ' (' + r.reason + ')' : '');
        seen.push(f.getId());
      } catch (e) { row.result = 'error: ' + String(e && e.message || e).slice(0, 200); console.error(f.getName() + ': ' + e); }
    }
    report.folders.push({ id: folder.getId(), owner: emailOfUser_(folder.getOwner()), files: count });
  });
  if (!report.folders.length) report.error = 'No folder named ' + prop_('FOLDER_NAME', '회의록 수신함') + ' found';
  PropertiesService.getScriptProperties().setProperty('DRIVE_SEEN', JSON.stringify(seen.slice(-400)));
  Logger.log(JSON.stringify(report, null, 1));
  try { send_({ type: 'heartbeat', source: 'drive', report: report }); } catch (e) { console.error(e); }
}

/** Plain text of a notes file. Google Docs are exported as text through the Drive API (the drive permission
    the script already has); Word files and PDFs are first converted by Google (with OCR), then the copy is removed. */
function exportText_(id) {
  var res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=text%2Fplain',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Drive export ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 150));
  return res.getContentText('UTF-8').replace(/^\uFEFF/, '');
}
function textOf_(f) {
  var t = f.getMimeType();
  if (t === MimeType.GOOGLE_DOCS) return exportText_(f.getId());
  if (/^text\//.test(t) || /\.(txt|md|vtt|srt)$/i.test(f.getName())) return f.getBlob().getDataAsString('UTF-8');
  if (t === MimeType.MICROSOFT_WORD || t === MimeType.PDF) {
    var copy = Drive.Files.copy({ name: 'tmp ' + f.getName(), mimeType: MimeType.GOOGLE_DOCS }, f.getId(), { ocrLanguage: 'ko' });
    try { return exportText_(copy.id); } finally { Drive.Files.remove(copy.id); }
  }
  throw new Error('Unsupported file type ' + t);
}

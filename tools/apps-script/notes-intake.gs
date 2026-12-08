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
 */
var DONE_LABEL = 'OS/imported';
var SKIP_LABEL = 'OS/not imported';
var MAX_PER_RUN = 20;

function prop_(k, d) { return PropertiesService.getScriptProperties().getProperty(k) || d || ''; }

function setup() {
  if (!prop_('INTAKE_URL') || !prop_('INTAKE_SECRET')) throw new Error('Set INTAKE_URL and INTAKE_SECRET in Project Settings > Script properties first.');
  GmailApp.getUserLabelByName(DONE_LABEL) || GmailApp.createLabel(DONE_LABEL);
  GmailApp.getUserLabelByName(SKIP_LABEL) || GmailApp.createLabel(SKIP_LABEL);
  folder_();
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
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
function folder_() {
  var name = prop_('FOLDER_NAME', '회의록 수신함');
  var it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}
function seen_() { try { return JSON.parse(prop_('DRIVE_SEEN', '[]')); } catch (e) { return []; } }

function pollDrive() {
  var seen = seen_(), n = 0;
  var files = folder_().getFiles();
  while (files.hasNext() && n < MAX_PER_RUN) {
    var f = files.next(); var key = f.getId();
    if (seen.indexOf(key) >= 0) continue;
    if (Date.now() - f.getLastUpdated().getTime() < 10 * 60e3) continue; // still being written (Gemini notes, uploads)
    n++;
    try {
      var text = textOf_(f);
      var owner = f.getOwner();
      send_({ type: 'note', source: 'drive', id: f.getId(), from: owner ? owner.getEmail() : '', fileName: f.getName(), subject: f.getName(),
        date: f.getDateCreated().toISOString(), text: text, url: f.getUrl() });
      seen.push(key);
    } catch (e) { console.error(f.getName() + ': ' + e); }
  }
  PropertiesService.getScriptProperties().setProperty('DRIVE_SEEN', JSON.stringify(seen.slice(-400)));
  try { send_({ type: 'heartbeat', source: 'drive' }); } catch (e) { console.error(e); }
}

/** Plain text of a notes file. Word files and PDFs are converted with Google's own converter (with OCR), then the copy is removed. */
function textOf_(f) {
  var t = f.getMimeType();
  if (t === MimeType.GOOGLE_DOCS) return DocumentApp.openById(f.getId()).getBody().getText();
  if (/^text\//.test(t) || /\.(txt|md|vtt|srt)$/i.test(f.getName())) return f.getBlob().getDataAsString('UTF-8');
  if (t === MimeType.MICROSOFT_WORD || t === MimeType.PDF) {
    var copy = Drive.Files.copy({ name: 'tmp ' + f.getName(), mimeType: MimeType.GOOGLE_DOCS }, f.getId(), { ocrLanguage: 'ko' });
    try { return DocumentApp.openById(copy.id).getBody().getText(); } finally { Drive.Files.remove(copy.id); }
  }
  throw new Error('Unsupported file type ' + t);
}

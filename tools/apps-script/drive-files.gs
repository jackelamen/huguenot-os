/**
 * Huguenot OS · company Drive storage. Runs in the same Apps Script project as the notes pickup and the calendar
 * sync, in the company Google account (huguenothealthcare@gmail.com). It is a web app the OS calls (never a browser):
 * the OS checks who is signed in, then asks this script to put the file into the company Shared Drive.
 *
 * Script properties (Project Settings):
 *   INTAKE_SECRET   already set for the notes pickup; the OS sends the same value with every call
 *   DRIVE_ROOT_ID   the Shared Drive's id: the last part of its web address (drive.google.com/drive/folders/<this>)
 * The company account must be a Manager or Content manager of that Shared Drive.
 *
 * Setup (docs/drive-setup.md): add this file, Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone),
 * copy the web app address ending in /exec into the Supabase secret DRIVE_SCRIPT_URL. Run checkDrive() once to test.
 */
function driveProp_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function driveApi_(path, opt) {
  opt = opt || {};
  opt.headers = Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, opt.headers || {});
  opt.muteHttpExceptions = true;
  return UrlFetchApp.fetch('https://www.googleapis.com' + path, opt);
}
function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function same_(a, b) { if (!a || !b || a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

/** Finds or creates one folder by name under a parent (the Shared Drive itself for the first level). */
function folder_(parent, name) {
  var q = "name = '" + name.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "' and '" + parent + "' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
  var r = driveApi_('/drive/v3/files?supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives&fields=files(id)&pageSize=1&q=' + encodeURIComponent(q));
  if (r.getResponseCode() !== 200) throw new Error('Drive lookup ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 150));
  var f = JSON.parse(r.getContentText()).files;
  if (f && f.length) return f[0].id;
  var c = driveApi_('/drive/v3/files?supportsAllDrives=true&fields=id', { method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ name: name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }) });
  if (c.getResponseCode() !== 200) throw new Error('Drive folder ' + c.getResponseCode() + ': ' + c.getContentText().slice(0, 150));
  return JSON.parse(c.getContentText()).id;
}

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    if (!same_(String(b.secret || ''), driveProp_('INTAKE_SECRET'))) return reply_({ error: 'unauthorised' });
    var root = driveProp_('DRIVE_ROOT_ID');
    if (!root) return reply_({ error: 'DRIVE_ROOT_ID is not set' });

    if (b.action === 'begin') {
      var parent = root;
      (b.path || []).slice(0, 4).forEach(function (seg) { parent = folder_(parent, String(seg)); });
      var r = driveApi_('/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,webViewLink,size', {
        method: 'post', contentType: 'application/json; charset=UTF-8', followRedirects: false,
        headers: { 'X-Upload-Content-Type': String(b.type || 'application/octet-stream'), 'X-Upload-Content-Length': String(b.size) },
        payload: JSON.stringify({ name: String(b.name), parents: [parent] }) });
      if (r.getResponseCode() !== 200) return reply_({ error: 'Drive refused the upload (' + r.getResponseCode() + '): ' + r.getContentText().slice(0, 150) });
      var h = r.getAllHeaders();
      return reply_({ session: h['Location'] || h['location'] });
    }

    if (b.action === 'chunk') {
      if (String(b.session).indexOf('https://www.googleapis.com/upload/drive/v3/files?') !== 0) return reply_({ error: 'bad session' });
      var bytes = Utilities.base64Decode(b.data);
      var end = Number(b.start) + bytes.length - 1;
      var u = UrlFetchApp.fetch(b.session, { method: 'put', payload: bytes, contentType: 'application/octet-stream', followRedirects: false, muteHttpExceptions: true,
        headers: { 'Content-Range': 'bytes ' + b.start + '-' + end + '/' + b.total } });
      var code = u.getResponseCode();
      if (code === 308) return reply_({ done: false });
      if (code === 200 || code === 201) { var f = JSON.parse(u.getContentText()); return reply_({ done: true, id: f.id, name: f.name, link: f.webViewLink }); }
      return reply_({ error: 'Drive answered ' + code + ': ' + u.getContentText().slice(0, 150) });
    }

    if (b.action === 'remove') {
      var t = driveApi_('/drive/v3/files/' + encodeURIComponent(String(b.id)) + '?supportsAllDrives=true', { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ trashed: true }) });
      return t.getResponseCode() === 200 ? reply_({ ok: true }) : reply_({ error: 'Drive answered ' + t.getResponseCode() });
    }
    return reply_({ error: 'bad request' });
  } catch (err) { return reply_({ error: String(err && err.message || err).slice(0, 200) }); }
}

/** Run this once by hand after setting DRIVE_ROOT_ID: it makes and trashes a tiny test file in the Shared Drive. */
function checkDrive() {
  var root = driveProp_('DRIVE_ROOT_ID');
  if (!root) throw new Error('Set the Script property DRIVE_ROOT_ID first.');
  var id = folder_(root, 'Tasks');
  var r = driveApi_('/drive/v3/files/' + root + '?supportsAllDrives=true&fields=id,name');
  Logger.log('Shared Drive: ' + r.getContentText() + ' · Tasks folder: ' + id + ' · OK');
}

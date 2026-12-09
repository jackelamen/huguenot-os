/* Huguenot OS · company Drive storage, pure rules (no Deno or network). Shared by the drive-files edge
   function and tested with Node (qa/drive.test.mjs). Files go to the company Shared Drive through the Apps
   Script web app (tools/apps-script/drive-files.gs). */
export const MAX_FILE = 25 * 1048576;
/** Google wants resumable chunks in multiples of 256 KB (except the last one). 3 MB keeps each relay call small. */
export const CHUNK = 12 * 262144;

/** A folder or file name Drive accepts and people can read: no slashes or control characters, bounded. */
export function cleanName(s, fallback = 'file', max = 80) {
  const t = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
  return t || fallback;
}
/** Where a task's files go inside the Shared Drive: Tasks / <title> · <id>. Re-using the same folder for the same task. */
export function taskFolder(taskId, title) {
  const id = String(taskId || '').replace(/[^\w-]/g, '').slice(-8) || 'task';
  return ['Tasks', cleanName(title, 'Task', 50) + ' · ' + id];
}
/** Only Google's own resumable-upload addresses are ever contacted with a session value from a browser. */
export function validSession(s) {
  return typeof s === 'string' && s.length < 2048 && /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?[^\s]*upload_id=[\w.-]+/.test(s);
}
/** A chunk must start where the last one ended, be a multiple of 256 KB unless it is the last, and fit the file. */
export function chunkOk(start, len, total) {
  if (!Number.isInteger(start) || !Number.isInteger(len) || !Number.isInteger(total)) return false;
  if (start < 0 || len <= 0 || total <= 0 || total > MAX_FILE || start + len > total) return false;
  if (len > CHUNK) return false;
  return start + len === total || len % 262144 === 0;
}
export function contentRange(start, len, total) { return 'bytes ' + start + '-' + (start + len - 1) + '/' + total; }
/** Number of chunk calls a browser makes for a file of this size. */
export function chunkCount(size) { return Math.max(1, Math.ceil(size / CHUNK)); }
